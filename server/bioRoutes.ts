import type { Request, Response, RequestHandler } from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import {
  db,
  type BioAvatarShape,
  type BioBackgroundEffect,
  type BioBlockType,
  type BioButtonDesign,
  type BioButtonStyle,
  type BioCardShadow,
  type BioInquiryStatus,
  type BioLinkRecord,
  type BioProfileRecord,
  type BioSocialItem,
  type BioSocialPlatform,
  type BioThemePreset,
  type BioVcardFields,
  type StoreState,
} from './db.ts';
import {
  buildPeakHours,
  buildUtcDayKeys,
  getRangeCutoffIso,
  parseAnalyticsRange,
  toUtcDayKey,
} from './analyticsUtils.ts';
import {
  escapeVCardValue,
  hashIp,
  normalizeBioHandle,
  parseMediaEmbedUrl,
  parseUserAgent,
  sanitizeExternalUrl,
  validateImageBuffer,
  validateVideoBuffer,
} from './security.ts';
import {
  generateAvatarStorageKey,
  generateVideoStorageKey,
  localStorageAdapter,
} from './storage.ts';
import {
  deleteHostingerAssetByUrl,
  getHostingerStorageStatus,
  isHostingerConfigured,
  uploadBufferToHostinger,
} from './hostingerStorage.ts';

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: {
    fileSize: 4 * 1024 * 1024,
  },
});

const videoUpload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: {
    fileSize: 25 * 1024 * 1024,
  },
});

const INTERNAL_AVATAR_URL_RE = /^\/api\/public\/bio\/avatar\/([a-f0-9-]{36}\.(?:png|jpg|webp|gif))(?:\?v=\d+)?$/i;
const INTERNAL_VIDEO_URL_RE = /^\/api\/public\/bio\/video\/([a-f0-9-]{36}\.(?:mp4|webm|mov))(?:\?v=\d+)?$/i;

function extractLocalAvatarStorageKey(avatarUrl: string | null | undefined): string | null {
  if (!avatarUrl) return null;
  const match = avatarUrl.match(INTERNAL_AVATAR_URL_RE);
  return match ? `avatars/${match[1].toLowerCase()}` : null;
}

function extractLocalVideoStorageKey(videoUrl: string | null | undefined): string | null {
  if (!videoUrl) return null;
  const match = videoUrl.match(INTERNAL_VIDEO_URL_RE);
  return match ? `videos/${match[1].toLowerCase()}` : null;
}

interface AuthenticatedRequest extends Request {
  authUserId?: number;
  authToken?: string;
}

export interface BioAppRouter {
  get: (routePath: string, ...handlers: RequestHandler[]) => void;
  post: (routePath: string, ...handlers: RequestHandler[]) => void;
  put: (routePath: string, ...handlers: RequestHandler[]) => void;
  patch: (routePath: string, ...handlers: RequestHandler[]) => void;
  delete: (routePath: string, ...handlers: RequestHandler[]) => void;
}

export interface BioRouteHelpers {
  requireUser: RequestHandler;
  getClientIp: (req: Request) => string;
  buildPublicBaseUrl: (req: Request) => string;
  checkAndIncrementRateLimit: (
    state: StoreState,
    bucketKey: string,
    maxAttempts: number,
    windowMs: number,
    blockMs: number
  ) => { allowed: boolean; retryAfterSec?: number };
}

const VALID_THEMES = new Set<BioThemePreset>([
  'dark_espresso',
  'editorial_ivory',
  'obsidian_gold',
  'cobalt_studio',
  'forest_slate',
  'pure_monochrome',
  'royal_emerald',
  'aurora_indigo',
  'crimson_velvet',
  'cyber_slate',
  'desert_sand',
  'ocean_breeze',
  'rose_quartz',
  'arctic_frost',
]);

const VALID_CARD_SHADOWS = new Set<BioCardShadow>([
  'none',
  'soft',
  'elevated',
  'hard',
  'glow',
]);

const VALID_BACKGROUND_EFFECTS = new Set<BioBackgroundEffect>([
  'none',
  'aurora',
  'mesh_shift',
  'particles',
  'grid_pulse',
  'spotlight',
  'waves',
  'starfield',
  'silk_grain',
  'topo_lines',
  'carbon_weave',
  'prism_glass',
  'dot_matrix',
  'marble_veins',
]);

const VALID_ICON_KEYS = new Set<string>([
  'auto',
  'whatsapp',
  'instagram',
  'facebook',
  'telegram',
  'phone',
  'map',
  'youtube',
  'tiktok',
  'x',
  'linkedin',
  'snapchat',
  'pdf',
  'video',
  'audio',
  'email',
  'website',
]);

function normalizeIconKey(raw: unknown): string | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw !== 'string') return null;
  const clean = raw.trim().toLowerCase();
  if (!clean || clean === 'auto') return null;
  return VALID_ICON_KEYS.has(clean) ? clean : null;
}

const VALID_BUTTON_STYLES = new Set<BioButtonStyle>(['sharp', 'soft', 'pill']);
const VALID_BUTTON_DESIGNS = new Set<BioButtonDesign>(['glass', 'solid', 'outline', 'vibrant']);
const VALID_AVATAR_SHAPES = new Set<BioAvatarShape>(['circle', 'square', 'banner']);

function normalizeAvatarSize(raw: unknown): number | null {
  if (typeof raw !== 'number' && typeof raw !== 'string') return null;
  const num = Number(raw);
  if (!Number.isFinite(num)) return null;
  return Math.min(180, Math.max(64, Math.round(num)));
}

const VALID_BLOCK_TYPES = new Set<BioBlockType>([
  'link',
  'header',
  'video_embed',
  'audio_embed',
  'pdf_document',
  'inquiry_form',
  'qr_code',
]);

const VALID_SOCIAL_PLATFORMS = new Set<BioSocialPlatform>([
  'instagram',
  'x',
  'linkedin',
  'youtube',
  'tiktok',
  'whatsapp',
  'telegram',
  'github',
  'website',
  'email',
]);

function isValidHexColor(val: unknown): val is string {
  return typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim());
}

function parseIsoOrNull(val: unknown): { ok: boolean; value: string | null } {
  if (val === null || val === undefined || val === '') {
    return { ok: true, value: null };
  }
  if (typeof val !== 'string') return { ok: false, value: null };
  const ms = Date.parse(val);
  if (!Number.isFinite(ms)) return { ok: false, value: null };
  return { ok: true, value: new Date(ms).toISOString() };
}

function generateUniqueHandle(state: StoreState, userId: number, seed: string): string {
  const rawSlug = seed
    .split('@')[0]
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 24);

  const base = rawSlug.length >= 3 ? rawSlug : `creator-${userId}`;
  const candidate0 = normalizeBioHandle(base);
  if (candidate0 && !state.bioProfiles.some((p) => p.handle === candidate0)) {
    return candidate0;
  }

  for (let i = 1; i <= 999; i += 1) {
    const suffixed = normalizeBioHandle(`${base.slice(0, 26)}-${i}`);
    if (suffixed && !state.bioProfiles.some((p) => p.handle === suffixed)) {
      return suffixed;
    }
  }
  return `creator-${userId}-${Date.now().toString(36).slice(-4)}`;
}

function ensureUserBioProfile(state: StoreState, userId: number): BioProfileRecord {
  const existing = state.bioProfiles.find((p) => p.userId === userId);
  if (existing) return existing;

  const user = state.users.find((u) => u.id === userId);
  const userProfile = state.userProfiles.find((p) => p.userId === userId);
  const nowIso = new Date().toISOString();
  const handle = generateUniqueHandle(
    state,
    userId,
    user?.email || userProfile?.fullName || `creator-${userId}`
  );

  const created: BioProfileRecord = {
    id: db.nextId('bioProfiles'),
    userId,
    handle,
    displayName: (userProfile?.fullName || 'Creator').slice(0, 80),
    headline: (userProfile?.companyName || '').slice(0, 120),
    bioText: '',
    avatarUrl: null,
    avatarShape: 'circle',
    avatarSize: 96,
    themePreset: 'dark_espresso',
    buttonStyle: 'soft',
    buttonDesign: 'glass',
    cardShadow: 'soft',
    backgroundEffect: 'none',
    customAccentHex: null,
    qrForegroundHex: '#0F172A',
    qrBackgroundHex: '#FFFFFF',
    qrErrorCorrection: 'M',
    socialLinks: [],
    vcardFields: {
      email: user?.email || '',
      phone: userProfile?.phoneNumber || '',
      company: userProfile?.companyName || '',
      jobTitle: '',
      location: '',
      website: '',
    },
    isPublished: true,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  state.bioProfiles.push(created);
  return created;
}

function serializeBioLinksForEditor(state: StoreState, profileId: number, baseUrl: string) {
  return state.bioLinks
    .filter((l) => l.bioProfileId === profileId)
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
    .map((l) => {
      const embed =
        l.blockType === 'video_embed' || l.blockType === 'audio_embed'
          ? parseMediaEmbedUrl(l.url)
          : null;
      const linkedDoc =
        l.blockType === 'pdf_document' && l.linkedPdfId
          ? state.pdfDocuments.find((d) => d.id === l.linkedPdfId && d.status !== 'deleted')
          : null;
      return {
        ...l,
        embedUrl: embed?.embedUrl ?? null,
        embedProvider: embed?.provider ?? null,
        pdfStatus: linkedDoc?.status ?? null,
        resolvedUrl:
          l.blockType === 'pdf_document' && linkedDoc
            ? `${baseUrl}/d/${linkedDoc.documentToken}`
            : l.url,
      };
    });
}

function normalizeArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

function normalizeSocialPlatformUrl(platform: BioSocialPlatform, rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;

  const ascii = normalizeArabicDigits(trimmed);
  if (platform === 'whatsapp' && /^\+?[0-9\s()-]{6,22}$/.test(ascii)) {
    let digits = ascii.replace(/[^0-9]/g, '');
    if (!ascii.startsWith('+') && digits.startsWith('00')) {
      digits = digits.replace(/^00+/, '');
    }
    if (digits.length >= 6) {
      return sanitizeExternalUrl(`https://wa.me/${digits}`, false);
    }
  }
  if (platform === 'telegram' && /^@[a-zA-Z0-9_]{3,40}$/.test(trimmed)) {
    return sanitizeExternalUrl(`https://t.me/${trimmed.slice(1)}`, false);
  }
  if (platform === 'x' && /^@[a-zA-Z0-9_]{1,20}$/.test(trimmed)) {
    return sanitizeExternalUrl(`https://x.com/${trimmed.slice(1)}`, false);
  }
  if (platform === 'instagram' && /^@[a-zA-Z0-9_.]{1,30}$/.test(trimmed)) {
    return sanitizeExternalUrl(`https://instagram.com/${trimmed.slice(1)}`, false);
  }

  return sanitizeExternalUrl(trimmed, platform === 'email' || platform === 'whatsapp');
}

function normalizeLinkTargetUrl(
  rawUrl: string,
  iconKey: string | null,
  title: string
): { url: string | null; iconKey: string | null } {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) {
    return { url: null, iconKey };
  }
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) {
    return { url: null, iconKey };
  }

  // If it already specifies a URL scheme (https:, http:, tel:, mailto:), sanitize directly
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    return { url: sanitizeExternalUrl(trimmed, true), iconKey };
  }

  // Phone number shorthand (supports ASCII & Arabic/Persian numerals, spaces, dashes, +, parentheses)
  const ascii = normalizeArabicDigits(trimmed);
  if (/^\+?[0-9\s()-]{6,22}$/.test(ascii)) {
    const hasPlus = ascii.trimStart().startsWith('+');
    const rawDigits = ascii.replace(/[^0-9]/g, '');
    if (rawDigits.length >= 6) {
      const wantsWhatsapp =
        iconKey === 'whatsapp' ||
        (!iconKey && /(whatsapp|واتساب|واتس|واطس)/i.test(title));

      if (wantsWhatsapp) {
        const waDigits = !hasPlus && rawDigits.startsWith('00')
          ? rawDigits.replace(/^00+/, '')
          : rawDigits;
        return {
          url: sanitizeExternalUrl(`https://wa.me/${waDigits}`, false),
          iconKey: 'whatsapp',
        };
      }

      const telNumber = hasPlus ? `+${rawDigits}` : rawDigits;
      return {
        url: sanitizeExternalUrl(`tel:${telNumber}`, true),
        iconKey: iconKey ?? 'phone',
      };
    }
  }

  // Email shorthand
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
    return {
      url: sanitizeExternalUrl(`mailto:${trimmed}`, true),
      iconKey,
    };
  }

  // Social username shorthands when a matching platform badge is selected (or @handle entered)
  if (iconKey === 'telegram' && /^@?[a-zA-Z0-9_]{3,40}$/.test(trimmed)) {
    return {
      url: sanitizeExternalUrl(`https://t.me/${trimmed.replace(/^@/, '')}`, false),
      iconKey,
    };
  }
  if (
    iconKey === 'instagram' &&
    (/^@[a-zA-Z0-9_.]{1,30}$/.test(trimmed) || /^[a-zA-Z0-9_]{1,30}$/.test(trimmed))
  ) {
    return {
      url: sanitizeExternalUrl(`https://instagram.com/${trimmed.replace(/^@/, '')}`, false),
      iconKey,
    };
  }
  if (
    iconKey === 'tiktok' &&
    (/^@[a-zA-Z0-9_.]{1,30}$/.test(trimmed) || /^[a-zA-Z0-9_]{1,30}$/.test(trimmed))
  ) {
    return {
      url: sanitizeExternalUrl(`https://tiktok.com/@${trimmed.replace(/^@/, '')}`, false),
      iconKey,
    };
  }
  if (iconKey === 'x' && /^@?[a-zA-Z0-9_]{1,20}$/.test(trimmed)) {
    return {
      url: sanitizeExternalUrl(`https://x.com/${trimmed.replace(/^@/, '')}`, false),
      iconKey,
    };
  }
  if (
    iconKey === 'snapchat' &&
    (/^@[a-zA-Z0-9_.-]{1,30}$/.test(trimmed) || /^[a-zA-Z0-9_-]{1,30}$/.test(trimmed))
  ) {
    return {
      url: sanitizeExternalUrl(`https://snapchat.com/add/${trimmed.replace(/^@/, '')}`, false),
      iconKey,
    };
  }

  return {
    url: sanitizeExternalUrl(trimmed, true),
    iconKey,
  };
}

function extractRefererHost(req: Request): string | null {
  const referer = req.get('referer');
  if (!referer) return null;
  try {
    return new URL(referer).hostname;
  } catch {
    return null;
  }
}

function isLinkVisibleNow(
  link: BioLinkRecord,
  nowIso: string,
  state: StoreState
): boolean {
  if (!link.isActive) return false;
  if (link.startsAt && link.startsAt > nowIso) return false;
  if (link.endsAt && link.endsAt < nowIso) return false;
  if (link.blockType === 'pdf_document') {
    if (!link.linkedPdfId) return false;
    const doc = state.pdfDocuments.find(
      (d) => d.id === link.linkedPdfId && d.status === 'active'
    );
    if (!doc) return false;
  }
  return true;
}

function buildVcardPayload(profile: BioProfileRecord, baseUrl: string): string {
  const lines: string[] = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${escapeVCardValue(profile.displayName || profile.handle)}`,
    `N:${escapeVCardValue(profile.displayName || profile.handle)};;;;`,
  ];

  const v = profile.vcardFields;
  if (v.company) {
    lines.push(`ORG:${escapeVCardValue(v.company)}`);
  }
  if (v.jobTitle || profile.headline) {
    lines.push(`TITLE:${escapeVCardValue(v.jobTitle || profile.headline)}`);
  }
  if (v.phone) {
    lines.push(`TEL;TYPE=CELL:${escapeVCardValue(v.phone)}`);
  }
  if (v.email) {
    lines.push(`EMAIL;TYPE=INTERNET:${escapeVCardValue(v.email)}`);
  }
  if (v.location) {
    lines.push(`ADR;TYPE=WORK:;;${escapeVCardValue(v.location)};;;;`);
  }

  const primaryWebsite = v.website || `${baseUrl}/@${profile.handle}`;
  lines.push(`URL:${escapeVCardValue(primaryWebsite)}`);
  if (v.website) {
    lines.push(`URL;TYPE=Profile:${escapeVCardValue(`${baseUrl}/@${profile.handle}`)}`);
  }
  if (profile.bioText) {
    lines.push(`NOTE:${escapeVCardValue(profile.bioText)}`);
  }
  lines.push('END:VCARD');
  return `${lines.join('\r\n')}\r\n`;
}

export function registerBioRoutes(app: BioAppRouter, helpers: BioRouteHelpers) {
  const { requireUser, getClientIp, buildPublicBaseUrl, checkAndIncrementRateLimit } = helpers;

  // --------------------------------------------------------------------------
  // Authenticated Bio Profile, Handle Check, Blocks & QR
  // --------------------------------------------------------------------------
  app.get('/api/bio/check-handle', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const rawHandle = typeof req.query.handle === 'string' ? req.query.handle : '';
    const normalized = normalizeBioHandle(rawHandle);

    if (!normalized) {
      return res.json({
        available: false,
        normalized: null,
        reason: 'INVALID_FORMAT',
      });
    }

    const taken = await db.read((state) =>
      state.bioProfiles.some((p) => p.handle === normalized && p.userId !== userId)
    );

    res.json({
      available: !taken,
      normalized,
      reason: taken ? 'HANDLE_TAKEN' : undefined,
    });
  });

  app.get('/api/bio/profile', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const baseUrl = buildPublicBaseUrl(req);

    const data = await db.withTransaction((state) => {
      const profile = ensureUserBioProfile(state, userId);
      const links = serializeBioLinksForEditor(state, profile.id, baseUrl);
      const activePdfs = state.pdfDocuments
        .filter((d) => d.userId === userId && d.status === 'active')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((d) => ({
          id: d.id,
          title: d.title,
          documentToken: d.documentToken,
          publicUrl: `${baseUrl}/d/${d.documentToken}`,
        }));

      const unreadInquiries = state.bioInquiries.filter(
        (inq) => inq.bioProfileId === profile.id && inq.status === 'new'
      ).length;

      return {
        profile,
        links,
        activePdfs,
        unreadInquiries,
        publicUrl: `${baseUrl}/@${profile.handle}`,
        qrTargetUrl: `${baseUrl}/@${profile.handle}?src=qr`,
        hostingerStorage: getHostingerStorageStatus(),
      };
    });

    res.json(data);
  });

  app.put('/api/bio/profile', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const baseUrl = buildPublicBaseUrl(req);
    const body = req.body ?? {};

    try {
      const updated = await db.withTransaction((state) => {
        const profile = ensureUserBioProfile(state, userId);
        const nowIso = new Date().toISOString();

        if (typeof body.handle === 'string') {
          const normalized = normalizeBioHandle(body.handle);
          if (!normalized) {
            throw new Error('INVALID_HANDLE');
          }
          const collision = state.bioProfiles.some(
            (p) => p.handle === normalized && p.userId !== userId
          );
          if (collision) {
            throw new Error('HANDLE_TAKEN');
          }
          profile.handle = normalized;
        }

        if (typeof body.displayName === 'string') {
          const cleanName = body.displayName.trim();
          if (cleanName.length < 1) throw new Error('INVALID_DISPLAY_NAME');
          profile.displayName = cleanName.slice(0, 80);
        }

        if (typeof body.headline === 'string') {
          profile.headline = body.headline.trim().slice(0, 120);
        }

        if (typeof body.bioText === 'string') {
          profile.bioText = body.bioText.trim().slice(0, 400);
        }

        if (body.avatarUrl === null || body.avatarUrl === '') {
          profile.avatarUrl = null;
        } else if (typeof body.avatarUrl === 'string') {
          const trimmedAvatar = body.avatarUrl.trim();
          if (INTERNAL_AVATAR_URL_RE.test(trimmedAvatar)) {
            profile.avatarUrl = trimmedAvatar;
          } else {
            const safeAvatar = sanitizeExternalUrl(trimmedAvatar, false);
            if (!safeAvatar) throw new Error('INVALID_AVATAR_URL');
            profile.avatarUrl = safeAvatar;
          }
        }

        if (typeof body.avatarShape === 'string') {
          if (!VALID_AVATAR_SHAPES.has(body.avatarShape as BioAvatarShape)) {
            throw new Error('INVALID_AVATAR_STYLE');
          }
          profile.avatarShape = body.avatarShape as BioAvatarShape;
        }

        if (body.avatarSize !== undefined && body.avatarSize !== null) {
          const cleanSize = normalizeAvatarSize(body.avatarSize);
          if (cleanSize === null) {
            throw new Error('INVALID_AVATAR_STYLE');
          }
          profile.avatarSize = cleanSize;
        }

        if (typeof body.themePreset === 'string' && VALID_THEMES.has(body.themePreset as BioThemePreset)) {
          profile.themePreset = body.themePreset as BioThemePreset;
        }

        if (typeof body.buttonStyle === 'string' && VALID_BUTTON_STYLES.has(body.buttonStyle as BioButtonStyle)) {
          profile.buttonStyle = body.buttonStyle as BioButtonStyle;
        }

        if (typeof body.buttonDesign === 'string' && VALID_BUTTON_DESIGNS.has(body.buttonDesign as BioButtonDesign)) {
          profile.buttonDesign = body.buttonDesign as BioButtonDesign;
        }

        if (typeof body.cardShadow === 'string' && VALID_CARD_SHADOWS.has(body.cardShadow as BioCardShadow)) {
          profile.cardShadow = body.cardShadow as BioCardShadow;
        }

        if (typeof body.backgroundEffect === 'string' && VALID_BACKGROUND_EFFECTS.has(body.backgroundEffect as BioBackgroundEffect)) {
          profile.backgroundEffect = body.backgroundEffect as BioBackgroundEffect;
        }

        if (body.customAccentHex === null || body.customAccentHex === '') {
          profile.customAccentHex = null;
        } else if (isValidHexColor(body.customAccentHex)) {
          profile.customAccentHex = body.customAccentHex.trim().toUpperCase();
        }

        if (isValidHexColor(body.qrForegroundHex)) {
          profile.qrForegroundHex = body.qrForegroundHex.trim().toUpperCase();
        }
        if (isValidHexColor(body.qrBackgroundHex)) {
          profile.qrBackgroundHex = body.qrBackgroundHex.trim().toUpperCase();
        }
        if (['L', 'M', 'Q', 'H'].includes(body.qrErrorCorrection)) {
          profile.qrErrorCorrection = body.qrErrorCorrection;
        }

        if (Array.isArray(body.socialLinks)) {
          const cleanSocials: BioSocialItem[] = [];
          for (const rawItem of body.socialLinks.slice(0, 12)) {
            if (!rawItem || typeof rawItem !== 'object') continue;
            const platform = rawItem.platform as BioSocialPlatform;
            const rawUrl = typeof rawItem.url === 'string' ? rawItem.url : '';
            if (!VALID_SOCIAL_PLATFORMS.has(platform)) continue;
            const safeUrl = normalizeSocialPlatformUrl(platform, rawUrl);
            if (!safeUrl) {
              throw new Error(`INVALID_SOCIAL_URL:${platform}`);
            }
            cleanSocials.push({
              platform,
              url: safeUrl,
              label:
                typeof rawItem.label === 'string' && rawItem.label.trim()
                  ? rawItem.label.trim().slice(0, 40)
                  : undefined,
            });
          }
          profile.socialLinks = cleanSocials;
        }

        if (body.vcardFields && typeof body.vcardFields === 'object') {
          const vf = body.vcardFields as Partial<BioVcardFields>;
          let safeWebsite = '';
          if (typeof vf.website === 'string' && vf.website.trim()) {
            const parsed = sanitizeExternalUrl(vf.website, false);
            if (!parsed) throw new Error('INVALID_VCARD_WEBSITE');
            safeWebsite = parsed;
          }
          profile.vcardFields = {
            email: typeof vf.email === 'string' ? vf.email.trim().slice(0, 120) : profile.vcardFields.email,
            phone: typeof vf.phone === 'string' ? vf.phone.trim().slice(0, 40) : profile.vcardFields.phone,
            company: typeof vf.company === 'string' ? vf.company.trim().slice(0, 100) : profile.vcardFields.company,
            jobTitle: typeof vf.jobTitle === 'string' ? vf.jobTitle.trim().slice(0, 100) : profile.vcardFields.jobTitle,
            location: typeof vf.location === 'string' ? vf.location.trim().slice(0, 120) : profile.vcardFields.location,
            website: typeof vf.website === 'string' ? safeWebsite : profile.vcardFields.website,
          };
        }

        if (typeof body.isPublished === 'boolean') {
          profile.isPublished = body.isPublished;
        }

        profile.updatedAt = nowIso;

        return {
          profile,
          links: serializeBioLinksForEditor(state, profile.id, baseUrl),
          publicUrl: `${baseUrl}/@${profile.handle}`,
          qrTargetUrl: `${baseUrl}/@${profile.handle}?src=qr`,
        };
      });

      res.json(updated);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'INVALID_HANDLE') {
          return res.status(400).json({
            error: 'INVALID_HANDLE',
            message: 'Handle must be 3-32 letters, numbers, hyphens, or underscores and not reserved.',
          });
        }
        if (err.message === 'HANDLE_TAKEN') {
          return res.status(409).json({ error: 'HANDLE_TAKEN', message: 'Handle is already taken.' });
        }
        if (err.message === 'INVALID_DISPLAY_NAME') {
          return res.status(400).json({ error: 'INVALID_DISPLAY_NAME', message: 'Display name is required.' });
        }
        if (
          err.message === 'INVALID_AVATAR_URL' ||
          err.message === 'INVALID_AVATAR_STYLE' ||
          err.message === 'INVALID_VCARD_WEBSITE' ||
          err.message.startsWith('INVALID_SOCIAL_URL:')
        ) {
          return res.status(400).json({
            error: err.message === 'INVALID_AVATAR_STYLE' ? 'INVALID_AVATAR_STYLE' : 'INVALID_URL',
            message:
              err.message === 'INVALID_AVATAR_STYLE'
                ? 'Choose circle, square, or banner shape and a size between 64 and 180.'
                : 'Please provide valid http/https/mailto/tel URLs.',
          });
        }
      }
      throw err;
    }
  });

  app.post('/api/bio/links', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const baseUrl = buildPublicBaseUrl(req);
    const body = req.body ?? {};
    const blockType = (typeof body.blockType === 'string' ? body.blockType : 'link') as BioBlockType;

    if (!VALID_BLOCK_TYPES.has(blockType)) {
      return res.status(400).json({ error: 'INVALID_BLOCK_TYPE', message: 'Unsupported block type.' });
    }

    const startsParsed = parseIsoOrNull(body.startsAt);
    const endsParsed = parseIsoOrNull(body.endsAt);
    if (!startsParsed.ok || !endsParsed.ok) {
      return res.status(400).json({ error: 'INVALID_SCHEDULE', message: 'Invalid schedule dates.' });
    }
    if (startsParsed.value && endsParsed.value && endsParsed.value <= startsParsed.value) {
      return res.status(400).json({
        error: 'INVALID_SCHEDULE_RANGE',
        message: 'End date must be after start date.',
      });
    }

    try {
      const result = await db.withTransaction((state) => {
        const profile = ensureUserBioProfile(state, userId);
        const nowIso = new Date().toISOString();

        let title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
        const subtitle = typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 160) : '';
        let iconKey = normalizeIconKey(body.iconKey);
        let url = '';
        let linkedPdfId: number | null = null;

        if (blockType === 'header') {
          if (!title) throw new Error('TITLE_REQUIRED');
        } else if (blockType === 'inquiry_form') {
          if (!title) title = 'Send an Inquiry';
          linkedPdfId = null;
          const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
          if (rawUrl) {
            const normalized = normalizeLinkTargetUrl(rawUrl, iconKey || 'whatsapp', title);
            url = normalized.url || '';
          }
        } else if (blockType === 'qr_code') {
          if (!title) title = 'QR Code';
          linkedPdfId = null;
          const rawPayload = typeof body.url === 'string' ? body.url.trim().slice(0, 1000) : '';
          if (!rawPayload) throw new Error('INVALID_URL');
          if (/^(javascript|vbscript|data):/i.test(rawPayload)) {
            throw new Error('INVALID_URL');
          }
          url = rawPayload;
        } else if (blockType === 'pdf_document') {
          const pdfId = Number(body.linkedPdfId);
          const doc = state.pdfDocuments.find(
            (d) => d.id === pdfId && d.userId === userId && d.status === 'active'
          );
          if (!doc) throw new Error('PDF_NOT_FOUND');
          linkedPdfId = doc.id;
          url = `/d/${doc.documentToken}`;
          if (!title) title = doc.title.slice(0, 120);
        } else if (blockType === 'video_embed' || blockType === 'audio_embed') {
          if (!title) throw new Error('TITLE_REQUIRED');
          const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
          const embed = parseMediaEmbedUrl(rawUrl);
          if (!embed) throw new Error('INVALID_MEDIA_URL');
          if (blockType === 'video_embed' && embed.provider === 'spotify') {
            throw new Error('INVALID_VIDEO_PROVIDER');
          }
          if (blockType === 'audio_embed' && embed.provider !== 'spotify') {
            throw new Error('INVALID_AUDIO_PROVIDER');
          }
          url = INTERNAL_VIDEO_URL_RE.test(rawUrl)
            ? rawUrl
            : sanitizeExternalUrl(rawUrl, false) || embed.embedUrl;
        } else {
          if (!title) throw new Error('TITLE_REQUIRED');
          const rawUrl = typeof body.url === 'string' ? body.url : '';
          const normalized = normalizeLinkTargetUrl(rawUrl, iconKey, title);
          if (!normalized.url) throw new Error('INVALID_URL');
          url = normalized.url;
          iconKey = normalized.iconKey;
        }

        const existingLinks = state.bioLinks.filter((l) => l.bioProfileId === profile.id);
        const maxOrder = existingLinks.reduce((max, item) => Math.max(max, item.sortOrder), -1);

        const newLink: BioLinkRecord = {
          id: db.nextId('bioLinks'),
          bioProfileId: profile.id,
          blockType,
          iconKey,
          title,
          subtitle,
          url,
          linkedPdfId,
          isHighlighted: Boolean(body.isHighlighted),
          isActive: typeof body.isActive === 'boolean' ? body.isActive : true,
          startsAt: startsParsed.value,
          endsAt: endsParsed.value,
          sortOrder: maxOrder + 1,
          clickCount: 0,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.bioLinks.push(newLink);

        return {
          links: serializeBioLinksForEditor(state, profile.id, baseUrl),
          createdId: newLink.id,
        };
      });

      res.status(201).json(result);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'TITLE_REQUIRED') {
          return res.status(400).json({ error: 'TITLE_REQUIRED', message: 'Block title is required.' });
        }
        if (err.message === 'PDF_NOT_FOUND') {
          return res.status(404).json({ error: 'PDF_NOT_FOUND', message: 'Selected active PDF not found.' });
        }
        if (
          err.message === 'INVALID_MEDIA_URL' ||
          err.message === 'INVALID_VIDEO_PROVIDER' ||
          err.message === 'INVALID_AUDIO_PROVIDER'
        ) {
          return res.status(400).json({
            error: 'INVALID_MEDIA_URL',
            message: 'Use a valid YouTube/Vimeo link for video or Spotify link for audio.',
          });
        }
        if (err.message === 'INVALID_URL') {
          return res.status(400).json({ error: 'INVALID_URL', message: 'Enter a valid URL.' });
        }
      }
      throw err;
    }
  });

  app.patch('/api/bio/links/:id', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const linkId = Number(req.params.id);
    const baseUrl = buildPublicBaseUrl(req);
    const body = req.body ?? {};

    const startsParsed =
      body.startsAt !== undefined ? parseIsoOrNull(body.startsAt) : { ok: true, value: undefined };
    const endsParsed =
      body.endsAt !== undefined ? parseIsoOrNull(body.endsAt) : { ok: true, value: undefined };
    if (!startsParsed.ok || !endsParsed.ok) {
      return res.status(400).json({ error: 'INVALID_SCHEDULE', message: 'Invalid schedule dates.' });
    }

    try {
      const result = await db.withTransaction((state) => {
        const profile = state.bioProfiles.find((p) => p.userId === userId);
        if (!profile) throw new Error('NOT_FOUND');
        const link = state.bioLinks.find(
          (l) => l.id === linkId && l.bioProfileId === profile.id
        );
        if (!link) throw new Error('NOT_FOUND');

        const nextBlockType =
          typeof body.blockType === 'string' && VALID_BLOCK_TYPES.has(body.blockType as BioBlockType)
            ? (body.blockType as BioBlockType)
            : link.blockType;

        const nextTitle =
          typeof body.title === 'string' ? body.title.trim().slice(0, 120) : link.title;
        if (!nextTitle && nextBlockType !== 'pdf_document') {
          throw new Error('TITLE_REQUIRED');
        }

        const nextSubtitle =
          typeof body.subtitle === 'string' ? body.subtitle.trim().slice(0, 160) : link.subtitle;

        let nextUrl = link.url;
        let nextLinkedPdfId = link.linkedPdfId;
        let nextIconKey =
          body.iconKey !== undefined ? normalizeIconKey(body.iconKey) : link.iconKey ?? null;

        if (nextBlockType === 'header') {
          nextUrl = '';
          nextLinkedPdfId = null;
        } else if (nextBlockType === 'inquiry_form') {
          nextLinkedPdfId = null;
          const rawUrl = typeof body.url === 'string' ? body.url.trim() : link.url;
          if (rawUrl) {
            const normalized = normalizeLinkTargetUrl(rawUrl, nextIconKey || 'whatsapp', nextTitle || link.title);
            nextUrl = normalized.url || '';
          } else {
            nextUrl = '';
          }
        } else if (nextBlockType === 'qr_code') {
          nextLinkedPdfId = null;
          const rawPayload = (typeof body.url === 'string' ? body.url : link.url).trim().slice(0, 1000);
          if (!rawPayload || /^(javascript|vbscript|data):/i.test(rawPayload)) {
            throw new Error('INVALID_URL');
          }
          nextUrl = rawPayload;
        } else if (nextBlockType === 'pdf_document') {
          const pdfId = body.linkedPdfId !== undefined ? Number(body.linkedPdfId) : link.linkedPdfId;
          const doc = state.pdfDocuments.find(
            (d) => d.id === pdfId && d.userId === userId && d.status === 'active'
          );
          if (!doc) throw new Error('PDF_NOT_FOUND');
          nextLinkedPdfId = doc.id;
          nextUrl = `/d/${doc.documentToken}`;
        } else if (nextBlockType === 'video_embed' || nextBlockType === 'audio_embed') {
          const rawUrl = (typeof body.url === 'string' ? body.url : link.url).trim();
          const embed = parseMediaEmbedUrl(rawUrl);
          if (!embed) throw new Error('INVALID_MEDIA_URL');
          if (nextBlockType === 'video_embed' && embed.provider === 'spotify') {
            throw new Error('INVALID_MEDIA_URL');
          }
          if (nextBlockType === 'audio_embed' && embed.provider !== 'spotify') {
            throw new Error('INVALID_MEDIA_URL');
          }
          nextUrl = INTERNAL_VIDEO_URL_RE.test(rawUrl)
            ? rawUrl
            : sanitizeExternalUrl(rawUrl, false) || embed.embedUrl;
          nextLinkedPdfId = null;
        } else {
          const rawUrl = typeof body.url === 'string' ? body.url : link.url;
          const normalized = normalizeLinkTargetUrl(rawUrl, nextIconKey, nextTitle || link.title);
          if (!normalized.url) throw new Error('INVALID_URL');
          nextUrl = normalized.url;
          nextIconKey = normalized.iconKey;
          nextLinkedPdfId = null;
        }

        const nextStartsAt =
          startsParsed.value !== undefined ? startsParsed.value : link.startsAt;
        const nextEndsAt =
          endsParsed.value !== undefined ? endsParsed.value : link.endsAt;
        if (nextStartsAt && nextEndsAt && nextEndsAt <= nextStartsAt) {
          throw new Error('INVALID_SCHEDULE_RANGE');
        }

        link.blockType = nextBlockType;
        link.iconKey = nextIconKey;
        link.title = nextTitle || link.title;
        link.subtitle = nextSubtitle;
        link.url = nextUrl;
        link.linkedPdfId = nextLinkedPdfId;
        link.startsAt = nextStartsAt;
        link.endsAt = nextEndsAt;
        if (typeof body.isHighlighted === 'boolean') link.isHighlighted = body.isHighlighted;
        if (typeof body.isActive === 'boolean') link.isActive = body.isActive;
        link.updatedAt = new Date().toISOString();

        return {
          links: serializeBioLinksForEditor(state, profile.id, baseUrl),
        };
      });

      res.json(result);
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'NOT_FOUND') return res.status(404).json({ error: 'NOT_FOUND' });
        if (err.message === 'TITLE_REQUIRED') {
          return res.status(400).json({ error: 'TITLE_REQUIRED', message: 'Title is required.' });
        }
        if (err.message === 'PDF_NOT_FOUND') {
          return res.status(404).json({ error: 'PDF_NOT_FOUND', message: 'Active PDF not found.' });
        }
        if (err.message === 'INVALID_MEDIA_URL') {
          return res.status(400).json({
            error: 'INVALID_MEDIA_URL',
            message: 'Use a valid YouTube/Vimeo or Spotify URL.',
          });
        }
        if (err.message === 'INVALID_URL') {
          return res.status(400).json({ error: 'INVALID_URL', message: 'Enter a valid URL.' });
        }
        if (err.message === 'INVALID_SCHEDULE_RANGE') {
          return res.status(400).json({
            error: 'INVALID_SCHEDULE_RANGE',
            message: 'End date must be after start date.',
          });
        }
      }
      throw err;
    }
  });

  app.delete('/api/bio/links/:id', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const linkId = Number(req.params.id);
    const baseUrl = buildPublicBaseUrl(req);

    let removedVideoKey: string | null = null;
    let removedRemoteVideoUrl: string | null = null;
    const result = await db.withTransaction((state) => {
      const profile = state.bioProfiles.find((p) => p.userId === userId);
      if (!profile) return null;
      const idx = state.bioLinks.findIndex(
        (l) => l.id === linkId && l.bioProfileId === profile.id
      );
      if (idx === -1) return null;
      const removed = state.bioLinks[idx];
      state.bioLinks.splice(idx, 1);

      const candidateKey = extractLocalVideoStorageKey(removed.url);
      if (candidateKey) {
        const stillReferenced = state.bioLinks.some(
          (other) => extractLocalVideoStorageKey(other.url) === candidateKey
        );
        if (!stillReferenced) {
          removedVideoKey = candidateKey;
        }
      } else if (/^https?:\/\//i.test(removed.url)) {
        const cleanRemoved = removed.url.split('?')[0];
        const stillReferenced = state.bioLinks.some(
          (other) => other.url.split('?')[0] === cleanRemoved
        );
        if (!stillReferenced) {
          removedRemoteVideoUrl = removed.url;
        }
      }

      return {
        links: serializeBioLinksForEditor(state, profile.id, baseUrl),
      };
    });

    if (!result) return res.status(404).json({ error: 'NOT_FOUND' });
    if (removedVideoKey) {
      await localStorageAdapter.delete(removedVideoKey).catch(() => {});
    }
    if (removedRemoteVideoUrl) {
      await deleteHostingerAssetByUrl(removedRemoteVideoUrl).catch(() => {});
    }
    res.json(result);
  });

  app.post('/api/bio/links/reorder', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const baseUrl = buildPublicBaseUrl(req);
    const orderedIds = Array.isArray(req.body?.orderedIds)
      ? req.body.orderedIds.map((x: unknown) => Number(x)).filter((n: number) => Number.isInteger(n))
      : [];

    const result = await db.withTransaction((state) => {
      const profile = ensureUserBioProfile(state, userId);
      const profileLinks = state.bioLinks.filter((l) => l.bioProfileId === profile.id);
      const orderMap = new Map<number, number>();
      orderedIds.forEach((id: number, idx: number) => {
        if (!orderMap.has(id)) orderMap.set(id, idx);
      });

      const nowIso = new Date().toISOString();
      let tailIdx = orderedIds.length;
      for (const link of profileLinks.sort((a, b) => a.sortOrder - b.sortOrder)) {
        const assigned = orderMap.get(link.id);
        link.sortOrder = assigned !== undefined ? assigned : tailIdx++;
        link.updatedAt = nowIso;
      }

      return {
        links: serializeBioLinksForEditor(state, profile.id, baseUrl),
      };
    });

    res.json(result);
  });

  app.post(
    '/api/bio/avatar',
    requireUser,
    avatarUpload.single('avatar'),
    async (req: AuthenticatedRequest, res: Response) => {
      const userId = req.authUserId!;
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'NO_FILE', message: 'Please choose an image file.' });
      }
      const check = validateImageBuffer(file.buffer);
      if (!check.valid || !check.ext) {
        return res.status(400).json({
          error: 'INVALID_IMAGE',
          message: check.reason || 'Unsupported image format.',
        });
      }

      const storageKey = generateAvatarStorageKey(check.ext);
      const filename = storageKey.replace(/^avatars\//, '');
      const mimeType =
        check.ext === 'png'
          ? 'image/png'
          : check.ext === 'jpg'
            ? 'image/jpeg'
            : check.ext === 'webp'
              ? 'image/webp'
              : 'image/gif';

      let publicAvatarUrl = '';
      let storageTarget: 'hostinger' | 'local' = 'local';

      if (isHostingerConfigured()) {
        try {
          const uploaded = await uploadBufferToHostinger('avatars', filename, file.buffer, mimeType);
          publicAvatarUrl = uploaded.publicUrl;
          storageTarget = 'hostinger';
        } catch (err) {
          console.error('Hostinger avatar upload failed:', err);
          return res.status(502).json({
            error: 'HOSTINGER_UPLOAD_FAILED',
            message:
              err instanceof Error
                ? `Hostinger upload failed: ${err.message}`
                : 'Failed to upload photo to Hostinger.',
          });
        }
      } else {
        await localStorageAdapter.putBuffer(storageKey, file.buffer);
        publicAvatarUrl = `/api/public/bio/avatar/${filename}?v=${Date.now()}`;
      }

      let oldKey: string | null = null;
      let oldUrl: string | null = null;
      const profile = await db.withTransaction((state) => {
        const p = ensureUserBioProfile(state, userId);
        oldUrl = p.avatarUrl;
        oldKey = extractLocalAvatarStorageKey(p.avatarUrl);
        p.avatarUrl = publicAvatarUrl;
        p.updatedAt = new Date().toISOString();
        return p;
      });

      if (oldKey && oldKey !== storageKey) {
        await localStorageAdapter.delete(oldKey).catch(() => {});
      }
      if (oldUrl && oldUrl !== publicAvatarUrl) {
        await deleteHostingerAssetByUrl(oldUrl).catch(() => {});
      }

      res.json({ avatarUrl: publicAvatarUrl, profile, storageTarget });
    }
  );

  app.delete('/api/bio/avatar', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    let oldKey: string | null = null;
    let oldUrl: string | null = null;
    const profile = await db.withTransaction((state) => {
      const p = ensureUserBioProfile(state, userId);
      oldUrl = p.avatarUrl;
      oldKey = extractLocalAvatarStorageKey(p.avatarUrl);
      p.avatarUrl = null;
      p.updatedAt = new Date().toISOString();
      return p;
    });
    if (oldKey) {
      await localStorageAdapter.delete(oldKey).catch(() => {});
    }
    if (oldUrl) {
      await deleteHostingerAssetByUrl(oldUrl).catch(() => {});
    }
    res.json({ ok: true, profile });
  });

  app.get('/api/public/bio/avatar/:filename', async (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim().toLowerCase();
    const match = rawName.match(/^([a-f0-9-]{36}\.(png|jpg|webp|gif))$/);
    if (!match) {
      return res.status(404).send('Not found');
    }
    const storageKey = `avatars/${match[1]}`;
    const exists = await localStorageAdapter.exists(storageKey);
    if (!exists) {
      return res.status(404).send('Not found');
    }
    const ext = match[2];
    const mime =
      ext === 'png'
        ? 'image/png'
        : ext === 'jpg'
          ? 'image/jpeg'
          : ext === 'webp'
            ? 'image/webp'
            : 'image/gif';

    res.setHeader('Content-Type', mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    const stream = localStorageAdapter.getStream(storageKey);
    stream.pipe(res);
  });

  app.post(
    '/api/bio/video',
    requireUser,
    videoUpload.single('video'),
    async (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'NO_FILE', message: 'Please select a video file.' });
      }
      const check = validateVideoBuffer(file.buffer);
      if (!check.valid || !check.ext) {
        return res.status(400).json({
          error: 'INVALID_VIDEO',
          message: check.reason || 'Only MP4, WebM, or MOV videos up to 25 MB are supported.',
        });
      }

      const storageKey = generateVideoStorageKey(check.ext);
      const filename = storageKey.replace(/^videos\//, '');
      let videoUrl = '';
      let storageTarget: 'hostinger' | 'local' = 'local';

      if (isHostingerConfigured()) {
        try {
          const uploaded = await uploadBufferToHostinger(
            'videos',
            filename,
            file.buffer,
            check.mimeType || 'video/mp4'
          );
          videoUrl = uploaded.publicUrl;
          storageTarget = 'hostinger';
        } catch (err) {
          console.error('Hostinger video upload failed:', err);
          return res.status(502).json({
            error: 'HOSTINGER_UPLOAD_FAILED',
            message:
              err instanceof Error
                ? `Hostinger upload failed: ${err.message}`
                : 'Failed to upload video to Hostinger.',
          });
        }
      } else {
        await localStorageAdapter.putBuffer(storageKey, file.buffer);
        videoUrl = `/api/public/bio/video/${filename}?v=${Date.now()}`;
      }

      res.status(201).json({
        videoUrl,
        mimeType: check.mimeType,
        sizeBytes: file.buffer.length,
        storageTarget,
      });
    }
  );

  app.get('/api/public/bio/video/:filename', async (req: Request, res: Response) => {
    const rawName = String(req.params.filename || '').trim().toLowerCase();
    const match = rawName.match(/^([a-f0-9-]{36}\.(mp4|webm|mov))$/);
    if (!match) {
      return res.status(404).send('Not found');
    }
    const storageKey = `videos/${match[1]}`;
    const exists = await localStorageAdapter.exists(storageKey);
    if (!exists) {
      return res.status(404).send('Not found');
    }

    const totalSize = await localStorageAdapter.getSize(storageKey);
    const ext = match[2];
    const mime =
      ext === 'webm'
        ? 'video/webm'
        : ext === 'mov'
          ? 'video/quicktime'
          : 'video/mp4';

    res.setHeader('Content-Type', mime);
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');

    const rangeHeader = req.headers.range;
    if (rangeHeader && /^bytes=\d*-\d*$/i.test(rangeHeader.trim())) {
      const [rawStart, rawEnd] = rangeHeader.replace(/^bytes=/i, '').split('-');
      let start = rawStart ? Number(rawStart) : 0;
      let end = rawEnd ? Number(rawEnd) : totalSize - 1;
      if (!rawStart && rawEnd) {
        const suffixLen = Number(rawEnd);
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= totalSize) {
        res.status(416).setHeader('Content-Range', `bytes */${totalSize}`);
        return res.end();
      }
      end = Math.min(end, totalSize - 1);
      const chunkSize = end - start + 1;
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
      res.setHeader('Content-Length', String(chunkSize));
      const stream = localStorageAdapter.getStream(storageKey, { start, end });
      return stream.pipe(res);
    }

    res.setHeader('Content-Length', String(totalSize));
    const stream = localStorageAdapter.getStream(storageKey);
    return stream.pipe(res);
  });

  app.get('/api/bio/qr', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const format = req.query.format === 'png' ? 'png' : 'svg';
    const baseUrl = buildPublicBaseUrl(req);

    const profile = await db.withTransaction((state) => ensureUserBioProfile(state, userId));
    const targetUrl = `${baseUrl}/@${profile.handle}?src=qr`;

    if (format === 'svg') {
      const svg = await QRCode.toString(targetUrl, {
        type: 'svg',
        errorCorrectionLevel: profile.qrErrorCorrection,
        margin: 2,
        width: 512,
        color: {
          dark: profile.qrForegroundHex,
          light: profile.qrBackgroundHex,
        },
      });
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="bio-${profile.handle}.svg"`);
      }
      return res.send(svg);
    }

    const pngBuffer = await QRCode.toBuffer(targetUrl, {
      type: 'png',
      errorCorrectionLevel: profile.qrErrorCorrection,
      margin: 2,
      width: 1024,
      color: {
        dark: profile.qrForegroundHex,
        light: profile.qrBackgroundHex,
      },
    });
    res.setHeader('Content-Type', 'image/png');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="bio-${profile.handle}.png"`);
    }
    return res.send(pngBuffer);
  });

  app.get('/api/bio/analytics', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const range = parseAnalyticsRange(req.query.range);
    const cutoffIso = getRangeCutoffIso(range);

    const analytics = await db.withTransaction((state) => {
      const profile = ensureUserBioProfile(state, userId);
      const links = state.bioLinks.filter((l) => l.bioProfileId === profile.id);
      const linkTitleMap = new Map<number, string>();
      for (const l of links) linkTitleMap.set(l.id, l.title);

      const allEvents = state.bioEvents
        .filter((e) => e.bioProfileId === profile.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const allInquiries = state.bioInquiries.filter((inq) => inq.bioProfileId === profile.id);
      const unreadInquiries = allInquiries.filter((inq) => inq.status === 'new').length;

      const events = cutoffIso
        ? allEvents.filter((e) => e.createdAt >= cutoffIso)
        : allEvents;
      const inquiries = cutoffIso
        ? allInquiries.filter((inq) => inq.createdAt >= cutoffIso)
        : allInquiries;

      let directViews = 0;
      let qrScans = 0;
      let linkClicks = 0;
      let vcardDownloads = 0;
      const devices: Record<string, number> = {};
      const osCounts: Record<string, number> = {};
      const browserCounts: Record<string, number> = {};
      const refererCounts: Record<string, number> = {};
      const visitors = new Set<string>();

      for (const ev of events) {
        visitors.add(ev.visitorIpHash);
        if (ev.eventType === 'view') directViews += 1;
        else if (ev.eventType === 'qr_scan') qrScans += 1;
        else if (ev.eventType === 'link_click') linkClicks += 1;
        else if (ev.eventType === 'vcard_download') vcardDownloads += 1;

        devices[ev.deviceType] = (devices[ev.deviceType] || 0) + 1;
        osCounts[ev.osFamily] = (osCounts[ev.osFamily] || 0) + 1;
        browserCounts[ev.browserFamily] = (browserCounts[ev.browserFamily] || 0) + 1;
        if (ev.refererHost) {
          refererCounts[ev.refererHost] = (refererCounts[ev.refererHost] || 0) + 1;
        }
      }

      const earliestEvent = events.length > 0 ? events[events.length - 1].createdAt : null;
      const dayKeys = buildUtcDayKeys(range, earliestEvent);
      const dayBuckets = new Map<
        string,
        { date: string; views: number; qrScans: number; clicks: number; inquiries: number }
      >();
      for (const key of dayKeys) {
        dayBuckets.set(key, { date: key, views: 0, qrScans: 0, clicks: 0, inquiries: 0 });
      }
      for (const ev of events) {
        const b = dayBuckets.get(toUtcDayKey(ev.createdAt));
        if (!b) continue;
        if (ev.eventType === 'view') b.views += 1;
        else if (ev.eventType === 'qr_scan') b.qrScans += 1;
        else if (ev.eventType === 'link_click') b.clicks += 1;
      }
      for (const inq of inquiries) {
        const b = dayBuckets.get(toUtcDayKey(inq.createdAt));
        if (b) b.inquiries += 1;
      }

      const totalViews = directViews + qrScans;
      const ctrPercent = totalViews > 0 ? Number(((linkClicks / totalViews) * 100).toFixed(1)) : 0;

      const linkBreakdown = links
        .filter((l) => l.blockType !== 'header')
        .sort((a, b) => b.clickCount - a.clickCount || a.sortOrder - b.sortOrder)
        .map((l) => ({
          id: l.id,
          title: l.title,
          blockType: l.blockType,
          clicks: l.clickCount,
          isActive: l.isActive,
        }));

      return {
        range,
        totalViews,
        directViews,
        qrScans,
        linkClicks,
        vcardDownloads,
        totalInquiries: inquiries.length,
        unreadInquiries,
        uniqueVisitors: visitors.size,
        ctrPercent,
        devices,
        osCounts,
        browserCounts,
        refererCounts,
        timeSeries: Array.from(dayBuckets.values()),
        peakHours: buildPeakHours(events.map((e) => e.createdAt)),
        linkBreakdown,
        recentEvents: events.slice(0, 40).map((e) => ({
          id: e.id,
          eventType: e.eventType,
          linkTitle: e.bioLinkId ? linkTitleMap.get(e.bioLinkId) ?? null : null,
          deviceType: e.deviceType,
          osFamily: e.osFamily,
          browserFamily: e.browserFamily,
          refererHost: e.refererHost,
          createdAt: e.createdAt,
        })),
      };
    });

    res.json(analytics);
  });

  // --------------------------------------------------------------------------
  // Authenticated Bio Inquiries Inbox
  // --------------------------------------------------------------------------
  app.get('/api/bio/inquiries', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const statusFilter =
      req.query.status === 'new' || req.query.status === 'handled'
        ? (req.query.status as BioInquiryStatus)
        : 'all';

    const data = await db.withTransaction((state) => {
      const profile = ensureUserBioProfile(state, userId);
      const linkTitleMap = new Map<number, string>();
      for (const l of state.bioLinks) {
        if (l.bioProfileId === profile.id) linkTitleMap.set(l.id, l.title);
      }
      const allProfileInquiries = state.bioInquiries
        .filter((inq) => inq.bioProfileId === profile.id)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const filtered =
        statusFilter === 'all'
          ? allProfileInquiries
          : allProfileInquiries.filter((inq) => inq.status === statusFilter);

      return {
        total: allProfileInquiries.length,
        unreadCount: allProfileInquiries.filter((inq) => inq.status === 'new').length,
        items: filtered.map((inq) => ({
          id: inq.id,
          bioLinkId: inq.bioLinkId,
          linkTitle: inq.bioLinkId ? linkTitleMap.get(inq.bioLinkId) ?? null : null,
          senderName: inq.senderName,
          senderContact: inq.senderContact,
          message: inq.message,
          status: inq.status,
          createdAt: inq.createdAt,
        })),
      };
    });

    res.json(data);
  });

  app.patch('/api/bio/inquiries/:id', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const inquiryId = Number(req.params.id);
    const nextStatus = req.body?.status;
    if (nextStatus !== 'new' && nextStatus !== 'handled') {
      return res.status(400).json({ error: 'INVALID_STATUS', message: 'Status must be new or handled.' });
    }

    const updated = await db.withTransaction((state) => {
      const profile = state.bioProfiles.find((p) => p.userId === userId);
      if (!profile) return null;
      const inq = state.bioInquiries.find(
        (item) => item.id === inquiryId && item.bioProfileId === profile.id
      );
      if (!inq) return null;
      inq.status = nextStatus;
      const unreadCount = state.bioInquiries.filter(
        (item) => item.bioProfileId === profile.id && item.status === 'new'
      ).length;
      return { id: inq.id, status: inq.status, unreadCount };
    });

    if (!updated) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json(updated);
  });

  app.delete('/api/bio/inquiries/:id', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const userId = req.authUserId!;
    const inquiryId = Number(req.params.id);

    const deleted = await db.withTransaction((state) => {
      const profile = state.bioProfiles.find((p) => p.userId === userId);
      if (!profile) return null;
      const idx = state.bioInquiries.findIndex(
        (item) => item.id === inquiryId && item.bioProfileId === profile.id
      );
      if (idx === -1) return null;
      state.bioInquiries.splice(idx, 1);
      const unreadCount = state.bioInquiries.filter(
        (item) => item.bioProfileId === profile.id && item.status === 'new'
      ).length;
      return { ok: true, id: inquiryId, unreadCount };
    });

    if (!deleted) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json(deleted);
  });

  // --------------------------------------------------------------------------
  // Public Bio Profile, Click Tracking, vCard & Public QR
  // --------------------------------------------------------------------------
  app.get('/api/public/bio/:handle', async (req: Request, res: Response) => {
    const rawHandle = String(req.params.handle || '').trim().replace(/^@+/, '').toLowerCase();
    if (!rawHandle) {
      return res.status(404).json({ error: 'BIO_NOT_FOUND', message: 'Profile not found' });
    }

    const baseUrl = buildPublicBaseUrl(req);
    const isQrScan = req.query.src === 'qr';
    const isPreview = req.query.preview === '1';

    const outcome = await db.withTransaction((state) => {
      const profile = state.bioProfiles.find((p) => p.handle === rawHandle);
      if (!profile) return { status: 'not_found' as const };
      const owner = state.users.find((u) => u.id === profile.userId);
      if (!profile.isPublished || owner?.status === 'suspended') {
        const hasActiveSub = state.subscriptions.some(
          (s) => s.userId === profile.userId && s.status === 'active'
        );
        return {
          status: 'stopped' as const,
          reason:
            owner?.status === 'suspended'
              ? ('suspended' as const)
              : !hasActiveSub
              ? ('trial_ended' as const)
              : ('suspended' as const),
          handle: profile.handle,
          displayName: profile.displayName,
          whatsappNumber: state.salesSettings.whatsappNumber || '07729298910',
        };
      }

      const nowIso = new Date().toISOString();
      const visibleLinks = state.bioLinks
        .filter((l) => l.bioProfileId === profile.id && isLinkVisibleNow(l, nowIso, state))
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id)
        .map((l) => {
          const embed =
            l.blockType === 'video_embed' || l.blockType === 'audio_embed'
              ? parseMediaEmbedUrl(l.url)
              : null;
          const doc =
            l.blockType === 'pdf_document' && l.linkedPdfId
              ? state.pdfDocuments.find((d) => d.id === l.linkedPdfId && d.status === 'active')
              : null;
          return {
            id: l.id,
            blockType: l.blockType,
            iconKey: l.iconKey ?? null,
            title: l.title,
            subtitle: l.subtitle,
            url: doc ? `${baseUrl}/d/${doc.documentToken}` : l.url,
            embedUrl: embed?.embedUrl ?? null,
            embedProvider: embed?.provider ?? null,
            isHighlighted: l.isHighlighted,
          };
        });

      if (!isPreview) {
        const ua = parseUserAgent(req.get('user-agent') || '');
        state.bioEvents.push({
          id: db.nextId('bioEvents'),
          bioProfileId: profile.id,
          bioLinkId: null,
          eventType: isQrScan ? 'qr_scan' : 'view',
          visitorIpHash: hashIp(getClientIp(req)),
          deviceType: ua.deviceType,
          osFamily: ua.osFamily,
          browserFamily: ua.browserFamily,
          refererHost: extractRefererHost(req),
          createdAt: nowIso,
        });
      }

      const v = profile.vcardFields;
      const vcardAvailable = Boolean(
        profile.displayName || v.email || v.phone || v.company || v.website
      );

      return {
        status: 'ok' as const,
        payload: {
          profile: {
            handle: profile.handle,
            displayName: profile.displayName,
            headline: profile.headline,
            bioText: profile.bioText,
            avatarUrl: profile.avatarUrl,
            avatarShape: profile.avatarShape || 'circle',
            avatarSize: normalizeAvatarSize(profile.avatarSize) ?? 96,
            themePreset: profile.themePreset,
            buttonStyle: profile.buttonStyle,
            buttonDesign: profile.buttonDesign || 'glass',
            cardShadow: profile.cardShadow || 'soft',
            backgroundEffect: profile.backgroundEffect || 'none',
            customAccentHex: profile.customAccentHex || null,
            socialLinks: profile.socialLinks,
            vcardAvailable,
            vcardSummary: {
              company: v.company,
              jobTitle: v.jobTitle,
              location: v.location,
            },
          },
          links: visibleLinks,
          publicUrl: `${baseUrl}/@${profile.handle}`,
        },
      };
    });

    if (outcome.status === 'not_found') {
      return res.status(404).json({ error: 'BIO_NOT_FOUND', message: 'Profile not found' });
    }
    if (outcome.status === 'stopped') {
      return res.json({
        stopped: true,
        reason: outcome.reason,
        handle: outcome.handle,
        displayName: outcome.displayName,
        whatsappNumber: outcome.whatsappNumber,
      });
    }
    res.json(outcome.payload);
  });

  app.post('/api/public/bio/click/:linkId', async (req: Request, res: Response) => {
    const linkId = Number(req.params.linkId);
    if (!Number.isInteger(linkId) || linkId <= 0) {
      return res.status(400).json({ error: 'INVALID_LINK_ID' });
    }
    const baseUrl = buildPublicBaseUrl(req);

    const outcome = await db.withTransaction((state) => {
      const link = state.bioLinks.find((l) => l.id === linkId);
      if (!link || link.blockType === 'header') return null;

      const profile = state.bioProfiles.find((p) => p.id === link.bioProfileId);
      if (!profile || !profile.isPublished) return null;

      const nowIso = new Date().toISOString();
      if (!isLinkVisibleNow(link, nowIso, state)) return null;

      let targetUrl = link.url;
      if (link.blockType === 'pdf_document' && link.linkedPdfId) {
        const doc = state.pdfDocuments.find(
          (d) => d.id === link.linkedPdfId && d.status === 'active'
        );
        if (!doc) return null;
        targetUrl = `${baseUrl}/d/${doc.documentToken}`;
      }

      link.clickCount += 1;
      const ua = parseUserAgent(req.get('user-agent') || '');
      state.bioEvents.push({
        id: db.nextId('bioEvents'),
        bioProfileId: profile.id,
        bioLinkId: link.id,
        eventType: 'link_click',
        visitorIpHash: hashIp(getClientIp(req)),
        deviceType: ua.deviceType,
        osFamily: ua.osFamily,
        browserFamily: ua.browserFamily,
        refererHost: extractRefererHost(req),
        createdAt: nowIso,
      });

      return { ok: true, targetUrl };
    });

    if (!outcome) return res.status(404).json({ error: 'LINK_NOT_FOUND' });
    res.json(outcome);
  });

  app.get('/api/public/bio/:handle/vcard', async (req: Request, res: Response) => {
    const rawHandle = String(req.params.handle || '').trim().replace(/^@+/, '').toLowerCase();
    const baseUrl = buildPublicBaseUrl(req);
    const isPreview = req.query.preview === '1';

    const vcardText = await db.withTransaction((state) => {
      const profile = state.bioProfiles.find((p) => p.handle === rawHandle && p.isPublished);
      if (!profile) return null;

      if (!isPreview) {
        const ua = parseUserAgent(req.get('user-agent') || '');
        state.bioEvents.push({
          id: db.nextId('bioEvents'),
          bioProfileId: profile.id,
          bioLinkId: null,
          eventType: 'vcard_download',
          visitorIpHash: hashIp(getClientIp(req)),
          deviceType: ua.deviceType,
          osFamily: ua.osFamily,
          browserFamily: ua.browserFamily,
          refererHost: extractRefererHost(req),
          createdAt: new Date().toISOString(),
        });
      }

      return {
        handle: profile.handle,
        content: buildVcardPayload(profile, baseUrl),
      };
    });

    if (!vcardText) {
      return res.status(404).send('Contact card not found');
    }

    res.setHeader('Content-Type', 'text/vcard; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${vcardText.handle}.vcf"`);
    res.setHeader('Cache-Control', 'no-store, max-age=0');
    return res.send(vcardText.content);
  });

  app.get('/api/public/bio/:handle/qr', async (req: Request, res: Response) => {
    const rawHandle = String(req.params.handle || '').trim().replace(/^@+/, '').toLowerCase();
    const format = req.query.format === 'png' ? 'png' : 'svg';
    const baseUrl = buildPublicBaseUrl(req);

    const profile = await db.read((state) =>
      state.bioProfiles.find((p) => p.handle === rawHandle && p.isPublished)
    );
    if (!profile) {
      return res.status(404).json({ error: 'BIO_NOT_FOUND' });
    }

    const targetUrl = `${baseUrl}/@${profile.handle}?src=qr`;

    if (format === 'svg') {
      const svg = await QRCode.toString(targetUrl, {
        type: 'svg',
        errorCorrectionLevel: profile.qrErrorCorrection,
        margin: 2,
        width: 512,
        color: {
          dark: profile.qrForegroundHex,
          light: profile.qrBackgroundHex,
        },
      });
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="bio-${profile.handle}.svg"`);
      }
      return res.send(svg);
    }

    const pngBuffer = await QRCode.toBuffer(targetUrl, {
      type: 'png',
      errorCorrectionLevel: profile.qrErrorCorrection,
      margin: 2,
      width: 1024,
      color: {
        dark: profile.qrForegroundHex,
        light: profile.qrBackgroundHex,
      },
    });
    res.setHeader('Content-Type', 'image/png');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="bio-${profile.handle}.png"`);
    }
    return res.send(pngBuffer);
  });

  app.post('/api/public/bio/:handle/inquire', async (req: Request, res: Response) => {
    const rawHandle = String(req.params.handle || '').trim().replace(/^@+/, '').toLowerCase();
    if (!rawHandle) {
      return res.status(404).json({ error: 'BIO_NOT_FOUND', message: 'Profile not found.' });
    }

    const body = req.body ?? {};
    // Quietly absorb automated honeypot submissions
    if (typeof body.website === 'string' && body.website.trim().length > 0) {
      return res.status(200).json({ ok: true, received: true });
    }

    const senderName = typeof body.senderName === 'string' ? body.senderName.trim().slice(0, 120) : '';
    const senderContact = typeof body.senderContact === 'string' ? body.senderContact.trim().slice(0, 160) : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : '';
    const requestedLinkId = Number(body.bioLinkId);

    if (senderName.length < 2) {
      return res.status(400).json({ error: 'INVALID_NAME', message: 'Please enter your name.' });
    }
    if (senderContact.length < 3) {
      return res.status(400).json({ error: 'INVALID_CONTACT', message: 'Please enter a phone number or email.' });
    }
    if (message.length < 3) {
      return res.status(400).json({ error: 'INVALID_MESSAGE', message: 'Please enter a short message.' });
    }

    const ipHash = hashIp(getClientIp(req));
    const outcome = await db.withTransaction((state) => {
      const profile = state.bioProfiles.find((p) => p.handle === rawHandle && p.isPublished);
      if (!profile) return { status: 'not_found' as const };

      const rl = checkAndIncrementRateLimit(
        state,
        `bioinq:${ipHash}:${profile.id}`,
        8,
        10 * 60 * 1000,
        15 * 60 * 1000
      );
      if (!rl.allowed) {
        return { status: 'rate_limited' as const, retryAfterSec: rl.retryAfterSec ?? 60 };
      }

      let validLinkId: number | null = null;
      if (Number.isInteger(requestedLinkId) && requestedLinkId > 0) {
        const matchedLink = state.bioLinks.find(
          (l) =>
            l.id === requestedLinkId &&
            l.bioProfileId === profile.id &&
            l.blockType === 'inquiry_form'
        );
        if (matchedLink) {
          validLinkId = matchedLink.id;
          matchedLink.clickCount += 1;
        }
      }

      const nowIso = new Date().toISOString();
      const created = {
        id: db.nextId('bioInquiries'),
        bioProfileId: profile.id,
        bioLinkId: validLinkId,
        senderName,
        senderContact,
        message,
        status: 'new' as const,
        visitorIpHash: ipHash,
        createdAt: nowIso,
      };
      state.bioInquiries.unshift(created);

      return { status: 'ok' as const, id: created.id };
    });

    if (outcome.status === 'not_found') {
      return res.status(404).json({ error: 'BIO_NOT_FOUND', message: 'Profile not found.' });
    }
    if (outcome.status === 'rate_limited') {
      return res.status(429).json({
        error: 'RATE_LIMITED',
        message: 'Too many inquiries sent. Please try again later.',
        retryAfterSec: outcome.retryAfterSec,
      });
    }
    return res.status(201).json({ ok: true, id: outcome.id });
  });
}
