export interface SeoMetaPayload {
  title: string;
  description: string;
  canonicalUrl: string;
  imageUrl?: string | null;
  imageType?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  imageAlt?: string | null;
  ogType?: 'website' | 'profile' | 'article';
  siteName?: string;
  jsonLd?: Record<string, unknown> | null;
}

const CRAWLER_UA_RE =
  /(WhatsApp|facebookexternalhit|Facebot|Twitterbot|TelegramBot|LinkedInBot|Slackbot|Discordbot|Pinterest|Embedly|SkypeUriPreview|Applebot)/i;

export function isSocialCrawlerUserAgent(userAgent: string): boolean {
  return CRAWLER_UA_RE.test(userAgent || '');
}

export function escapeHtmlAttr(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeJsonLd(obj: Record<string, unknown>): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function injectHeadMetadata(htmlTemplate: string, meta: SeoMetaPayload): string {
  const safeTitle = escapeHtmlAttr(meta.title.slice(0, 140));
  const safeDescription = escapeHtmlAttr(meta.description.slice(0, 300));
  const safeCanonical = escapeHtmlAttr(meta.canonicalUrl);
  const safeSiteName = escapeHtmlAttr(meta.siteName || 'MRF-QR');
  const safeType = escapeHtmlAttr(meta.ogType || 'website');
  const safeImage = meta.imageUrl ? escapeHtmlAttr(meta.imageUrl) : '';

  const tags: string[] = [
    `<title>${safeTitle}</title>`,
    `<meta name="description" content="${safeDescription}" />`,
    `<link rel="canonical" href="${safeCanonical}" />`,
    `<meta property="og:site_name" content="${safeSiteName}" />`,
    `<meta property="og:type" content="${safeType}" />`,
    `<meta property="og:title" content="${safeTitle}" />`,
    `<meta property="og:description" content="${safeDescription}" />`,
    `<meta property="og:url" content="${safeCanonical}" />`,
    `<meta name="twitter:card" content="${safeImage ? 'summary_large_image' : 'summary'}" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDescription}" />`,
  ];

  if (safeImage) {
    tags.push(`<meta property="og:image" content="${safeImage}" />`);
    if (meta.imageType) {
      tags.push(`<meta property="og:image:type" content="${escapeHtmlAttr(meta.imageType)}" />`);
    }
    if (meta.imageWidth) {
      tags.push(`<meta property="og:image:width" content="${String(Math.round(meta.imageWidth))}" />`);
    }
    if (meta.imageHeight) {
      tags.push(`<meta property="og:image:height" content="${String(Math.round(meta.imageHeight))}" />`);
    }
    if (meta.imageAlt) {
      tags.push(`<meta property="og:image:alt" content="${escapeHtmlAttr(meta.imageAlt)}" />`);
    }
    tags.push(`<meta name="twitter:image" content="${safeImage}" />`);
  }

  if (meta.jsonLd) {
    tags.push(`<script type="application/ld+json">${escapeJsonLd(meta.jsonLd)}</script>`);
  }

  const cleaned = htmlTemplate
    .replace(/<title>[\s\S]*?<\/title>/i, '')
    .replace(/<meta\s+name=["']description["'][^>]*\/?>/gi, '')
    .replace(/<meta\s+property=["']og:[^"']+["'][^>]*\/?>/gi, '')
    .replace(/<meta\s+name=["']twitter:[^"']+["'][^>]*\/?>/gi, '')
    .replace(/<link\s+rel=["']canonical["'][^>]*\/?>/gi, '')
    .replace(/<script\s+type=["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script>/gi, '');

  const injectionBlock = `\n    ${tags.join('\n    ')}\n`;
  if (/<\/head>/i.test(cleaned)) {
    return cleaned.replace(/<\/head>/i, `${injectionBlock}  </head>`);
  }
  return cleaned;
}

export function renderCrawlerPreviewHtml(meta: SeoMetaPayload): string {
  const base = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>MRF-QR</title>
  </head>
  <body>
    <p><a href="${escapeHtmlAttr(meta.canonicalUrl)}">${escapeHtmlAttr(meta.title)}</a></p>
  </body>
</html>`;
  return injectHeadMetadata(base, meta);
}
