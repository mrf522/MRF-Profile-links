import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { registerRoutes } from './server/routes.ts';
import { db } from './server/db.ts';
import { injectHeadMetadata, type SeoMetaPayload } from './server/seoMeta.ts';

function resolveRequestBaseUrl(req: express.Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000');
  return `${proto}://${host}`;
}

async function buildBioSeoMeta(handle: string, baseUrl: string): Promise<SeoMetaPayload | null> {
  const cleanHandle = handle.trim().replace(/^@+/, '').toLowerCase();
  if (!cleanHandle) return null;

  const profile = await db.read((state) =>
    state.bioProfiles.find((p) => p.handle === cleanHandle && p.isPublished)
  );
  if (!profile) return null;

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
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  return {
    title,
    description,
    canonicalUrl,
    imageUrl,
    ogType: 'profile',
    siteName: 'MRF-QR',
    jsonLd,
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);

  // Baseline security headers (avoid X-Frame-Options so AI Studio preview iframe works seamlessly)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: false }));

  registerRoutes(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.get('/@:handle', async (req, res, next) => {
      try {
        const meta = await buildBioSeoMeta(req.params.handle, resolveRequestBaseUrl(req));
        if (!meta) return next();
        const templatePath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(templatePath, 'utf8');
        html = await vite.transformIndexHtml(req.originalUrl, html);
        html = injectHeadMetadata(html, meta);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');

    app.get('/@:handle', async (req, res, next) => {
      try {
        const meta = await buildBioSeoMeta(req.params.handle, resolveRequestBaseUrl(req));
        if (!meta) return res.sendFile(indexHtmlPath);
        const template = fs.readFileSync(indexHtmlPath, 'utf8');
        const html = injectHeadMetadata(template, meta);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(html);
      } catch (err) {
        next(err);
      }
    });

    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MRF-QR server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MRF-QR server:', err);
  process.exit(1);
});
