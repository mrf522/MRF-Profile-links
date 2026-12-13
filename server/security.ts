import crypto from 'node:crypto';

// Session and IP-hash fallback keys stay purely in process memory when env vars are unset.
const RUNTIME_SESSION_KEY = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const RUNTIME_IP_SALT = process.env.ANALYTICS_IP_SALT || crypto.randomBytes(16).toString('hex');

const CROCKFORD_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const actualBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function generateDocumentToken(): string {
  // 128-bit CSPRNG URL-safe token (22 chars)
  return crypto.randomBytes(16).toString('base64url');
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function signValue(value: string): string {
  return crypto.createHmac('sha256', RUNTIME_SESSION_KEY).update(value).digest('hex');
}

export function hashIp(ip: string): string {
  return crypto.createHmac('sha256', RUNTIME_IP_SALT).update(ip || 'unknown').digest('hex');
}

export function generateSerialCode(): string {
  // 16 Crockford Base32 chars = 80 bits of CSPRNG entropy -> MRFQ-XXXX-XXXX-XXXX-XXXX
  const bytes = crypto.randomBytes(16);
  let chars = '';
  for (let i = 0; i < 16; i++) {
    chars += CROCKFORD_ALPHABET[bytes[i] % CROCKFORD_ALPHABET.length];
  }
  return `MRFQ-${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}-${chars.slice(12, 16)}`;
}

export function normalizeSerialInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export function hashSerialCode(rawOrNormalized: string): string {
  const normalized = normalizeSerialInput(rawOrNormalized);
  const key = process.env.SERIAL_HMAC_KEY;
  if (key && key.trim().length > 0) {
    return crypto.createHmac('sha256', key).update(normalized).digest('hex');
  }
  return crypto.createHash('sha256').update(normalized).digest('hex');
}

export function maskSerialCode(serial: string): string {
  const clean = serial.replace(/^MRFQ-/, '');
  const last4 = clean.slice(-4);
  return `MRFQ-••••-••••-••••-${last4}`;
}

export interface PdfValidationResult {
  valid: boolean;
  errorKey?: string;
  reason?: string;
}

export function validatePdfBuffer(
  buffer: Buffer,
  originalFilename: string,
  maxBytes: number
): PdfValidationResult {
  if (!originalFilename.toLowerCase().endsWith('.pdf')) {
    return { valid: false, errorKey: 'invalid_extension', reason: 'File must end with .pdf' };
  }
  if (!buffer || buffer.length < 10) {
    return { valid: false, errorKey: 'empty_file', reason: 'Uploaded PDF is empty or truncated' };
  }
  if (buffer.length > maxBytes) {
    return { valid: false, errorKey: 'file_too_large', reason: 'PDF exceeds plan upload size limit' };
  }
  // Check %PDF- magic header within first 1024 bytes
  const headerSlice = buffer.subarray(0, Math.min(1024, buffer.length)).toString('latin1');
  if (!headerSlice.includes('%PDF-')) {
    return { valid: false, errorKey: 'invalid_pdf_magic', reason: 'Invalid PDF file signature' };
  }
  // Check EOF marker near end of file
  const tailSlice = buffer.subarray(Math.max(0, buffer.length - 2048)).toString('latin1');
  if (!tailSlice.includes('%%EOF')) {
    return { valid: false, errorKey: 'corrupt_pdf', reason: 'PDF trailer %%EOF missing' };
  }
  // Reject active script / launch actions per OD-06
  const fullLatin1 = buffer.toString('latin1');
  const dangerousPatterns = ['/JavaScript', '/JS ', '/JS\r', '/JS\n', '/Launch', '/RichMedia'];
  for (const pattern of dangerousPatterns) {
    if (fullLatin1.includes(pattern)) {
      return {
        valid: false,
        errorKey: 'unsafe_pdf_content',
        reason: `Rejected potentially unsafe active PDF action (${pattern.trim()})`,
      };
    }
  }
  return { valid: true };
}

export function decodeUploadedFilename(name: string): string {
  if (!name) return '';
  if (/[^\u0000-\u00ff]/.test(name)) {
    return name;
  }
  if (!/[\u0080-\u00ff]/.test(name)) {
    return name;
  }
  try {
    const decoded = Buffer.from(name, 'latin1').toString('utf8');
    if (
      decoded &&
      !decoded.includes('\uFFFD') &&
      Buffer.from(decoded, 'utf8').toString('latin1') === name
    ) {
      return decoded;
    }
  } catch {
    // Keep original string if decoding fails
  }
  return name;
}

export function sanitizeFilename(name: string): string {
  const decoded = decodeUploadedFilename(name);
  const base = decoded.replace(/[/\\?%*:|"<>]/g, '_').trim();
  if (!base) return 'document.pdf';
  if (base.length <= 180) return base;
  if (/\.pdf$/i.test(base)) {
    return `${base.slice(0, 176)}.pdf`;
  }
  return base.slice(0, 180);
}

export function formatContentDisposition(
  disposition: 'inline' | 'attachment',
  filename: string,
  fallback = 'document.pdf'
): string {
  const clean = (filename || fallback).replace(/[\r\n"]/g, '_').trim() || fallback;
  const asciiStem = clean
    .replace(/\.pdf$/i, '')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^a-zA-Z0-9._ -]/g, '_')
    .trim();
  const asciiFallback = asciiStem ? `${asciiStem}.pdf` : fallback;
  const encoded = encodeURIComponent(clean).replace(
    /['()*!]/g,
    (ch) => `%${ch.charCodeAt(0).toString(16).toUpperCase()}`
  );
  return `${disposition}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`;
}

export function parseUserAgent(ua: string): {
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  osFamily: string;
  browserFamily: string;
} {
  const lower = (ua || '').toLowerCase();
  if (!lower) {
    return { deviceType: 'unknown', osFamily: 'Unknown', browserFamily: 'Unknown' };
  }
  let deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown' = 'desktop';
  if (/bot|crawl|spider|slurp|curl|wget/i.test(lower)) {
    deviceType = 'bot';
  } else if (/ipad|tablet|playbook|silk/i.test(lower)) {
    deviceType = 'tablet';
  } else if (/mobile|iphone|ipod|android.*mobile|windows phone/i.test(lower)) {
    deviceType = 'mobile';
  }

  let osFamily = 'Other';
  if (/iphone|ipad|ipod/i.test(lower)) osFamily = 'iOS';
  else if (/android/i.test(lower)) osFamily = 'Android';
  else if (/windows/i.test(lower)) osFamily = 'Windows';
  else if (/mac os x|macintosh/i.test(lower)) osFamily = 'macOS';
  else if (/linux/i.test(lower)) osFamily = 'Linux';

  let browserFamily = 'Other';
  if (/edg\//i.test(lower)) browserFamily = 'Edge';
  else if (/chrome|crios/i.test(lower)) browserFamily = 'Chrome';
  else if (/safari/i.test(lower)) browserFamily = 'Safari';
  else if (/firefox|fxios/i.test(lower)) browserFamily = 'Firefox';

  return { deviceType, osFamily, browserFamily };
}

export const RESERVED_BIO_HANDLES = new Set([
  'admin',
  'api',
  'd',
  'u',
  'assets',
  'src',
  'auth',
  'login',
  'register',
  'dashboard',
  'health',
  'static',
  'public',
  'app',
  'qr',
  'bio',
  'pdf',
  'favicon',
  'robots',
  'sitemap',
]);

export function normalizeBioHandle(raw: string): string | null {
  const clean = raw
    .trim()
    .replace(/^@+/, '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '');
  if (clean.length < 3 || clean.length > 32) return null;
  if (!/^[a-z0-9][a-z0-9_-]*[a-z0-9]$/.test(clean)) return null;
  if (RESERVED_BIO_HANDLES.has(clean)) return null;
  return clean;
}

export function sanitizeExternalUrl(raw: string, allowMailTel = true): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  if (/^(javascript|data|vbscript|file):/i.test(trimmed)) return null;

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    if (allowMailTel && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidate)) {
      candidate = `mailto:${candidate}`;
    } else {
      candidate = `https://${candidate}`;
    }
  }

  try {
    const parsed = new URL(candidate);
    const proto = parsed.protocol.toLowerCase();
    if (proto === 'https:' || proto === 'http:') {
      return parsed.toString();
    }
    if (allowMailTel && (proto === 'mailto:' || proto === 'tel:')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function isDirectVideoUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (/^\/api\/public\/bio\/video\/[a-f0-9-]{36}\.(?:mp4|webm|mov)(?:\?v=\d+)?$/i.test(trimmed)) {
    return true;
  }
  const safe = sanitizeExternalUrl(trimmed, false);
  if (!safe) return false;
  try {
    const u = new URL(safe);
    return /\.(mp4|webm|mov|m4v)$/i.test(u.pathname);
  } catch {
    return false;
  }
}

export function parseMediaEmbedUrl(
  rawUrl: string
): { provider: 'youtube' | 'vimeo' | 'spotify' | 'direct_video'; embedUrl: string } | null {
  const trimmed = rawUrl.trim();
  if (/^\/api\/public\/bio\/video\/[a-f0-9-]{36}\.(?:mp4|webm|mov)(?:\?v=\d+)?$/i.test(trimmed)) {
    return { provider: 'direct_video', embedUrl: trimmed };
  }

  const safe = sanitizeExternalUrl(trimmed, false);
  if (!safe) return null;
  try {
    const u = new URL(safe);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();

    // Direct video file over HTTP/HTTPS
    if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) {
      return {
        provider: 'direct_video',
        embedUrl: safe,
      };
    }

    // YouTube
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
      let id = u.searchParams.get('v') || '';
      if (!id && u.pathname.startsWith('/shorts/')) {
        id = u.pathname.split('/')[2] || '';
      }
      if (!id && u.pathname.startsWith('/embed/')) {
        id = u.pathname.split('/')[2] || '';
      }
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        };
      }
    }
    if (host === 'youtu.be') {
      const id = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
      if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
        return {
          provider: 'youtube',
          embedUrl: `https://www.youtube-nocookie.com/embed/${id}`,
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const parts = u.pathname.split('/').filter(Boolean);
      const id = parts[parts.length - 1] || '';
      if (/^\d{5,12}$/.test(id)) {
        return {
          provider: 'vimeo',
          embedUrl: `https://player.vimeo.com/video/${id}`,
        };
      }
    }

    // Spotify
    if (host === 'open.spotify.com') {
      const match = u.pathname.match(/^\/(?:intl-[a-z]+\/)?(track|album|playlist|episode|show)\/([a-zA-Z0-9]{10,32})/);
      if (match) {
        return {
          provider: 'spotify',
          embedUrl: `https://open.spotify.com/embed/${match[1]}/${match[2]}`,
        };
      }
    }

    return null;
  } catch {
    return null;
  }
}

export function escapeVCardValue(val: string): string {
  return val
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export interface ImageValidationResult {
  valid: boolean;
  ext?: 'png' | 'jpg' | 'webp' | 'gif';
  mimeType?: string;
  reason?: string;
}

export function validateImageBuffer(
  buffer: Buffer,
  maxBytes = 4 * 1024 * 1024
): ImageValidationResult {
  if (!buffer || buffer.length < 12) {
    return { valid: false, reason: 'Image file is empty or too small.' };
  }
  if (buffer.length > maxBytes) {
    return { valid: false, reason: 'Image exceeds 4 MB size limit.' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, ext: 'png', mimeType: 'image/png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, ext: 'jpg', mimeType: 'image/jpeg' };
  }

  // GIF87a / GIF89a
  const header6 = buffer.subarray(0, 6).toString('ascii');
  if (header6 === 'GIF87a' || header6 === 'GIF89a') {
    return { valid: true, ext: 'gif', mimeType: 'image/gif' };
  }

  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { valid: true, ext: 'webp', mimeType: 'image/webp' };
  }

  return { valid: false, reason: 'Only PNG, JPEG, WebP, or GIF images are supported.' };
}

export interface VideoValidationResult {
  valid: boolean;
  ext?: 'mp4' | 'webm' | 'mov';
  mimeType?: string;
  reason?: string;
}

export function validateVideoBuffer(
  buffer: Buffer,
  maxBytes = 25 * 1024 * 1024
): VideoValidationResult {
  if (!buffer || buffer.length < 16) {
    return { valid: false, reason: 'Video file is empty or too small.' };
  }
  if (buffer.length > maxBytes) {
    return { valid: false, reason: 'Video exceeds 25 MB upload limit.' };
  }

  // WebM / Matroska: 1A 45 DF A3
  if (
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { valid: true, ext: 'webm', mimeType: 'video/webm' };
  }

  // ISO Base Media File Format (MP4 / QuickTime MOV): 'ftyp' at offset 4
  if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('ascii').trim().toLowerCase();
    if (brand === 'qt') {
      return { valid: true, ext: 'mov', mimeType: 'video/quicktime' };
    }
    return { valid: true, ext: 'mp4', mimeType: 'video/mp4' };
  }

  return {
    valid: false,
    reason: 'Only MP4, WebM, or MOV video files are supported.',
  };
}

