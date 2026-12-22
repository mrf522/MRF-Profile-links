import type { Express, Request, Response } from 'express';
import {
  db,
  type BioProfileRecord,
  type CreditPackageRecord,
  type SalesSettingsRecord,
  type SubscriptionPlanRecord,
} from './db.ts';
import { escapeHtmlAttr, injectHeadMetadata, type SeoMetaPayload } from './seoMeta.ts';

export type PublicInfoRoute = 'home' | 'about' | 'contact' | 'terms' | 'privacy';

export interface AgentSiteContext {
  plans: SubscriptionPlanRecord[];
  packages: CreditPackageRecord[];
  salesSettings: SalesSettingsRecord;
  publishedHandles: string[];
  featuredProfile: BioProfileRecord | null;
  contactEmail: string;
  contactPhoneDisplay: string;
  contactPhoneTel: string;
  whatsappUrl: string;
  sameAsUrls: string[];
}

const DEFAULT_EMAIL = 'mrf.corb@gmail.com';
const DEFAULT_PHONE_LOCAL = '07729298910';

export function resolveRequestBaseUrl(req: Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

function normalizePhoneForTelAndWa(raw: string | undefined | null): {
  display: string;
  tel: string;
  wa: string;
} {
  const cleaned = String(raw || DEFAULT_PHONE_LOCAL).trim();
  let digits = cleaned.replace(/[^0-9]/g, '');
  if (!digits) digits = '9647729298910';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) {
    digits = `964${digits.slice(1)}`;
  } else if (digits.startsWith('7') && digits.length === 10) {
    digits = `964${digits}`;
  }
  const tel = `+${digits}`;
  return {
    display: tel,
    tel,
    wa: `https://wa.me/${digits}`,
  };
}

function formatPlanPrice(priceCents: number, currency: string): string {
  const upper = String(currency || 'USD').toUpperCase();
  if (upper === 'IQD') {
    return `${Math.round(priceCents / 100).toLocaleString('en-US')} IQD`;
  }
  const amount = priceCents / 100;
  return Number.isInteger(amount) ? `$${amount}` : `$${amount.toFixed(2)}`;
}

export async function loadAgentSiteContext(): Promise<AgentSiteContext> {
  const fallbackSales: SalesSettingsRecord = {
    whatsappNumber: DEFAULT_PHONE_LOCAL,
    telegramHandle: '',
    paymentInstructionsAr: '',
    paymentInstructionsEn: '',
    merchantQrImageUrl: null,
    merchantQrLabelAr: '',
    merchantQrLabelEn: '',
    landingTheme: 'obsidian_gold',
    updatedAt: new Date().toISOString(),
  };

  let plans: SubscriptionPlanRecord[] = [];
  let packages: CreditPackageRecord[] = [];
  let salesSettings: SalesSettingsRecord = fallbackSales;
  let publishedHandles: string[] = ['mrfcorb'];
  let featuredProfile: BioProfileRecord | null = null;

  try {
    const snap = await db.read((state) => ({
      plans: state.subscriptionPlans.filter((p) => p.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
      packages: state.creditPackages.filter((p) => p.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
      salesSettings: state.salesSettings,
      bioProfiles: state.bioProfiles.filter((b) => b.isPublished),
    }));
    plans = snap.plans;
    packages = snap.packages;
    salesSettings = snap.salesSettings || fallbackSales;
    const handles = Array.from(new Set(snap.bioProfiles.map((b) => b.handle)));
    if (handles.length > 0) {
      publishedHandles = handles;
    }
    featuredProfile =
      snap.bioProfiles.find((b) => b.handle === 'mrfcorb') || snap.bioProfiles[0] || null;
  } catch {
    // Serve safe static defaults if DB is temporarily cooling down
  }

  const phone = normalizePhoneForTelAndWa(salesSettings.whatsappNumber);
  const sameAsSet = new Set<string>([phone.wa]);

  const tg = String(salesSettings.telegramHandle || '').trim().replace(/^@+/, '');
  if (tg && /^[a-zA-Z0-9_]{3,64}$/.test(tg)) {
    sameAsSet.add(`https://t.me/${tg}`);
  }
  if (featuredProfile?.socialLinks) {
    for (const s of featuredProfile.socialLinks) {
      if (s.url && /^https?:\/\//i.test(s.url)) {
        sameAsSet.add(s.url);
      }
    }
  }
  if (featuredProfile?.vcardFields?.website && /^https?:\/\//i.test(featuredProfile.vcardFields.website)) {
    sameAsSet.add(featuredProfile.vcardFields.website);
  }
  // Ensure multiple verifiable external profiles are always linked in sameAs
  sameAsSet.add('https://mrf-qr.shop/@mrfcorb');

  return {
    plans,
    packages,
    salesSettings,
    publishedHandles,
    featuredProfile,
    contactEmail: DEFAULT_EMAIL,
    contactPhoneDisplay: phone.display,
    contactPhoneTel: phone.tel,
    whatsappUrl: phone.wa,
    sameAsUrls: Array.from(sameAsSet),
  };
}

export function prefersMarkdown(req: Request): boolean {
  const raw = String(req.headers.accept || '').toLowerCase();
  if (!raw.includes('text/markdown')) return false;
  if (!raw.includes('text/html')) return true;
  return req.accepts(['text/html', 'text/markdown']) === 'text/markdown';
}

export function setAgentDiscoveryHeaders(res: Response, baseUrl: string, currentPath = '/'): void {
  const normalizedPath = currentPath.startsWith('/') ? currentPath : `/${currentPath}`;
  const linkHeader = [
    `<${baseUrl}/llms.txt>; rel="alternate"; type="text/plain"; title="llms.txt"`,
    `<${baseUrl}${normalizedPath}>; rel="alternate"; type="text/markdown"`,
    `<${baseUrl}/.well-known/mcp/server-card.json>; rel="service-desc"; type="application/json"`,
    `<${baseUrl}/sitemap.xml>; rel="sitemap"; type="application/xml"`,
  ].join(', ');
  res.setHeader('Link', linkHeader);
  res.setHeader('Vary', 'Accept');
}

const HOMEPAGE_FAQS = [
  {
    q: 'Do visitors need an app to scan my QR code?',
    a: 'No. Every MRF-QR code opens instantly in any smartphone camera (iPhone or Android) straight in the browser with no downloads required.',
  },
  {
    q: 'What happens to my printed QR when I replace a PDF?',
    a: 'Your printed QR code never changes. Upload a new PDF version inside your dashboard and every existing printed menu, card, or brochure automatically serves the new file.',
  },
  {
    q: 'Are scans and link clicks really free forever?',
    a: 'Yes. Bio page visits, QR scans, and link clicks are always free and unlimited. Credits are only used when uploading or replacing PDF files (1 credit = 1 MB).',
  },
  {
    q: 'How do plan upgrades and credit packs activate?',
    a: 'Enter your purchased serial number right inside your dashboard wallet to instantly activate a subscription plan or add credit packs to your balance.',
  },
];

export function buildHomepageJsonLd(baseUrl: string, ctx: AgentSiteContext): Record<string, unknown> {
  const planPrices = ctx.plans.map((p) => p.priceCents / 100).filter((n) => Number.isFinite(n) && n >= 0);
  const lowPrice = planPrices.length > 0 ? String(Math.min(0, ...planPrices)) : '0';
  const highPrice = planPrices.length > 0 ? String(Math.max(...planPrices)) : '15';
  const primaryCurrency = ctx.plans[0]?.currency || 'USD';

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${baseUrl}/#organization`,
        name: 'MRF-QR',
        alternateName: 'MRF-QR Platform',
        url: `${baseUrl}/`,
        logo: `${baseUrl}/assets/aistudio/logo_1a07717b.png`,
        description:
          'Bilingual Arabic & English platform for customizable link-in-bio hubs, digital vCard contacts, email signatures, and permanent Dynamic PDF-to-QR codes.',
        email: ctx.contactEmail,
        telephone: ctx.contactPhoneTel,
        contactPoint: [
          {
            '@type': 'ContactPoint',
            telephone: ctx.contactPhoneTel,
            email: ctx.contactEmail,
            contactType: 'customer support',
            availableLanguage: ['Arabic', 'English'],
          },
        ],
        sameAs: ctx.sameAsUrls,
      },
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        name: 'MRF-QR',
        url: `${baseUrl}/`,
        publisher: { '@id': `${baseUrl}/#organization` },
        inLanguage: ['en', 'ar'],
      },
      {
        '@type': 'SoftwareApplication',
        '@id': `${baseUrl}/#application`,
        name: 'MRF-QR',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'All',
        url: `${baseUrl}/`,
        description:
          'Create link-in-bio pages, vCard digital business cards, and swappable Dynamic PDF QR codes with real-time scan and click analytics.',
        provider: { '@id': `${baseUrl}/#organization` },
        offers: {
          '@type': 'AggregateOffer',
          priceCurrency: primaryCurrency,
          lowPrice,
          highPrice,
          offerCount: Math.max(1, ctx.plans.length),
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${baseUrl}/#faq`,
        mainEntity: HOMEPAGE_FAQS.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a,
          },
        })),
      },
    ],
  };
}

function buildInfoPageMeta(
  route: PublicInfoRoute,
  baseUrl: string,
  ctx: AgentSiteContext
): SeoMetaPayload {
  const imageMeta = {
    imageUrl: `${baseUrl}/og-share.jpg`,
    imageType: 'image/jpeg',
    imageWidth: 1200,
    imageHeight: 630,
    imageAlt: 'MRF-QR — All Your Links in One QR',
  };
  if (route === 'about') {
    return {
      title: 'About MRF-QR — Dynamic PDF QR & Digital Identity Hub',
      description:
        'Learn how MRF-QR helps businesses and creators unify link-in-bio pages, digital vCards, and swappable PDF QR codes without reprinting.',
      canonicalUrl: `${baseUrl}/about`,
      ...imageMeta,
      ogType: 'website',
      siteName: 'MRF-QR',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'AboutPage',
        name: 'About MRF-QR',
        url: `${baseUrl}/about`,
        mainEntity: { '@id': `${baseUrl}/#organization` },
      },
    };
  }
  if (route === 'contact') {
    return {
      title: 'Contact MRF-QR — Sales, Support & Activation Help',
      description:
        'Reach MRF-QR support by email, phone, WhatsApp, or Telegram for account setup, serial activation codes, and enterprise PDF QR onboarding.',
      canonicalUrl: `${baseUrl}/contact`,
      ...imageMeta,
      ogType: 'website',
      siteName: 'MRF-QR',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'ContactPage',
        name: 'Contact MRF-QR',
        url: `${baseUrl}/contact`,
        mainEntity: {
          '@type': 'Organization',
          name: 'MRF-QR',
          url: `${baseUrl}/`,
          email: ctx.contactEmail,
          telephone: ctx.contactPhoneTel,
          sameAs: ctx.sameAsUrls,
        },
      },
    };
  }
  if (route === 'terms') {
    return {
      title: 'Terms of Service — MRF-QR',
      description:
        'Read MRF-QR Terms of Service covering dynamic QR routing, PDF hosting credits, acceptable use, and serial code activation.',
      canonicalUrl: `${baseUrl}/terms`,
      ...imageMeta,
      ogType: 'website',
      siteName: 'MRF-QR',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Terms of Service — MRF-QR',
        url: `${baseUrl}/terms`,
      },
    };
  }
  if (route === 'privacy') {
    return {
      title: 'Privacy Policy — MRF-QR',
      description:
        'Read MRF-QR Privacy Policy detailing account security, hashed visitor analytics, OTP verification, and stored document controls.',
      canonicalUrl: `${baseUrl}/privacy`,
      ...imageMeta,
      ogType: 'website',
      siteName: 'MRF-QR',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: 'Privacy Policy — MRF-QR',
        url: `${baseUrl}/privacy`,
      },
    };
  }
  return {
    title: 'MRF-QR — Dynamic PDF QR, Digital Cards & Link-in-Bio',
    description:
      'Create customizable link-in-bio pages, one-tap vCard contacts, and permanent PDF QR codes you can update anytime without reprinting.',
    canonicalUrl: `${baseUrl}/`,
    ...imageMeta,
    ogType: 'website',
    siteName: 'MRF-QR',
    jsonLd: buildHomepageJsonLd(baseUrl, ctx),
  };
}

function renderSsrBodyHtml(
  route: PublicInfoRoute,
  baseUrl: string,
  ctx: AgentSiteContext
): string {
  const nav = `<header>
  <nav aria-label="Primary navigation">
    <a href="/">MRF-QR</a>
    <a href="/about">About</a>
    <a href="/contact">Contact</a>
    <a href="/terms">Terms</a>
    <a href="/privacy">Privacy</a>
    <a href="/@mrfcorb">Live Demo (@mrfcorb)</a>
  </nav>
</header>`;

  const footer = `<footer>
  <p><strong>MRF-QR</strong> — Unified Link-in-Bio, Digital vCard &amp; Dynamic PDF-to-QR Platform.</p>
  <nav aria-label="Footer links">
    <a href="/about">About</a>
    <a href="/contact">Contact</a>
    <a href="/terms">Terms of Service</a>
    <a href="/privacy">Privacy Policy</a>
    <a href="mailto:${escapeHtmlAttr(ctx.contactEmail)}">${escapeHtmlAttr(ctx.contactEmail)}</a>
    <a href="tel:${escapeHtmlAttr(ctx.contactPhoneTel)}">${escapeHtmlAttr(ctx.contactPhoneDisplay)}</a>
  </nav>
</footer>`;

  let mainContent = '';
  if (route === 'about') {
    mainContent = `<main>
  <h1>About MRF-QR</h1>
  <p>MRF-QR is a bilingual (Arabic RTL and English LTR) digital identity and document routing platform. Businesses, restaurants, creators, and teams use MRF-QR to combine a customizable link-in-bio hub, a one-tap vCard contact card, and permanent dynamic PDF QR codes under a single workflow.</p>
  <h2>Core Capabilities</h2>
  <ul>
    <li><strong>Permanent Dynamic PDF-to-QR Codes:</strong> Replace the underlying PDF menu, catalog, brochure, or CV at any time while keeping the printed QR code identical.</li>
    <li><strong>Custom Link-in-Bio Pages (/@handle):</strong> Publish mobile-first brand hubs with 14 visual themes, embedded video/audio, inquiry forms, and live click tracking.</li>
    <li><strong>One-Tap Digital vCard &amp; Email Signatures:</strong> Let clients save your phone, email, company, and location straight to phone contacts.</li>
    <li><strong>Passkeys &amp; Phone Verification:</strong> Fast account protection with WebAuthn biometric passkeys and WhatsApp/SMS OTP verification.</li>
  </ul>
  <h2>Contact &amp; Verification</h2>
  <p>Need onboarding help? Email <a href="mailto:${escapeHtmlAttr(ctx.contactEmail)}">${escapeHtmlAttr(ctx.contactEmail)}</a> or call <a href="tel:${escapeHtmlAttr(ctx.contactPhoneTel)}">${escapeHtmlAttr(ctx.contactPhoneDisplay)}</a>.</p>
</main>`;
  } else if (route === 'contact') {
    mainContent = `<main>
  <h1>Contact MRF-QR Support &amp; Sales</h1>
  <p>Reach the MRF-QR team for subscription serial activation, enterprise onboarding, technical assistance, or billing questions.</p>
  <h2>Direct Contact Channels</h2>
  <ul>
    <li>Email: <a href="mailto:${escapeHtmlAttr(ctx.contactEmail)}">${escapeHtmlAttr(ctx.contactEmail)}</a></li>
    <li>Phone: <a href="tel:${escapeHtmlAttr(ctx.contactPhoneTel)}">${escapeHtmlAttr(ctx.contactPhoneDisplay)}</a></li>
    <li>WhatsApp: <a href="${escapeHtmlAttr(ctx.whatsappUrl)}" rel="noopener noreferrer">${escapeHtmlAttr(ctx.whatsappUrl)}</a></li>
    <li>Public Showcase Profile: <a href="/@mrfcorb">${escapeHtmlAttr(baseUrl)}/@mrfcorb</a></li>
  </ul>
  <h2>Business Hours</h2>
  <p>Online support requests via email and WhatsApp are handled daily, with immediate serial code activation through your MRF-QR dashboard.</p>
</main>`;
  } else if (route === 'terms') {
    mainContent = `<main>
  <h1>Terms of Service — MRF-QR</h1>
  <p>By creating an account or publishing dynamic QR codes and bio pages on MRF-QR, you agree to these service terms.</p>
  <h2>1. Accounts &amp; Published Content</h2>
  <p>You retain full ownership of uploaded PDF files, profile branding, and links. You are responsible for ensuring uploaded documents and destination links comply with applicable laws and do not distribute malware, phishing, or infringing material.</p>
  <h2>2. Credits, Subscriptions &amp; Serial Codes</h2>
  <p>Scanning dynamic QR codes and visiting published bio pages are free with unlimited traffic. Upload credits (1 credit per MB) are consumed only when uploading or replacing PDF documents. Redeemed subscription and credit serial codes are final once activated.</p>
  <h2>3. Service Availability</h2>
  <p>MRF-QR reserves the right to disable links or files that violate abuse policies or platform security rules.</p>
  <p>Questions regarding these terms may be sent to <a href="mailto:${escapeHtmlAttr(ctx.contactEmail)}">${escapeHtmlAttr(ctx.contactEmail)}</a> or <a href="tel:${escapeHtmlAttr(ctx.contactPhoneTel)}">${escapeHtmlAttr(ctx.contactPhoneDisplay)}</a>.</p>
</main>`;
  } else if (route === 'privacy') {
    mainContent = `<main>
  <h1>Privacy Policy — MRF-QR</h1>
  <p>MRF-QR collects only the information needed to operate your account, host your PDF documents, verify ownership, and deliver aggregate analytics.</p>
  <h2>1. Data We Process</h2>
  <ul>
    <li><strong>Account Details:</strong> Name, email address, optional company name, and verified mobile number for account authentication and OTP security.</li>
    <li><strong>Aggregate Visitor Analytics:</strong> QR scans and bio link clicks log salted IP hashes, browser/OS family, device type, and referrer host without storing raw visitor IP addresses.</li>
    <li><strong>Documents &amp; Password Protection:</strong> Uploaded PDF files are stored privately and served securely; password-protected PDFs require verified access tokens.</li>
  </ul>
  <h2>2. Your Rights &amp; Contact</h2>
  <p>Account owners can edit or delete bio links and PDFs from the dashboard at any time. For privacy requests, contact <a href="mailto:${escapeHtmlAttr(ctx.contactEmail)}">${escapeHtmlAttr(ctx.contactEmail)}</a>.</p>
</main>`;
  } else {
    const planItems =
      ctx.plans.length > 0
        ? ctx.plans
            .map(
              (p) =>
                `<li><strong>${escapeHtmlAttr(p.nameEn)}</strong> (${escapeHtmlAttr(formatPlanPrice(p.priceCents, p.currency))} / ${escapeHtmlAttr(p.billingInterval)}): ${p.creditsPerCycle} credits per cycle, max ${p.maxPdfSizeMb} MB PDF — ${escapeHtmlAttr(p.descriptionEn)}</li>`
            )
            .join('\n')
        : '<li>Starter, Pro, and Business monthly plans with dynamic PDF swap credits and unlimited QR scans.</li>';

    const packageItems =
      ctx.packages.length > 0
        ? ctx.packages
            .map(
              (pkg) =>
                `<li><strong>${escapeHtmlAttr(pkg.nameEn)}</strong>: +${pkg.creditsAmount} credits (${escapeHtmlAttr(formatPlanPrice(pkg.priceCents, pkg.currency))})</li>`
            )
            .join('\n')
        : '';

    const faqItems = HOMEPAGE_FAQS.map(
      (f) => `<article><h3>${escapeHtmlAttr(f.q)}</h3><p>${escapeHtmlAttr(f.a)}</p></article>`
    ).join('\n');

    mainContent = `<main>
  <section>
    <h1>MRF-QR — One Link. One QR. Always Up to Date.</h1>
    <p>Print your QR code once for business cards, menus, catalogs, or brochures — and update your bio links, digital vCard, or hosted PDF files anytime with zero reprinting and live scan analytics.</p>
    <p>Visitors never need an app. Bio page visits, QR scans, and link clicks are always free and unlimited.</p>
  </section>
  <section>
    <h2>Core Platform Features</h2>
    <ul>
      <li><strong>Link-in-Bio Hub (/@handle):</strong> Mobile-first bilingual profile pages with 14 themes, social icons, embedded video and audio, PDF document blocks, and visitor inquiry forms.</li>
      <li><strong>One-Tap vCard &amp; Email Signature:</strong> Instant downloadable .vcf contact card and copyable HTML email signature synced with your profile.</li>
      <li><strong>Dynamic PDF-to-QR Swapping:</strong> Upload a PDF once or swap new versions anytime while keeping the exact same printed QR code and optional document password protection.</li>
      <li><strong>Real-Time Analytics:</strong> Track total scans, unique visitors, peak activity hours, device types, browsers, and link clicks.</li>
    </ul>
  </section>
  <section>
    <h2>Subscription Plans &amp; Credit Packs</h2>
    <ul>${planItems}</ul>
    ${packageItems ? `<h3>Additional Credit Packages</h3><ul>${packageItems}</ul>` : ''}
  </section>
  <section>
    <h2>Frequently Asked Questions</h2>
    ${faqItems}
  </section>
  <section>
    <h2>Support &amp; Official Contact</h2>
    <p>Email: <a href="mailto:${escapeHtmlAttr(ctx.contactEmail)}">${escapeHtmlAttr(ctx.contactEmail)}</a> · Phone: <a href="tel:${escapeHtmlAttr(ctx.contactPhoneTel)}">${escapeHtmlAttr(ctx.contactPhoneDisplay)}</a> · WhatsApp: <a href="${escapeHtmlAttr(ctx.whatsappUrl)}">${escapeHtmlAttr(ctx.whatsappUrl)}</a> · Demo: <a href="/@mrfcorb">@mrfcorb</a></p>
  </section>
</main>`;
  }

  return `<div class="mrf-ssr">\n${nav}\n${mainContent}\n${footer}\n</div>`;
}

export function injectSsrPageHtml(
  templateHtml: string,
  route: PublicInfoRoute,
  baseUrl: string,
  ctx: AgentSiteContext
): string {
  const meta = buildInfoPageMeta(route, baseUrl, ctx);
  let html = injectHeadMetadata(templateHtml, meta);
  if (ctx.salesSettings?.landingTheme === 'classic_light') {
    html = html.replace(/<body\s+style="background:#09111d">/i, '<body style="background:#f4f3ef">');
  }
  const ssrMarkup = renderSsrBodyHtml(route, baseUrl, ctx);
  html = html.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, `<div id="root">\n${ssrMarkup}\n    </div>`);
  return html;
}

export function renderMarkdownForRoute(
  route: PublicInfoRoute,
  baseUrl: string,
  ctx: AgentSiteContext
): string {
  if (route === 'about') {
    return [
      '# About MRF-QR',
      '',
      '> MRF-QR is a bilingual (Arabic RTL / English LTR) platform uniting Link-in-Bio hubs, digital vCard contacts, and permanent Dynamic PDF-to-QR codes.',
      '',
      '## Key Capabilities',
      '- **Dynamic PDF-to-QR**: Update underlying PDF files without reprinting existing QR codes.',
      '- **Link-in-Bio Hub (`/@handle`)**: 14 themes, video/audio embeds, PDF blocks, inquiry forms, and click analytics.',
      '- **One-Tap Digital vCard (`.vcf`)**: Direct mobile contact saving plus HTML email signature export.',
      '- **Enterprise Security**: Scrypt password hashing, WebAuthn passkeys, and WhatsApp/SMS OTP verification.',
      '',
      '## Links',
      `- [Home](${baseUrl}/)`,
      `- [Contact](${baseUrl}/contact)`,
      `- [Terms of Service](${baseUrl}/terms)`,
      `- [Privacy Policy](${baseUrl}/privacy)`,
      `- [Live Demo (@mrfcorb)](${baseUrl}/@mrfcorb)`,
      '',
    ].join('\n');
  }

  if (route === 'contact') {
    return [
      '# Contact MRF-QR',
      '',
      '> Sales, support, and serial activation assistance for MRF-QR.',
      '',
      '## Contact Channels',
      `- Email: [${ctx.contactEmail}](mailto:${ctx.contactEmail})`,
      `- Phone: [${ctx.contactPhoneDisplay}](tel:${ctx.contactPhoneTel})`,
      `- WhatsApp: [${ctx.whatsappUrl}](${ctx.whatsappUrl})`,
      `- Live Showcase: [@mrfcorb](${baseUrl}/@mrfcorb)`,
      '',
      `## More Pages\n- [Home](${baseUrl}/)\n- [About](${baseUrl}/about)\n- [Terms of Service](${baseUrl}/terms)\n- [Privacy Policy](${baseUrl}/privacy)`,
      '',
    ].join('\n');
  }

  if (route === 'terms') {
    return [
      '# Terms of Service — MRF-QR',
      '',
      '> Terms governing accounts, dynamic QR routing, PDF hosting credits, and serial activations on MRF-QR.',
      '',
      '## 1. Accounts & Content',
      'Account holders retain ownership of uploaded PDF documents and bio links and must comply with applicable laws.',
      '',
      '## 2. Credits & Serial Codes',
      'Bio page visits, QR scans, and link clicks are free forever. Credits (1 credit = 1 MB) apply only when uploading or replacing PDF files.',
      '',
      `## Contact\n- [${ctx.contactEmail}](mailto:${ctx.contactEmail})`,
      '',
    ].join('\n');
  }

  if (route === 'privacy') {
    return [
      '# Privacy Policy — MRF-QR',
      '',
      '> How MRF-QR protects user accounts, phone verification data, and aggregate visitor analytics.',
      '',
      '## Data Practices',
      '- Visitor analytics hash IPs with HMAC salts rather than storing raw visitor IPs.',
      '- Uploaded PDFs are stored privately and support optional password protection.',
      '- Owners may modify or delete links, inquiries, and documents directly inside their dashboard.',
      '',
      `## Contact\n- [${ctx.contactEmail}](mailto:${ctx.contactEmail})`,
      '',
    ].join('\n');
  }

  const planLines =
    ctx.plans.length > 0
      ? ctx.plans.map(
          (p) =>
            `- **${p.nameEn}** — ${formatPlanPrice(p.priceCents, p.currency)} / ${p.billingInterval} (${p.creditsPerCycle} credits/cycle, max ${p.maxPdfSizeMb} MB PDF)`
        )
      : ['- Starter, Pro, and Business plans with dynamic PDF swap credits and unlimited free QR scans.'];

  const faqLines = HOMEPAGE_FAQS.map((f) => `### ${f.q}\n${f.a}`).join('\n\n');

  return [
    '# MRF-QR — One Link. One QR. Always Up to Date.',
    '',
    '> Unified bilingual (Arabic RTL / English LTR) platform for Link-in-Bio pages, digital vCards, and permanent Dynamic PDF-to-QR codes with live analytics.',
    '',
    '## Core Capabilities',
    '- **Link-in-Bio Hub (`/@handle`)**: Custom themes, embedded media, inquiry forms, and live click tracking.',
    '- **One-Tap Digital Business Card (`.vcf`)**: Save phone, email, and company details directly to contacts.',
    '- **Instant PDF-to-QR Updates**: Swap PDF versions anytime without reprinting existing QR codes.',
    '- **Print-Ready QR Studio**: Download high-resolution SVG/PNG codes and poster frames.',
    '',
    '## Plans',
    ...planLines,
    '',
    '## Frequently Asked Questions',
    faqLines,
    '',
    '## Navigation & Contact',
    `- [About MRF-QR](${baseUrl}/about)`,
    `- [Contact & Support](${baseUrl}/contact)`,
    `- [Terms of Service](${baseUrl}/terms)`,
    `- [Privacy Policy](${baseUrl}/privacy)`,
    `- [Live Example Bio (@mrfcorb)](${baseUrl}/@mrfcorb)`,
    `- Email: [${ctx.contactEmail}](mailto:${ctx.contactEmail})`,
    `- Phone: [${ctx.contactPhoneDisplay}](tel:${ctx.contactPhoneTel})`,
    `- [llms.txt](${baseUrl}/llms.txt)`,
    `- [MCP Server Card](${baseUrl}/.well-known/mcp/server-card.json)`,
    '',
  ].join('\n');
}

export function renderBioMarkdown(profile: BioProfileRecord, baseUrl: string): string {
  const canonicalUrl = `${baseUrl}/@${encodeURIComponent(profile.handle)}`;
  const lines = [
    `# ${profile.displayName} (@${profile.handle})`,
    '',
    profile.headline || profile.bioText
      ? `> ${profile.headline || profile.bioText}`
      : `> Public MRF-QR bio profile and digital contact card for ${profile.displayName}.`,
    '',
    profile.bioText && profile.headline ? `${profile.bioText}\n` : '',
    '## Details',
    `- Canonical Page: [${canonicalUrl}](${canonicalUrl})`,
    profile.vcardFields?.email ? `- Email: [${profile.vcardFields.email}](mailto:${profile.vcardFields.email})` : '',
    profile.vcardFields?.phone ? `- Phone: [${profile.vcardFields.phone}](tel:${profile.vcardFields.phone})` : '',
    profile.vcardFields?.company ? `- Company: ${profile.vcardFields.company}` : '',
    profile.vcardFields?.location ? `- Location: ${profile.vcardFields.location}` : '',
  ].filter(Boolean);

  if (profile.socialLinks && profile.socialLinks.length > 0) {
    lines.push('', '## Social Profiles');
    for (const s of profile.socialLinks) {
      if (s.url) {
        lines.push(`- [${s.label || s.platform}](${s.url})`);
      }
    }
  }
  lines.push('');
  return lines.join('\n');
}

export function render404Html(templateHtml: string, reqPath: string, baseUrl: string): string {
  const safePath = escapeHtmlAttr(reqPath);
  const meta: SeoMetaPayload = {
    title: '404 Page Not Found — MRF-QR',
    description: 'The requested page could not be found on MRF-QR.',
    canonicalUrl: `${baseUrl}${reqPath.startsWith('/') ? reqPath : `/${reqPath}`}`,
    ogType: 'website',
    siteName: 'MRF-QR',
  };
  let html = injectHeadMetadata(templateHtml, meta);
  const body = `<main style="max-width:720px;margin:64px auto;padding:24px;font-family:system-ui,sans-serif">
  <h1>404 — Page Not Found</h1>
  <p>The requested URL (<code>${safePath}</code>) does not exist on MRF-QR.</p>
  <p><a href="/">Return to MRF-QR Homepage</a> · <a href="/about">About</a> · <a href="/contact">Contact</a></p>
</main>`;
  html = html.replace(/<div\s+id=["']root["']\s*>\s*<\/div>/i, `<div id="root">\n${body}\n    </div>`);
  return html;
}

export function registerAgentDiscoveryRoutes(app: Express): void {
  // 1. robots.txt with Sitemap and Content-Signal directives
  app.get('/robots.txt', (req: Request, res: Response) => {
    const baseUrl = resolveRequestBaseUrl(req);
    const body = [
      'User-agent: *',
      'Allow: /',
      'Disallow: /admin',
      'Disallow: /api/',
      '',
      'Content-Signal: search=yes, ai-input=yes, ai-train=no',
      '',
      `Sitemap: ${baseUrl}/sitemap.xml`,
      '',
    ].join('\n');
    res.status(200).setHeader('Content-Type', 'text/plain; charset=utf-8').send(body);
  });

  // 2. sitemap.xml listing all core public pages and published @handles
  app.get('/sitemap.xml', async (req: Request, res: Response) => {
    const baseUrl = resolveRequestBaseUrl(req);
    const ctx = await loadAgentSiteContext();
    const today = new Date().toISOString().slice(0, 10);

    const staticUrls = [
      { loc: `${baseUrl}/`, priority: '1.0', changefreq: 'daily' },
      { loc: `${baseUrl}/about`, priority: '0.8', changefreq: 'weekly' },
      { loc: `${baseUrl}/contact`, priority: '0.8', changefreq: 'weekly' },
      { loc: `${baseUrl}/terms`, priority: '0.5', changefreq: 'monthly' },
      { loc: `${baseUrl}/privacy`, priority: '0.5', changefreq: 'monthly' },
    ];

    const bioUrls = ctx.publishedHandles.map((handle) => ({
      loc: `${baseUrl}/@${encodeURIComponent(handle)}`,
      priority: '0.7',
      changefreq: 'daily',
    }));

    const entries = [...staticUrls, ...bioUrls]
      .map(
        (u) => `  <url>
    <loc>${escapeHtmlAttr(u.loc)}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>${u.changefreq}</changefreq>
    <priority>${u.priority}</priority>
  </url>`
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
    res.status(200).setHeader('Content-Type', 'application/xml; charset=utf-8').send(xml);
  });

  // 3. Well-formed llms.txt
  app.get('/llms.txt', async (req: Request, res: Response) => {
    const baseUrl = resolveRequestBaseUrl(req);
    const ctx = await loadAgentSiteContext();
    const lines = [
      '# MRF-QR',
      '',
      '> MRF-QR is a bilingual (Arabic RTL and English LTR) SaaS platform uniting customizable Link-in-Bio hubs, one-tap digital vCard business cards, HTML email signatures, and permanent Dynamic PDF-to-QR codes with live analytics.',
      '',
      'MRF-QR allows businesses and creators to print a QR code once and update the destination links, contact card, or hosted PDF file anytime without reprinting. QR scanning and bio page visits are always free.',
      '',
      '## Key Pages',
      `- [Home](${baseUrl}/): Main platform overview, features, pricing plans, FAQ, and account sign-in/sign-up.`,
      `- [About MRF-QR](${baseUrl}/about): Company overview, platform capabilities, and architecture highlights.`,
      `- [Contact & Support](${baseUrl}/contact): Direct support email, phone, WhatsApp, and onboarding details.`,
      `- [Terms of Service](${baseUrl}/terms): Platform terms covering dynamic QR routing, credits, and serial activations.`,
      `- [Privacy Policy](${baseUrl}/privacy): Account security, hashed analytics, and document privacy policy.`,
      `- [Live Demo Bio (@mrfcorb)](${baseUrl}/@mrfcorb): Example public Link-in-Bio and digital contact card page.`,
      '',
      '## Agent & Developer Interfaces',
      `- [Public Catalog JSON](${baseUrl}/api/catalog): Live subscription plans, credit packages, and public contact settings.`,
      `- [MCP Server Card](${baseUrl}/.well-known/mcp/server-card.json): SEP-1649 Model Context Protocol discovery document.`,
      `- [MCP HTTP Endpoint](${baseUrl}/api/mcp): JSON-RPC 2.0 MCP endpoint exposing public catalog and profile lookup tools.`,
      `- [XML Sitemap](${baseUrl}/sitemap.xml): Machine-readable index of all public pages and published bio profiles.`,
      '',
      '## Contact',
      `- Email: [${ctx.contactEmail}](mailto:${ctx.contactEmail})`,
      `- Phone: [${ctx.contactPhoneDisplay}](tel:${ctx.contactPhoneTel})`,
      `- WhatsApp: [${ctx.whatsappUrl}](${ctx.whatsappUrl})`,
      '',
    ].join('\n');
    res.status(200).setHeader('Content-Type', 'text/plain; charset=utf-8').send(lines);
  });

  // 4. SEP-1649 MCP Server Card
  app.get('/.well-known/mcp/server-card.json', (req: Request, res: Response) => {
    const baseUrl = resolveRequestBaseUrl(req);
    const card = {
      $schema: 'https://modelcontextprotocol.io/schemas/server-card/v1.json',
      name: 'MRF-QR',
      version: '1.0.0',
      description:
        'MRF-QR bilingual Link-in-Bio, digital vCard, and Dynamic PDF-to-QR platform providing public pricing catalog and bio profile lookup tools.',
      serverInfo: {
        name: 'MRF-QR',
        version: '1.0.0',
      },
      endpoint: `${baseUrl}/api/mcp`,
      transport: {
        type: 'streamable-http',
        endpoint: `${baseUrl}/api/mcp`,
      },
      capabilities: {
        tools: {
          listChanged: false,
        },
        resources: {
          subscribe: false,
          listChanged: false,
        },
      },
      tools: [
        {
          name: 'get_catalog',
          description: 'Fetch active MRF-QR subscription plans, credit packages, and public contact settings.',
          inputSchema: {
            type: 'object',
            properties: {},
          },
        },
        {
          name: 'lookup_bio_profile',
          description: 'Fetch a published MRF-QR @handle Link-in-Bio page, social links, and vCard details.',
          inputSchema: {
            type: 'object',
            properties: {
              handle: {
                type: 'string',
                description: 'Public MRF-QR bio handle without @ (e.g. mrfcorb).',
              },
            },
            required: ['handle'],
          },
        },
      ],
      documentationUrl: `${baseUrl}/llms.txt`,
    };
    res.status(200).setHeader('Content-Type', 'application/json; charset=utf-8').json(card);
  });

  // 4b. Android Digital Asset Links for Google Play Trusted Web Activity (TWA)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const packageName = (process.env.ANDROID_PACKAGE_NAME || 'shop.mrfqr.twa').trim();
    const rawFingerprints = (process.env.ANDROID_SHA256_FINGERPRINTS || '')
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^([0-9A-Fa-f]{2}:){31}[0-9A-Fa-f]{2}$/.test(s));

    const payload =
      rawFingerprints.length > 0
        ? [
            {
              relation: ['delegate_permission/common.handle_all_urls'],
              target: {
                namespace: 'android_app',
                package_name: packageName,
                sha256_cert_fingerprints: rawFingerprints,
              },
            },
          ]
        : [];

    res.status(200).setHeader('Content-Type', 'application/json; charset=utf-8').json(payload);
  });

  // 5. Lightweight public MCP HTTP JSON-RPC endpoint backing the Server Card
  app.get('/api/mcp', (req: Request, res: Response) => {
    const baseUrl = resolveRequestBaseUrl(req);
    res.status(200).json({
      name: 'MRF-QR',
      version: '1.0.0',
      protocolVersion: '2025-03-26',
      serverCard: `${baseUrl}/.well-known/mcp/server-card.json`,
      capabilities: {
        tools: { listChanged: false },
        resources: { subscribe: false, listChanged: false },
      },
    });
  });

  app.post('/api/mcp', async (req: Request, res: Response) => {
    const baseUrl = resolveRequestBaseUrl(req);
    const body = (req.body ?? {}) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };
    const id = body.id ?? null;
    const method = String(body.method || '');

    if (method === 'initialize') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: {
            tools: { listChanged: false },
            resources: { subscribe: false, listChanged: false },
          },
          serverInfo: { name: 'MRF-QR', version: '1.0.0' },
        },
      });
    }

    if (method === 'notifications/initialized') {
      return res.status(204).end();
    }

    if (method === 'tools/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          tools: [
            {
              name: 'get_catalog',
              description:
                'Fetch active MRF-QR subscription plans, credit packages, and public contact settings.',
              inputSchema: { type: 'object', properties: {} },
            },
            {
              name: 'lookup_bio_profile',
              description:
                'Fetch a published MRF-QR @handle Link-in-Bio page, social links, and vCard details.',
              inputSchema: {
                type: 'object',
                properties: {
                  handle: { type: 'string', description: 'Public bio handle (e.g. mrfcorb).' },
                },
                required: ['handle'],
              },
            },
          ],
        },
      });
    }

    if (method === 'tools/call') {
      const toolName = String(body.params?.name || '');
      const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
      if (toolName === 'get_catalog') {
        const ctx = await loadAgentSiteContext();
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [
              {
                type: 'text',
                text: JSON.stringify({
                  plans: ctx.plans,
                  packages: ctx.packages,
                  contactEmail: ctx.contactEmail,
                  contactPhone: ctx.contactPhoneTel,
                  whatsappUrl: ctx.whatsappUrl,
                }),
              },
            ],
          },
        });
      }
      if (toolName === 'lookup_bio_profile') {
        const cleanHandle = String(args.handle || '').trim().replace(/^@+/, '').toLowerCase();
        if (!cleanHandle) {
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: 'Handle is required.' }],
            },
          });
        }
        const found = await db
          .read((state) => {
            const p = state.bioProfiles.find((b) => b.handle === cleanHandle && b.isPublished);
            if (!p) return null;
            const links = state.bioLinks
              .filter((l) => l.bioProfileId === p.id && l.isActive)
              .sort((a, b) => a.sortOrder - b.sortOrder)
              .map((l) => ({ title: l.title, blockType: l.blockType, url: l.url }));
            return {
              handle: p.handle,
              displayName: p.displayName,
              headline: p.headline,
              bioText: p.bioText,
              canonicalUrl: `${baseUrl}/@${p.handle}`,
              socialLinks: p.socialLinks,
              vcardFields: p.vcardFields,
              links,
            };
          })
          .catch(() => null);

        if (!found) {
          return res.json({
            jsonrpc: '2.0',
            id,
            result: {
              isError: true,
              content: [{ type: 'text', text: `No published bio profile found for @${cleanHandle}.` }],
            },
          });
        }
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            content: [{ type: 'text', text: JSON.stringify(found) }],
          },
        });
      }
      return res.json({
        jsonrpc: '2.0',
        id,
        error: { code: -32601, message: `Unknown tool: ${toolName}` },
      });
    }

    if (method === 'resources/list') {
      return res.json({
        jsonrpc: '2.0',
        id,
        result: {
          resources: [
            {
              uri: `${baseUrl}/llms.txt`,
              name: 'MRF-QR llms.txt',
              mimeType: 'text/plain',
            },
          ],
        },
      });
    }

    return res.json({
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    });
  });
}
