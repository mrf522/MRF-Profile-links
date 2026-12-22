import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { registerRoutes } from './server/routes.ts';
import { db } from './server/db.ts';
import { escapeHtmlAttr, injectHeadMetadata, type SeoMetaPayload } from './server/seoMeta.ts';
import {
  injectSsrPageHtml,
  loadAgentSiteContext,
  prefersMarkdown,
  registerAgentDiscoveryRoutes,
  render404Html,
  renderBioMarkdown,
  renderMarkdownForRoute,
  resolveRequestBaseUrl,
  setAgentDiscoveryHeaders,
  type PublicInfoRoute,
} from './server/agentReady.ts';

function parseCliFlag(flag: string, shortFlag?: string): string | undefined {
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if ((arg === flag || (shortFlag && arg === shortFlag)) && i + 1 < args.length) {
      return args[i + 1];
    }
    if (arg.startsWith(`${flag}=`)) {
      return arg.slice(flag.length + 1);
    }
  }
  return undefined;
}

const PUBLIC_INFO_ROUTE_MAP: Record<string, PublicInfoRoute> = {
  '/': 'home',
  '/about': 'about',
  '/contact': 'contact',
  '/terms': 'terms',
  '/privacy': 'privacy',
};

function normalizePathNoTrailingSlash(reqPath: string): string {
  if (reqPath.length > 1 && reqPath.endsWith('/')) {
    return reqPath.slice(0, -1);
  }
  return reqPath;
}

function isViteOrStaticAssetPath(reqPath: string): boolean {
  if (
    reqPath.startsWith('/@vite') ||
    reqPath.startsWith('/@fs/') ||
    reqPath.startsWith('/@id/') ||
    reqPath === '/@react-refresh' ||
    reqPath.startsWith('/src/') ||
    reqPath.startsWith('/node_modules/') ||
    reqPath.startsWith('/assets/')
  ) {
    return true;
  }
  if (path.extname(reqPath)) {
    return true;
  }
  const safeRel = reqPath.replace(/^\/+/, '');
  if (safeRel) {
    const publicPath = path.resolve(process.cwd(), 'public', safeRel);
    const publicRoot = path.resolve(process.cwd(), 'public') + path.sep;
    if (publicPath.startsWith(publicRoot) && fs.existsSync(publicPath) && fs.statSync(publicPath).isFile()) {
      return true;
    }
  }
  return false;
}

async function resolveBioPageData(handle: string, baseUrl: string) {
  const cleanHandle = handle.trim().replace(/^@+/, '').toLowerCase();
  if (!cleanHandle) return null;

  const lookup = await db
    .read((state) => {
      const profile = state.bioProfiles.find((p) => p.handle === cleanHandle) || null;
      const owner = profile ? state.users.find((u) => u.id === profile.userId) || null : null;
      return {
        profile,
        ownerStatus: owner?.status || 'active',
        whatsappNumber: state.salesSettings.whatsappNumber || '07729298910',
      };
    })
    .catch(() => null);

  const profile = lookup?.profile || null;

  if (!profile) {
    if (cleanHandle === 'mrfcorb') {
      const canonicalUrl = `${baseUrl}/@mrfcorb`;
      const meta: SeoMetaPayload = {
        title: '@mrfcorb — Digital Contact & Link Hub | MRF-QR',
        description:
          'View links, digital contact card (.vcf), and interactive PDF documents for @mrfcorb on MRF-QR.',
        canonicalUrl,
        imageUrl: `${baseUrl}/assets/aistudio/mrfcorb-phone_b4a82227_f19d160d.png`,
        ogType: 'profile',
        siteName: 'MRF-QR',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Person',
          name: 'Muhammad Ramzi (@mrfcorb)',
          url: canonicalUrl,
          sameAs: [`${baseUrl}/@mrfcorb`],
        },
      };
      return { profile: null, isStopped: false, whatsappNumber: lookup?.whatsappNumber || '07729298910', meta, cleanHandle };
    }
    return null;
  }

  if (!profile.isPublished || lookup?.ownerStatus === 'suspended') {
    const canonicalUrl = `${baseUrl}/@${encodeURIComponent(profile.handle)}`;
    const meta: SeoMetaPayload = {
      title: `Suspended / Free Trial Ended — @${profile.handle} | MRF-QR`,
      description:
        'This @handle page is currently suspended or its free trial has ended. Please contact the manager via WhatsApp.',
      canonicalUrl,
      imageUrl: null,
      ogType: 'profile',
      siteName: 'MRF-QR',
    };
    return {
      profile: null,
      isStopped: true,
      whatsappNumber: lookup?.whatsappNumber || '07729298910',
      meta,
      cleanHandle,
    };
  }

  const canonicalUrl = `${baseUrl}/@${encodeURIComponent(profile.handle)}`;
  const rawAvatar = profile.avatarUrl;
  const imageUrl = rawAvatar
    ? /^https?:\/\//i.test(rawAvatar)
      ? rawAvatar
      : `${baseUrl}${rawAvatar.startsWith('/') ? '' : '/'}${rawAvatar}`
    : null;

  const title = profile.headline
    ? `${profile.displayName} — ${profile.headline} | MRF-QR`
    : `${profile.displayName} (@${profile.handle}) | MRF-QR`;
  const description =
    profile.bioText ||
    profile.headline ||
    `View links, digital contact card, and documents from ${profile.displayName}.`;

  const sameAs = (profile.socialLinks || [])
    .map((s) => s.url)
    .filter((u) => /^https?:\/\//i.test(u));

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': profile.vcardFields?.company ? 'LocalBusiness' : 'Person',
    name: profile.displayName,
    description,
    url: canonicalUrl,
    ...(imageUrl ? { image: imageUrl } : {}),
    ...(profile.vcardFields?.jobTitle ? { jobTitle: profile.vcardFields.jobTitle } : {}),
    ...(profile.vcardFields?.email ? { email: profile.vcardFields.email } : {}),
    ...(profile.vcardFields?.phone ? { telephone: profile.vcardFields.phone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const meta: SeoMetaPayload = {
    title,
    description,
    canonicalUrl,
    imageUrl,
    ogType: 'profile',
    siteName: 'MRF-QR',
    jsonLd,
  };
  return {
    profile,
    isStopped: false,
    whatsappNumber: lookup?.whatsappNumber || '07729298910',
    meta,
    cleanHandle,
  };
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection in MRF-QR server:', reason);
});

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  const cliPortRaw = parseCliFlag('--port', '-p');
  const cliPort = cliPortRaw ? Number(cliPortRaw) : NaN;
  const port = Number.isFinite(cliPort) && cliPort > 0 ? cliPort : Number(process.env.PORT) || 3000;
  const host = parseCliFlag('--host') || process.env.HOST || '0.0.0.0';

  app.set('trust proxy', 1);

  // Baseline security headers & CORS for PWA/Store packagers (PWABuilder, Digital Asset Links)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    if (
      req.path === '/manifest.webmanifest' ||
      req.path === '/sw.js' ||
      req.path === '/dev-sw.js' ||
      req.path.startsWith('/.well-known/') ||
      req.path.startsWith('/pwa-') ||
      req.path.startsWith('/store-') ||
      req.path === '/apple-touch-icon.png'
    ) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false }));

  registerRoutes(app);
  registerAgentDiscoveryRoutes(app);

  // Ensure /sw.js always serves JavaScript (never SPA HTML) even in dev preview mode
  app.get('/sw.js', (req, res, next) => {
    const builtSwPath = path.resolve(process.cwd(), 'dist', 'sw.js');
    if (fs.existsSync(builtSwPath)) {
      return res
        .status(200)
        .setHeader('Content-Type', 'application/javascript; charset=utf-8')
        .setHeader('Service-Worker-Allowed', '/')
        .sendFile(builtSwPath);
    }
    next();
  });

  let viteInstance: { close: () => Promise<void> } | null = null;
  const isDev = process.env.NODE_ENV !== 'production';
  const templatePath = isDev
    ? path.resolve(process.cwd(), 'index.html')
    : path.resolve(process.cwd(), 'dist', 'index.html');

  let vite: Awaited<ReturnType<(typeof import('vite'))['createServer']>> | null = null;
  const hmrDisabled = process.env.DISABLE_HMR !== 'false';
  if (isDev) {
    const { createServer: createViteServer } = await import('vite');
    vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: hmrDisabled ? false : { server: httpServer },
        ...(hmrDisabled ? { ws: false } : {}),
      },
      appType: 'spa',
    });
    viteInstance = vite;
  }

  const loadHtmlTemplate = async (originalUrl: string): Promise<string> => {
    const raw = fs.readFileSync(templatePath, 'utf8');
    if (vite) {
      return vite.transformIndexHtml(originalUrl, raw);
    }
    return raw;
  };

  // Public agent-ready routes: /, /about, /contact, /terms, /privacy
  app.get(['/', '/about', '/contact', '/terms', '/privacy'], async (req, res, next) => {
    try {
      const normalized = normalizePathNoTrailingSlash(req.path);
      const route = PUBLIC_INFO_ROUTE_MAP[normalized] || 'home';
      const baseUrl = resolveRequestBaseUrl(req);
      const ctx = await loadAgentSiteContext();

      setAgentDiscoveryHeaders(res, baseUrl, normalized);

      if (prefersMarkdown(req)) {
        const md = renderMarkdownForRoute(route, baseUrl, ctx);
        return res.status(200).setHeader('Content-Type', 'text/markdown; charset=utf-8').send(md);
      }

      const template = await loadHtmlTemplate(req.originalUrl);
      const html = injectSsrPageHtml(template, route, baseUrl, ctx);
      return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    } catch (err) {
      next(err);
    }
  });

  // Public bio routes: /@:handle and /u/:handle
  app.get(['/@:handle', '/u/:handle'], async (req, res, next) => {
    try {
      const baseUrl = resolveRequestBaseUrl(req);
      const bioData = await resolveBioPageData(req.params.handle, baseUrl);
      if (!bioData) {
        if (prefersMarkdown(req)) {
          return res
            .status(404)
            .setHeader('Content-Type', 'text/markdown; charset=utf-8')
            .send(`# 404 — Profile Not Found\n\nNo published profile exists at \`${req.path}\`.\n`);
        }
        const template = await loadHtmlTemplate(req.originalUrl);
        return res
          .status(404)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .send(render404Html(template, req.path, baseUrl));
      }

      if (bioData.isStopped) {
        const waDigits = bioData.whatsappNumber.replace(/\D/g, '');
        const waNormalized =
          waDigits.startsWith('07') && waDigits.length === 11
            ? `964${waDigits.slice(1)}`
            : waDigits;
        const waUrl = waNormalized ? `https://wa.me/${waNormalized}` : `${baseUrl}/contact`;
        if (prefersMarkdown(req)) {
          return res
            .status(200)
            .setHeader('Content-Type', 'text/markdown; charset=utf-8')
            .send(
              `# Account Suspended or Free Trial Ended (@${bioData.cleanHandle})\n\nThis page is currently suspended or its free trial has ended. Contact the manager on WhatsApp: ${waUrl}\n`
            );
        }
        const template = await loadHtmlTemplate(req.originalUrl);
        let html = injectHeadMetadata(template, bioData.meta);
        html = html.replace('</head>', `  <meta name="robots" content="noindex, nofollow" />\n  </head>`);
        const ssrStopped = `<div class="mrf-ssr"><main>
  <h1>Account Suspended or Free Trial Ended (@${escapeHtmlAttr(bioData.cleanHandle)})</h1>
  <p>This page is currently suspended or the free trial has ended. Contact the manager on WhatsApp.</p>
  <p><a href="${escapeHtmlAttr(waUrl)}">Contact Manager on WhatsApp (${escapeHtmlAttr(bioData.whatsappNumber)})</a></p>
</main></div>`;
        html = html.replace(
          /<div\s+id=["']root["']\s*>\s*<\/div>/i,
          `<div id="root">\n${ssrStopped}\n    </div>`
        );
        return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      }

      setAgentDiscoveryHeaders(res, baseUrl, `/@${encodeURIComponent(bioData.cleanHandle)}`);

      if (prefersMarkdown(req) && bioData.profile) {
        const md = renderBioMarkdown(bioData.profile, baseUrl);
        return res.status(200).setHeader('Content-Type', 'text/markdown; charset=utf-8').send(md);
      }

      const template = await loadHtmlTemplate(req.originalUrl);
      let html = injectHeadMetadata(template, bioData.meta);
      const ssrFallback = `<div class="mrf-ssr"><main>
  <h1>${escapeHtmlAttr(bioData.meta.title)}</h1>
  <p>${escapeHtmlAttr(bioData.meta.description)}</p>
  <p><a href="/">MRF-QR Home</a> · <a href="/about">About</a> · <a href="/contact">Contact</a></p>
</main></div>`;
      html = html.replace(
        /<div\s+id=["']root["']\s*>\s*<\/div>/i,
        `<div id="root">\n${ssrFallback}\n    </div>`
      );
      return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
    } catch (err) {
      next(err);
    }
  });

  // Admin portal SPA route
  app.get(['/admin', '/admin/*'], async (req, res, next) => {
    try {
      const template = await loadHtmlTemplate(req.originalUrl);
      return res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(template);
    } catch (err) {
      next(err);
    }
  });

  if (vite) {
    // Allow Vite to handle module/asset requests cleanly while returning HTTP 404 for unknown page routes
    app.use((req, res, next) => {
      if (
        (req.method === 'GET' || req.method === 'HEAD') &&
        !req.path.startsWith('/api/') &&
        !req.path.startsWith('/.well-known/') &&
        !isViteOrStaticAssetPath(req.path)
      ) {
        const baseUrl = resolveRequestBaseUrl(req);
        if (prefersMarkdown(req)) {
          return res
            .status(404)
            .setHeader('Content-Type', 'text/markdown; charset=utf-8')
            .send(`# 404 — Page Not Found\n\nThe requested page \`${req.path}\` was not found.\n`);
        }
        return loadHtmlTemplate(req.originalUrl)
          .then((template) => {
            res
              .status(404)
              .setHeader('Content-Type', 'text/html; charset=utf-8')
              .send(render404Html(template, req.path, baseUrl));
          })
          .catch(next);
      }
      return next();
    });
    if (hmrDisabled) {
      // Serve a clean no-WebSocket Vite client shim so Vite 8 never logs
      // "WebSocket closed without opened" when HMR is disabled behind a proxy.
      app.get('/@vite/client', (_req, res) => {
        res
          .status(200)
          .setHeader('Content-Type', 'application/javascript; charset=utf-8')
          .setHeader('Cache-Control', 'no-store')
          .send(`const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== '.' && url[0] !== '/')) return url;
  const pathname = url.replace(/[?#].*$/, '');
  const search = (url.match(/\\?[^#]*/) || [''])[0];
  const hash = (url.match(/#.*$/) || [''])[0];
  return pathname + (search ? search + '&' + queryToInject : '?' + queryToInject) + hash;
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export class ErrorOverlay {}
`);
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use((req, res, next) => {
      if (req.path === '/sw.js' || req.path === '/dev-sw.js') {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Service-Worker-Allowed', '/');
      } else if (req.path === '/manifest.webmanifest' || req.path === '/offline.html') {
        res.setHeader('Cache-Control', 'no-cache');
      }
      next();
    });
    app.use(express.static(distDir));
    app.use(async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        return next();
      }
      const baseUrl = resolveRequestBaseUrl(req);
      if (prefersMarkdown(req)) {
        return res
          .status(404)
          .setHeader('Content-Type', 'text/markdown; charset=utf-8')
          .send(`# 404 — Page Not Found\n\nThe requested page \`${req.path}\` was not found.\n`);
      }
      try {
        const template = fs.readFileSync(templatePath, 'utf8');
        return res
          .status(404)
          .setHeader('Content-Type', 'text/html; charset=utf-8')
          .send(render404Html(template, req.path, baseUrl));
      } catch (err) {
        return next(err);
      }
    });
  }

  const shutdown = () => {
    void viteInstance?.close().catch(() => {});
    httpServer.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(port, host, () => {
      httpServer.off('error', reject);
      console.log(`MRF-QR server listening on http://${host}:${port}`);
      resolve();
    });
  });
}

startServer().catch((err) => {
  console.error('Failed to start MRF-QR server:', err);
  process.exit(1);
});
