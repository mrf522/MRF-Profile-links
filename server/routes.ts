import crypto from 'node:crypto';
import type { Express, Request, Response, NextFunction, RequestHandler } from 'express';
import multer from 'multer';
import QRCode from 'qrcode';
import {
  db,
  type LocaleCode,
  type PdfDocumentRecord,
  type SerialType,
  type StoreState,
  type SubscriptionPlanRecord,
  type WalletBucket,
} from './db.ts';
import {
  generateMerchantQrStorageKey,
  generatePdfStorageKey,
  localStorageAdapter,
} from './storage.ts';
import {
  decodeUploadedFilename,
  formatContentDisposition,
  generateDocumentToken,
  generateSerialCode,
  generateSessionToken,
  hashIp,
  hashPassword,
  hashSerialCode,
  maskSerialCode,
  normalizeSerialInput,
  parseUserAgent,
  sanitizeFilename,
  signValue,
  validateImageBuffer,
  validatePdfBuffer,
  verifyPassword,
} from './security.ts';
import { checkMySqlHealth, isMySqlConfigured, isMySqlConnectionLimitError } from './mysql.ts';
import { registerBioRoutes } from './bioRoutes.ts';
import { registerPasskeyRoutes } from './passkeyRoutes.ts';
import { registerOtpRoutes, verifyPhoneProofToken } from './otpRoutes.ts';
import { isOtpiqConfigured, normalizeOtpiqPhone, resolveOtpProvider } from './otpiq.ts';
import {
  buildPeakHours,
  buildUtcDayKeys,
  getRangeCutoffIso,
  parseAnalyticsRange,
  toUtcDayKey,
} from './analyticsUtils.ts';
import {
  isSocialCrawlerUserAgent,
  renderCrawlerPreviewHtml,
} from './seoMeta.ts';
import { deleteHostingerAssetByUrl, getHostingerStorageStatus } from './hostingerStorage.ts';

interface SessionEntry {
  token: string;
  role: 'user' | 'admin';
  userId?: number;
  createdAt: number;
  expiresAt: number;
}

const sessions = new Map<string, SessionEntry>();
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const SESSION_TTL_SEC = Math.floor(SESSION_TTL_MS / 1000);
const USER_SESSION_COOKIE = 'mrfqr_user_session';
const ADMIN_SESSION_COOKIE = 'mrfqr_admin_session';

const upload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: {
    fileSize: 55 * 1024 * 1024, // Hard Multer ceiling; plan limit enforced right after
  },
});

const merchantQrUpload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: {
    fileSize: 4 * 1024 * 1024,
  },
});

const INTERNAL_MERCHANT_QR_URL_RE =
  /^\/api\/public\/sales\/merchant-qr\/([a-f0-9-]{36}\.(?:png|jpg|webp|gif))(?:\?v=\d+)?$/i;
const INTERNAL_BIO_AVATAR_URL_RE =
  /^\/api\/public\/bio\/avatar\/([a-f0-9-]{36}\.(?:png|jpg|webp|gif))(?:\?v=\d+)?$/i;
const INTERNAL_BIO_VIDEO_URL_RE =
  /^\/api\/public\/bio\/video\/([a-f0-9-]{36}\.(?:mp4|webm|mov))(?:\?v=\d+)?$/i;

function extractLocalMerchantQrStorageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(INTERNAL_MERCHANT_QR_URL_RE);
  return match ? `merchant_qr/${match[1].toLowerCase()}` : null;
}

function extractLocalBioAvatarStorageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(INTERNAL_BIO_AVATAR_URL_RE);
  return match ? `avatars/${match[1].toLowerCase()}` : null;
}

function extractLocalBioVideoStorageKey(url: string | null | undefined): string | null {
  if (!url) return null;
  const match = url.match(INTERNAL_BIO_VIDEO_URL_RE);
  return match ? `videos/${match[1].toLowerCase()}` : null;
}

function createSession(role: 'user' | 'admin', userId?: number): string {
  const token = generateSessionToken();
  const now = Date.now();
  sessions.set(token, {
    token,
    role,
    userId,
    createdAt: now,
    expiresAt: now + SESSION_TTL_MS,
  });
  return token;
}

function getBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return null;
  const val = auth.slice(7).trim();
  if (!val || val === 'cookie') return null;
  return val;
}

function getCookieValue(req: Request, name: string): string | null {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    if (key === name) {
      const value = part.slice(eq + 1).trim();
      return value ? decodeURIComponent(value) : null;
    }
  }
  return null;
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim().toLowerCase() === 'https') {
    return true;
  }
  return req.secure || req.protocol === 'https';
}

function setCookieHeader(res: Response, cookieLine: string) {
  const existing = res.getHeader('Set-Cookie');
  if (!existing) {
    res.setHeader('Set-Cookie', cookieLine);
  } else if (Array.isArray(existing)) {
    res.setHeader('Set-Cookie', [...existing, cookieLine]);
  } else {
    res.setHeader('Set-Cookie', [String(existing), cookieLine]);
  }
}

function setSessionCookie(res: Response, req: Request, name: string, token: string) {
  const base = `${name}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SEC}; HttpOnly`;
  const attrs = isHttpsRequest(req) ? `${base}; Secure; SameSite=None; Partitioned` : `${base}; SameSite=Lax`;
  setCookieHeader(res, attrs);
  if (name === USER_SESSION_COOKIE) {
    const hintBase = `mrfqr_has_session=1; Path=/; Max-Age=${SESSION_TTL_SEC}`;
    const hintAttrs = isHttpsRequest(req)
      ? `${hintBase}; Secure; SameSite=None; Partitioned`
      : `${hintBase}; SameSite=Lax`;
    setCookieHeader(res, hintAttrs);
  }
}

function clearSessionCookie(res: Response, req: Request, name: string) {
  const base = `${name}=; Path=/; Max-Age=0; HttpOnly`;
  const attrs = isHttpsRequest(req) ? `${base}; Secure; SameSite=None; Partitioned` : `${base}; SameSite=Lax`;
  setCookieHeader(res, attrs);
  if (name === USER_SESSION_COOKIE) {
    const hintBase = 'mrfqr_has_session=; Path=/; Max-Age=0';
    const hintAttrs = isHttpsRequest(req)
      ? `${hintBase}; Secure; SameSite=None; Partitioned`
      : `${hintBase}; SameSite=Lax`;
    setCookieHeader(res, hintAttrs);
  }
}

function isCsrfSafeForCookieMutation(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;
  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
      const reqHost = String(req.get('host') || '').toLowerCase();
      if ((fwdHost && originHost === fwdHost) || (reqHost && originHost === reqHost)) {
        return true;
      }
    } catch {
      return false;
    }
  }
  return false;
}

function extractAuthToken(
  req: Request,
  cookieName: string
): { token: string; source: 'bearer' | 'cookie' } | null {
  const bearer = getBearerToken(req);
  if (bearer) return { token: bearer, source: 'bearer' };
  const cookie = getCookieValue(req, cookieName);
  if (cookie) return { token: cookie, source: 'cookie' };
  return null;
}

interface AuthenticatedRequest extends Request {
  authUserId?: number;
  authToken?: string;
}

function requireUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const extracted = extractAuthToken(req, USER_SESSION_COOKIE);
  if (!extracted) {
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Authentication required' });
  }
  if (extracted.source === 'cookie' && !isCsrfSafeForCookieMutation(req)) {
    return res.status(403).json({ error: 'CSRF_REJECTED', message: 'Request origin check failed' });
  }
  const session = sessions.get(extracted.token);
  if (!session || session.role !== 'user' || !session.userId || session.expiresAt < Date.now()) {
    if (session) sessions.delete(extracted.token);
    return res.status(401).json({ error: 'UNAUTHORIZED', message: 'Session expired or invalid' });
  }
  req.authUserId = session.userId;
  req.authToken = extracted.token;
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const extracted = extractAuthToken(req, ADMIN_SESSION_COOKIE);
  if (!extracted) {
    return res.status(401).json({ error: 'ADMIN_UNAUTHORIZED', message: 'Admin authentication required' });
  }
  if (extracted.source === 'cookie' && !isCsrfSafeForCookieMutation(req)) {
    return res.status(403).json({ error: 'CSRF_REJECTED', message: 'Request origin check failed' });
  }
  const session = sessions.get(extracted.token);
  if (!session || session.role !== 'admin' || session.expiresAt < Date.now()) {
    if (session) sessions.delete(extracted.token);
    return res.status(401).json({ error: 'ADMIN_UNAUTHORIZED', message: 'Admin session expired or invalid' });
  }
  req.authToken = extracted.token;
  next();
}

function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function buildPublicBaseUrl(req: Request): string {
  const proto = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = (req.headers['x-forwarded-host'] as string) || req.get('host') || 'localhost:3000';
  return `${proto.split(',')[0].trim()}://${host}`;
}

function syncUserSubscriptions(state: StoreState, userId: number): void {
  const nowIso = new Date().toISOString();
  for (const sub of state.subscriptions) {
    if (sub.userId === userId && sub.status === 'active' && sub.endsAt <= nowIso) {
      sub.status = 'expired';
    }
  }
}

function getActiveSubscription(
  state: StoreState,
  userId: number
): { subscription: StoreState['subscriptions'][number]; plan: SubscriptionPlanRecord } | null {
  syncUserSubscriptions(state, userId);
  const active = state.subscriptions
    .filter((s) => s.userId === userId && s.status === 'active')
    .sort((a, b) => b.endsAt.localeCompare(a.endsAt))[0];
  if (!active) return null;
  const plan = state.subscriptionPlans.find((p) => p.id === active.planId);
  if (!plan) return null;
  return { subscription: active, plan };
}

function hasAnyExpiredSubscription(state: StoreState, userId: number): boolean {
  syncUserSubscriptions(state, userId);
  return state.subscriptions.some((s) => s.userId === userId && s.status === 'expired');
}

function checkAndIncrementRateLimit(
  state: StoreState,
  bucketKey: string,
  maxAttempts: number,
  windowMs: number,
  blockMs: number
): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  let entry = state.rateLimits.find((r) => r.bucketKey === bucketKey);
  if (!entry) {
    entry = {
      bucketKey,
      attempts: 1,
      windowResetAt: new Date(now + windowMs).toISOString(),
      blockedUntil: null,
    };
    state.rateLimits.push(entry);
    return { allowed: true };
  }
  if (entry.blockedUntil && new Date(entry.blockedUntil).getTime() > now) {
    const retryAfterSec = Math.ceil((new Date(entry.blockedUntil).getTime() - now) / 1000);
    return { allowed: false, retryAfterSec };
  }
  if (new Date(entry.windowResetAt).getTime() <= now) {
    entry.attempts = 1;
    entry.windowResetAt = new Date(now + windowMs).toISOString();
    entry.blockedUntil = null;
    return { allowed: true };
  }
  entry.attempts += 1;
  if (entry.attempts > maxAttempts) {
    entry.blockedUntil = new Date(now + blockMs).toISOString();
    return { allowed: false, retryAfterSec: Math.ceil(blockMs / 1000) };
  }
  return { allowed: true };
}

function resetRateLimit(state: StoreState, bucketKey: string): void {
  const idx = state.rateLimits.findIndex((r) => r.bucketKey === bucketKey);
  if (idx !== -1) state.rateLimits.splice(idx, 1);
}

function writeAuditLog(
  state: StoreState,
  actorType: 'admin' | 'user' | 'system' | 'webhook',
  actorId: number | null,
  action: string,
  targetType: string | null,
  targetId: number | null,
  metadata: Record<string, unknown> | null = null
) {
  state.auditLogs.unshift({
    id: db.nextId('auditLogs'),
    actorType,
    actorId,
    action,
    targetType,
    targetId,
    metadata,
    createdAt: new Date().toISOString(),
  });
  if (state.auditLogs.length > 500) {
    state.auditLogs.length = 500;
  }
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function serializeUserSummary(state: StoreState, userId: number) {
  const user = state.users.find((u) => u.id === userId);
  const profile = state.userProfiles.find((p) => p.userId === userId);
  const wallet = state.creditWallets.find((w) => w.userId === userId);
  const activeSub = getActiveSubscription(state, userId);
  const latestSub = state.subscriptions
    .filter((s) => s.userId === userId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
  const latestPlan = latestSub
    ? state.subscriptionPlans.find((p) => p.id === latestSub.planId) ?? null
    : null;

  const serialActivationsCount = state.serialActivations.filter((a) => a.userId === userId).length;

  return {
    user: user
      ? {
          id: user.id,
          uuid: user.uuid,
          email: user.email,
          status: user.status,
          createdAt: user.createdAt,
        }
      : null,
    profile: profile ?? null,
    wallet: wallet ?? null,
    hasActivatedSerial: serialActivationsCount > 0,
    serialActivationsCount,
    activeSubscription: activeSub
      ? {
          ...activeSub.subscription,
          plan: activeSub.plan,
        }
      : null,
    latestSubscription: latestSub
      ? {
          ...latestSub,
          plan: latestPlan,
        }
      : null,
  };
}

function wrapHandler(fn: RequestHandler): RequestHandler {
  return (req, res, next) => {
    try {
      const result = fn(req, res, next) as unknown;
      if (result && typeof (result as Promise<unknown>).catch === 'function') {
        (result as Promise<unknown>).catch(next);
      }
    } catch (err) {
      next(err);
    }
  };
}

export function registerRoutes(rawApp: Express) {
  const app = {
    get: (routePath: string, ...handlers: RequestHandler[]) =>
      rawApp.get(routePath, ...handlers.map(wrapHandler)),
    post: (routePath: string, ...handlers: RequestHandler[]) =>
      rawApp.post(routePath, ...handlers.map(wrapHandler)),
    put: (routePath: string, ...handlers: RequestHandler[]) =>
      rawApp.put(routePath, ...handlers.map(wrapHandler)),
    patch: (routePath: string, ...handlers: RequestHandler[]) =>
      rawApp.patch(routePath, ...handlers.map(wrapHandler)),
    delete: (routePath: string, ...handlers: RequestHandler[]) =>
      rawApp.delete(routePath, ...handlers.map(wrapHandler)),
  };
  // --------------------------------------------------------------------------
  // Health Check
  // --------------------------------------------------------------------------
  app.get('/api/health', async (_req, res) => {
    const storageOk = await localStorageAdapter.healthCheck();
    const mysqlConfigured = isMySqlConfigured();
    const dbOk = mysqlConfigured ? await checkMySqlHealth() : true;
    const ok = storageOk && dbOk;
    res.status(ok ? 200 : 503).json({
      ok,
      storage: storageOk ? 'ready' : 'unavailable',
      database: mysqlConfigured ? (dbOk ? 'mysql_ready' : 'mysql_unavailable') : 'local_store',
    });
  });

  // --------------------------------------------------------------------------
  // Public Catalog & Merchant Payment QR Serving
  // --------------------------------------------------------------------------
  app.get('/api/catalog', async (_req, res) => {
    try {
      const data = await db.read((state) => ({
        plans: state.subscriptionPlans
          .filter((p) => p.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder),
        packages: state.creditPackages
          .filter((p) => p.isActive)
          .sort((a, b) => a.sortOrder - b.sortOrder),
        salesSettings: state.salesSettings,
        otpVerification: {
          configured: isOtpiqConfigured(),
          provider: resolveOtpProvider(state.salesSettings.otpProvider),
          requiredOnRegister: state.salesSettings.requirePhoneOtpOnRegister !== false,
        },
      }));
      res.json(data);
    } catch (err) {
      if (isMySqlConnectionLimitError(err)) {
        return res.json({
          plans: [],
          packages: [],
          salesSettings: null,
          otpVerification: {
            configured: isOtpiqConfigured(),
            provider: resolveOtpProvider(null),
            requiredOnRegister: true,
          },
          databaseRateLimited: true,
        });
      }
      throw err;
    }
  });

  app.get('/api/public/sales/merchant-qr/:filename', async (req, res) => {
    const rawName = String(req.params.filename || '').trim().toLowerCase();
    const match = rawName.match(/^([a-f0-9-]{36}\.(png|jpg|webp|gif))$/);
    if (!match) {
      return res.status(404).send('Not found');
    }
    const storageKey = `merchant_qr/${match[1]}`;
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

  // --------------------------------------------------------------------------
  // Authentication & Profile Locale
  // --------------------------------------------------------------------------
  app.post('/api/auth/register', async (req, res) => {
    const {
      email,
      password,
      fullName,
      phoneNumber,
      phoneVerificationToken,
      companyName,
      preferredLocale,
    } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const cleanName = typeof fullName === 'string' ? fullName.trim() : '';
    const rawPhone = typeof phoneNumber === 'string' ? phoneNumber.trim() : '';
    const normalizedOtpPhone = rawPhone ? normalizeOtpiqPhone(rawPhone) : null;
    const cleanPhone = normalizedOtpPhone || (rawPhone ? rawPhone.replace(/\s+/g, ' ').slice(0, 24) : null);
    const locale: LocaleCode = preferredLocale === 'en' ? 'en' : 'ar';

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({ error: 'INVALID_EMAIL', message: 'Valid email is required' });
    }
    if (cleanPhone && !normalizedOtpPhone && !/^\+?[0-9()\-\s]{7,24}$/.test(cleanPhone)) {
      return res.status(400).json({ error: 'INVALID_PHONE', message: 'Valid mobile number is required' });
    }
    if (typeof password !== 'string' || password.length < 8) {
      return res
        .status(400)
        .json({ error: 'WEAK_PASSWORD', message: 'Password must be at least 8 characters' });
    }
    if (!cleanName || cleanName.length < 2) {
      return res.status(400).json({ error: 'INVALID_NAME', message: 'Full name is required' });
    }

    const otpConfigured = isOtpiqConfigured();
    const hasVerificationToken =
      typeof phoneVerificationToken === 'string' && phoneVerificationToken.trim().length > 0;

    if (hasVerificationToken) {
      if (!normalizedOtpPhone || !verifyPhoneProofToken(phoneVerificationToken, normalizedOtpPhone)) {
        return res.status(400).json({
          error: 'PHONE_OTP_INVALID',
          message: 'Phone verification expired or does not match the entered number.',
        });
      }
    }

    try {
      const result = await db.withTransaction((state) => {
        if (state.users.some((u) => u.email === normalizedEmail)) {
          throw new Error('EMAIL_EXISTS');
        }
        const otpRequired = otpConfigured && state.salesSettings.requirePhoneOtpOnRegister !== false;
        if (otpRequired && !hasVerificationToken) {
          throw new Error('PHONE_OTP_REQUIRED');
        }
        if (hasVerificationToken && normalizedOtpPhone) {
          const phoneTaken = state.userProfiles.find(
            (p) => p.phoneVerifiedAt && normalizeOtpiqPhone(p.phoneNumber) === normalizedOtpPhone
          );
          if (phoneTaken) {
            throw new Error('PHONE_IN_USE');
          }
        }

        const nowIso = new Date().toISOString();
        const userId = db.nextId('users');
        state.users.push({
          id: userId,
          uuid: crypto.randomUUID(),
          email: normalizedEmail,
          passwordHash: hashPassword(password),
          status: 'active',
          failedLoginAttempts: 0,
          lockedUntil: null,
          lastLoginAt: nowIso,
          createdAt: nowIso,
        });
        state.userProfiles.push({
          userId,
          fullName: cleanName.slice(0, 120),
          phoneNumber: cleanPhone,
          phoneVerifiedAt: hasVerificationToken && normalizedOtpPhone ? nowIso : null,
          companyName: typeof companyName === 'string' && companyName.trim() ? companyName.trim().slice(0, 120) : null,
          preferredLocale: locale,
          timezone: 'UTC',
          updatedAt: nowIso,
        });
        // Accounts start with 0 upload credits; customer must purchase & redeem a Serial Number
        state.creditWallets.push({
          userId,
          trialCreditsBalance: 0,
          subscriptionCreditsBalance: 0,
          purchasedCreditsBalance: 0,
          lifetimeCreditsConsumed: 0,
          version: 1,
          updatedAt: nowIso,
        });
        writeAuditLog(state, 'user', userId, 'user.registered', 'users', userId, {
          locale,
          phoneVerified: Boolean(hasVerificationToken && normalizedOtpPhone),
        });
        return serializeUserSummary(state, userId);
      });

      const token = createSession('user', result.user!.id);
      setSessionCookie(res, req, USER_SESSION_COOKIE, token);
      res.status(201).json({ token, ...result });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'EMAIL_EXISTS') {
          return res.status(409).json({ error: 'EMAIL_EXISTS', message: 'Email is already registered' });
        }
        if (err.message === 'PHONE_OTP_REQUIRED') {
          return res.status(400).json({
            error: 'PHONE_OTP_REQUIRED',
            message: 'Please verify your mobile number via WhatsApp/SMS code before creating an account.',
          });
        }
        if (err.message === 'PHONE_IN_USE') {
          return res.status(409).json({
            error: 'PHONE_IN_USE',
            message: 'This phone number is already verified on another account.',
          });
        }
      }
      console.error('Register error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to create account' });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const ipHash = hashIp(getClientIp(req));

    if (!normalizedEmail || typeof password !== 'string') {
      return res.status(400).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
    }

    try {
      const result = await db.withTransaction((state) => {
        const rl = checkAndIncrementRateLimit(state, `login:${ipHash}`, 15, 15 * 60 * 1000, 10 * 60 * 1000);
        if (!rl.allowed) {
          throw new Error(`RATE_LIMITED:${rl.retryAfterSec}`);
        }
        const user = state.users.find((u) => u.email === normalizedEmail);
        if (!user) {
          throw new Error('INVALID_CREDENTIALS');
        }
        if (user.status === 'suspended') {
          throw new Error('ACCOUNT_SUSPENDED');
        }
        if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
          throw new Error('ACCOUNT_LOCKED');
        }
        if (!verifyPassword(password, user.passwordHash)) {
          user.failedLoginAttempts += 1;
          if (user.failedLoginAttempts >= 5) {
            user.lockedUntil = new Date(Date.now() + 10 * 60 * 1000).toISOString();
          }
          throw new Error('INVALID_CREDENTIALS');
        }
        user.failedLoginAttempts = 0;
        user.lockedUntil = null;
        user.lastLoginAt = new Date().toISOString();
        resetRateLimit(state, `login:${ipHash}`);
        return serializeUserSummary(state, user.id);
      });

      const token = createSession('user', result.user!.id);
      setSessionCookie(res, req, USER_SESSION_COOKIE, token);
      res.json({ token, ...result });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.startsWith('RATE_LIMITED:')) {
          return res.status(429).json({ error: 'RATE_LIMITED', message: 'Too many login attempts. Try again later.' });
        }
        if (err.message === 'ACCOUNT_SUSPENDED') {
          return res.status(403).json({ error: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' });
        }
        if (err.message === 'ACCOUNT_LOCKED') {
          return res.status(429).json({ error: 'ACCOUNT_LOCKED', message: 'Account temporarily locked due to failed logins' });
        }
        if (err.message === 'INVALID_CREDENTIALS') {
          return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'Invalid email or password' });
        }
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Login failed' });
    }
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    const bearer = getBearerToken(req);
    const cookie = getCookieValue(req, USER_SESSION_COOKIE);
    if (!bearer && cookie && !isCsrfSafeForCookieMutation(req)) {
      return res.status(403).json({ error: 'CSRF_REJECTED', message: 'Request origin check failed' });
    }
    if (bearer) sessions.delete(bearer);
    if (cookie) sessions.delete(cookie);
    clearSessionCookie(res, req, USER_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', async (req: AuthenticatedRequest, res) => {
    const extracted = extractAuthToken(req, USER_SESSION_COOKIE);
    if (!extracted) {
      if (getCookieValue(req, 'mrfqr_has_session')) {
        clearSessionCookie(res, req, USER_SESSION_COOKIE);
      }
      return res.json({ authenticated: false });
    }
    const session = sessions.get(extracted.token);
    if (!session || session.role !== 'user' || !session.userId || session.expiresAt < Date.now()) {
      if (session) sessions.delete(extracted.token);
      clearSessionCookie(res, req, USER_SESSION_COOKIE);
      return res.json({ authenticated: false });
    }
    try {
      const summary = await db.read((state) => serializeUserSummary(state, session.userId!));
      if (!summary.user) {
        clearSessionCookie(res, req, USER_SESSION_COOKIE);
        return res.json({ authenticated: false });
      }
      return res.json({ authenticated: true, ...summary });
    } catch {
      return res.json({ authenticated: false });
    }
  });

  app.get('/api/auth/me', requireUser, async (req: AuthenticatedRequest, res) => {
    const summary = await db.withTransaction((state) => serializeUserSummary(state, req.authUserId!));
    if (!summary.user) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'User not found' });
    }
    res.json(summary);
  });

  app.patch('/api/user/locale', requireUser, async (req: AuthenticatedRequest, res) => {
    const locale: LocaleCode = req.body?.locale === 'en' ? 'en' : 'ar';
    const updated = await db.withTransaction((state) => {
      const profile = state.userProfiles.find((p) => p.userId === req.authUserId);
      if (profile) {
        profile.preferredLocale = locale;
        profile.updatedAt = new Date().toISOString();
      }
      return profile ?? null;
    });
    res.json({ locale, profile: updated });
  });

  // --------------------------------------------------------------------------
  // PDF Documents & Dynamic QR Management
  // --------------------------------------------------------------------------
  app.get('/api/pdfs', requireUser, async (req: AuthenticatedRequest, res) => {
    const baseUrl = buildPublicBaseUrl(req);
    const docs = await db.read((state) => {
      return state.pdfDocuments
        .filter((d) => d.userId === req.authUserId && d.status !== 'deleted')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((doc) => {
          const qr = state.qrCodes.find((q) => q.pdfDocumentId === doc.id);
          return {
            id: doc.id,
            documentToken: doc.documentToken,
            title: doc.title,
            originalFilename: doc.originalFilename,
            fileSizeBytes: doc.fileSizeBytes,
            versionNumber: doc.versionNumber,
            isPasswordProtected: doc.isPasswordProtected,
            status: doc.status,
            replacedAt: doc.replacedAt,
            createdAt: doc.createdAt,
            updatedAt: doc.updatedAt,
            qr: qr
              ? {
                  id: qr.id,
                  publicUrl: `${baseUrl}/d/${doc.documentToken}`,
                  targetPath: qr.targetPath,
                  foregroundHex: qr.foregroundHex,
                  backgroundHex: qr.backgroundHex,
                  errorCorrection: qr.errorCorrection,
                  totalScans: qr.totalScans,
                  lastScannedAt: qr.lastScannedAt,
                  isActive: qr.isActive,
                }
              : null,
          };
        });
    });
    res.json({ documents: docs });
  });

  app.post('/api/pdfs', requireUser, upload.single('file'), async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const file = req.file;
    const rawTitle = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const accessPassword = typeof req.body?.accessPassword === 'string' ? req.body.accessPassword.trim() : '';
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' && req.body.idempotencyKey.trim()
        ? req.body.idempotencyKey.trim().slice(0, 80)
        : `pdf_create_${userId}_${crypto.randomUUID()}`;

    if (!file) {
      return res.status(400).json({ error: 'NO_FILE', message: 'Please attach a PDF file' });
    }

    // 1. Pre-check eligibility & max file size without deducting credits yet
    const precheck = await db.withTransaction((state) => {
      const user = state.users.find((u) => u.id === userId);
      if (!user || user.status !== 'active') {
        return { ok: false as const, status: 403, error: 'ACCOUNT_INACTIVE', message: 'Account is not active' };
      }
      const wallet = state.creditWallets.find((w) => w.userId === userId);
      if (!wallet) {
        return { ok: false as const, status: 404, error: 'WALLET_MISSING', message: 'Wallet not found' };
      }
      const hasActivatedSerial = state.serialActivations.some((a) => a.userId === userId);
      if (!hasActivatedSerial) {
        return {
          ok: false as const,
          status: 402,
          error: 'SERIAL_REQUIRED',
          message:
            'Uploading PDF files requires purchasing and activating a Serial Number first.',
        };
      }
      const activeSub = getActiveSubscription(state, userId);
      const hasSubPaidBalance =
        activeSub !== null &&
        wallet.subscriptionCreditsBalance + wallet.purchasedCreditsBalance >= 1;
      const hasTrial = wallet.trialCreditsBalance >= 1;

      if (!hasSubPaidBalance && !hasTrial) {
        if (hasAnyExpiredSubscription(state, userId)) {
          return {
            ok: false as const,
            status: 402,
            error: 'SUBSCRIPTION_REQUIRED_EXPIRED',
            message:
              'Your subscription has expired. Existing QR codes remain active, and a valid serial-activated subscription is required for new uploads.',
          };
        }
        return {
          ok: false as const,
          status: 402,
          error: 'INSUFFICIENT_CREDITS',
          message: 'No available credits. Please purchase and redeem a new Serial Number.',
        };
      }

      const maxMb = activeSub ? activeSub.plan.maxPdfSizeMb : 15;
      return { ok: true as const, maxMb };
    });

    if (!precheck.ok) {
      return res.status(precheck.status).json({ error: precheck.error, message: precheck.message });
    }

    // 2. Validate PDF bytes BEFORE storing or deducting credit (failed uploads never consume credits)
    const decodedOriginalName = decodeUploadedFilename(file.originalname);
    const validation = validatePdfBuffer(
      file.buffer,
      decodedOriginalName,
      precheck.maxMb * 1024 * 1024
    );
    if (!validation.valid) {
      return res.status(400).json({
        error: validation.errorKey || 'INVALID_PDF',
        message: validation.reason || 'Invalid PDF file',
      });
    }

    // 3. Write physical file outside public root
    const storageKey = generatePdfStorageKey();
    let storedMeta;
    try {
      storedMeta = await localStorageAdapter.putBuffer(storageKey, file.buffer);
    } catch (err) {
      console.error('Storage write error:', err);
      return res.status(500).json({ error: 'STORAGE_ERROR', message: 'Failed to store PDF file' });
    }

    // 4. Atomic DB transaction: re-check eligibility, deduct 1 credit, create document & QR
    const baseUrl = buildPublicBaseUrl(req);
    try {
      const created = await db.withTransaction((state) => {
        // Idempotency guard
        if (state.creditTransactions.some((t) => t.idempotencyKey === idempotencyKey)) {
          throw new Error('DUPLICATE_REQUEST');
        }
        const wallet = state.creditWallets.find((w) => w.userId === userId)!;
        const activeSub = getActiveSubscription(state, userId);

        let bucketToDeduct: WalletBucket | null = null;
        if (activeSub && wallet.subscriptionCreditsBalance >= 1) {
          bucketToDeduct = 'subscription';
        } else if (wallet.trialCreditsBalance >= 1) {
          bucketToDeduct = 'trial';
        } else if (activeSub && wallet.purchasedCreditsBalance >= 1) {
          bucketToDeduct = 'purchased';
        }

        if (!bucketToDeduct) {
          throw new Error('ELIGIBILITY_CHANGED');
        }

        let balanceAfter = 0;
        if (bucketToDeduct === 'subscription') {
          wallet.subscriptionCreditsBalance -= 1;
          balanceAfter = wallet.subscriptionCreditsBalance;
        } else if (bucketToDeduct === 'trial') {
          wallet.trialCreditsBalance -= 1;
          balanceAfter = wallet.trialCreditsBalance;
        } else {
          wallet.purchasedCreditsBalance -= 1;
          balanceAfter = wallet.purchasedCreditsBalance;
        }
        wallet.lifetimeCreditsConsumed += 1;
        wallet.version += 1;
        const nowIso = new Date().toISOString();
        wallet.updatedAt = nowIso;

        const pdfId = db.nextId('pdfDocuments');
        const txId = db.nextId('creditTransactions');
        const safeName = sanitizeFilename(file.originalname);
        const docTitle = rawTitle || safeName.replace(/\.pdf$/i, '');
        const documentToken = generateDocumentToken();

        state.creditTransactions.unshift({
          id: txId,
          userId,
          walletBucket: bucketToDeduct,
          transactionType: 'pdf_consume',
          amountDelta: -1,
          balanceAfter,
          referenceType: 'pdf_document',
          referenceId: pdfId,
          idempotencyKey,
          note: `PDF created: ${docTitle}`,
          createdAt: nowIso,
        });

        const pdfDoc: PdfDocumentRecord = {
          id: pdfId,
          userId,
          documentToken,
          title: docTitle.slice(0, 180),
          originalFilename: safeName,
          storageProviderId: 1,
          storageKey: storedMeta.storageKey,
          mimeType: 'application/pdf',
          fileSizeBytes: storedMeta.sizeBytes,
          sha256Hash: storedMeta.sha256Hash,
          versionNumber: 1,
          isPasswordProtected: accessPassword.length > 0,
          accessPasswordHash: accessPassword.length > 0 ? hashPassword(accessPassword) : null,
          status: 'active',
          creditTransactionId: txId,
          replacedAt: null,
          deletedAt: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.pdfDocuments.push(pdfDoc);

        const qrId = db.nextId('qrCodes');
        const targetPath = `/d/${documentToken}`;
        state.qrCodes.push({
          id: qrId,
          pdfDocumentId: pdfId,
          targetPath,
          foregroundHex: '#0F172A',
          backgroundHex: '#FFFFFF',
          errorCorrection: 'M',
          totalScans: 0,
          lastScannedAt: null,
          isActive: true,
          createdAt: nowIso,
          updatedAt: nowIso,
        });

        const provider = state.storageProviders.find((p) => p.id === 1);
        if (provider) {
          provider.usedBytes += storedMeta.sizeBytes;
        }

        return {
          document: {
            ...pdfDoc,
            accessPasswordHash: undefined,
            qr: {
              id: qrId,
              publicUrl: `${baseUrl}${targetPath}`,
              targetPath,
              foregroundHex: '#0F172A',
              backgroundHex: '#FFFFFF',
              errorCorrection: 'M',
              totalScans: 0,
              lastScannedAt: null,
              isActive: true,
            },
          },
          wallet,
        };
      });

      res.status(201).json(created);
    } catch (err) {
      // Compensating cleanup: never leave orphan PDFs on failed credit transaction
      await localStorageAdapter.delete(storageKey);
      if (err instanceof Error && err.message === 'DUPLICATE_REQUEST') {
        return res.status(409).json({ error: 'DUPLICATE_REQUEST', message: 'Duplicate upload request prevented' });
      }
      if (err instanceof Error && err.message === 'ELIGIBILITY_CHANGED') {
        return res.status(402).json({ error: 'INSUFFICIENT_CREDITS', message: 'Unable to deduct credit' });
      }
      console.error('Upload DB error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to finalize PDF upload' });
    }
  });

  app.post('/api/pdfs/:id/replace', requireUser, upload.single('file'), async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const pdfId = Number(req.params.id);
    const file = req.file;
    if (!file) {
      return res.status(400).json({ error: 'NO_FILE', message: 'Please attach a replacement PDF file' });
    }

    const meta = await db.read((state) => {
      const doc = state.pdfDocuments.find(
        (d) => d.id === pdfId && d.userId === userId && d.status !== 'deleted'
      );
      if (!doc) {
        return { found: false as const };
      }
      const hasActivatedSerial = state.serialActivations.some((a) => a.userId === userId);
      const activeSub = getActiveSubscription(state, userId);
      const wallet = state.creditWallets.find((w) => w.userId === userId);
      const expiredNeedsSub =
        !activeSub &&
        hasAnyExpiredSubscription(state, userId) &&
        (!wallet || wallet.trialCreditsBalance === 0);
      return {
        found: true as const,
        storageKey: doc.storageKey,
        fileSizeBytes: doc.fileSizeBytes,
        hasActivatedSerial,
        expiredNeedsSub,
        maxMb: activeSub ? activeSub.plan.maxPdfSizeMb : 15,
      };
    });

    if (!meta.found) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Document not found' });
    }

    const hasFileOnStorage = await localStorageAdapter.exists(meta.storageKey);
    if (hasFileOnStorage && !meta.hasActivatedSerial) {
      return res.status(402).json({
        error: 'SERIAL_REQUIRED',
        message: 'Replacing PDF files requires purchasing and activating a Serial Number first.',
      });
    }
    if (hasFileOnStorage && meta.expiredNeedsSub) {
      return res.status(402).json({
        error: 'SUBSCRIPTION_REQUIRED_EXPIRED',
        message:
          'Active serial subscription required to replace files. Existing QR links continue working normally.',
      });
    }

    const check = {
      ok: true as const,
      maxMb: meta.maxMb,
      oldStorageKey: meta.storageKey,
      oldSize: meta.fileSizeBytes,
    };

    const decodedOriginalName = decodeUploadedFilename(file.originalname);
    const validation = validatePdfBuffer(file.buffer, decodedOriginalName, check.maxMb * 1024 * 1024);
    if (!validation.valid) {
      return res.status(400).json({ error: validation.errorKey, message: validation.reason });
    }

    const newStorageKey = generatePdfStorageKey();
    let storedMeta;
    try {
      storedMeta = await localStorageAdapter.putBuffer(newStorageKey, file.buffer);
    } catch {
      return res.status(500).json({ error: 'STORAGE_ERROR', message: 'Failed to store replacement PDF' });
    }

    try {
      const updated = await db.withTransaction((state) => {
        const doc = state.pdfDocuments.find((d) => d.id === pdfId && d.userId === userId);
        if (!doc) throw new Error('NOT_FOUND');
        const nowIso = new Date().toISOString();
        const prevSize = doc.fileSizeBytes;
        doc.storageKey = storedMeta.storageKey;
        doc.originalFilename = sanitizeFilename(file.originalname);
        doc.fileSizeBytes = storedMeta.sizeBytes;
        doc.sha256Hash = storedMeta.sha256Hash;
        doc.versionNumber += 1;
        doc.replacedAt = nowIso;
        doc.updatedAt = nowIso;

        const provider = state.storageProviders.find((p) => p.id === doc.storageProviderId);
        if (provider) {
          provider.usedBytes = Math.max(0, provider.usedBytes - prevSize + storedMeta.sizeBytes);
        }
        writeAuditLog(state, 'user', userId, 'pdf.replaced', 'pdf_documents', doc.id, {
          versionNumber: doc.versionNumber,
        });
        return {
          id: doc.id,
          versionNumber: doc.versionNumber,
          originalFilename: doc.originalFilename,
          fileSizeBytes: doc.fileSizeBytes,
          replacedAt: doc.replacedAt,
        };
      });

      await localStorageAdapter.delete(check.oldStorageKey);
      res.json({ document: updated });
    } catch {
      await localStorageAdapter.delete(newStorageKey);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to update document metadata' });
    }
  });

  app.patch('/api/pdfs/:id', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const pdfId = Number(req.params.id);
    const { title, status, foregroundHex, backgroundHex, errorCorrection, accessPassword, removePassword } =
      req.body ?? {};

    const updated = await db.withTransaction((state) => {
      const doc = state.pdfDocuments.find(
        (d) => d.id === pdfId && d.userId === userId && d.status !== 'deleted'
      );
      if (!doc) return null;
      const qr = state.qrCodes.find((q) => q.pdfDocumentId === doc.id);
      const nowIso = new Date().toISOString();

      if (typeof title === 'string' && title.trim()) {
        doc.title = title.trim().slice(0, 180);
      }
      if (status === 'active' || status === 'disabled_by_user') {
        doc.status = status;
        if (qr) qr.isActive = status === 'active';
      }
      if (removePassword === true) {
        doc.isPasswordProtected = false;
        doc.accessPasswordHash = null;
      } else if (typeof accessPassword === 'string' && accessPassword.trim().length > 0) {
        doc.isPasswordProtected = true;
        doc.accessPasswordHash = hashPassword(accessPassword.trim());
      }
      doc.updatedAt = nowIso;

      if (qr) {
        if (typeof foregroundHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(foregroundHex)) {
          qr.foregroundHex = foregroundHex.toUpperCase();
        }
        if (typeof backgroundHex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(backgroundHex)) {
          qr.backgroundHex = backgroundHex.toUpperCase();
        }
        if (errorCorrection === 'L' || errorCorrection === 'M' || errorCorrection === 'Q' || errorCorrection === 'H') {
          qr.errorCorrection = errorCorrection;
        }
        qr.updatedAt = nowIso;
      }
      return { doc, qr };
    });

    if (!updated) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Document not found' });
    }
    res.json({ ok: true });
  });

  app.delete('/api/pdfs/:id', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const pdfId = Number(req.params.id);
    const result = await db.withTransaction((state) => {
      const doc = state.pdfDocuments.find(
        (d) => d.id === pdfId && d.userId === userId && d.status !== 'deleted'
      );
      if (!doc) return null;
      const nowIso = new Date().toISOString();
      doc.status = 'deleted';
      doc.deletedAt = nowIso;
      doc.updatedAt = nowIso;
      const qr = state.qrCodes.find((q) => q.pdfDocumentId === doc.id);
      if (qr) qr.isActive = false;
      const provider = state.storageProviders.find((p) => p.id === doc.storageProviderId);
      if (provider) provider.usedBytes = Math.max(0, provider.usedBytes - doc.fileSizeBytes);
      return doc.storageKey;
    });

    if (!result) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Document not found' });
    }
    await localStorageAdapter.delete(result);
    res.json({ ok: true });
  });

  app.get('/api/pdfs/:id/qr', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const pdfId = Number(req.params.id);
    const format = req.query.format === 'png' ? 'png' : 'svg';
    const baseUrl = buildPublicBaseUrl(req);

    const record = await db.read((state) => {
      const doc = state.pdfDocuments.find(
        (d) => d.id === pdfId && d.userId === userId && d.status !== 'deleted'
      );
      if (!doc) return null;
      const qr = state.qrCodes.find((q) => q.pdfDocumentId === doc.id);
      return qr ? { doc, qr } : null;
    });

    if (!record) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'QR not found' });
    }

    const publicUrl = `${baseUrl}/d/${record.doc.documentToken}`;
    const safeFileBase = record.doc.documentToken;

    if (format === 'svg') {
      const svg = await QRCode.toString(publicUrl, {
        type: 'svg',
        errorCorrectionLevel: record.qr.errorCorrection,
        margin: 2,
        width: 512,
        color: {
          dark: record.qr.foregroundHex,
          light: record.qr.backgroundHex,
        },
      });
      res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
      if (req.query.download === '1') {
        res.setHeader('Content-Disposition', `attachment; filename="mrfqr-${safeFileBase}.svg"`);
      }
      return res.send(svg);
    }

    const pngBuffer = await QRCode.toBuffer(publicUrl, {
      type: 'png',
      errorCorrectionLevel: record.qr.errorCorrection,
      margin: 2,
      width: 1024,
      color: {
        dark: record.qr.foregroundHex,
        light: record.qr.backgroundHex,
      },
    });
    res.setHeader('Content-Type', 'image/png');
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename="mrfqr-${safeFileBase}.png"`);
    }
    return res.send(pngBuffer);
  });

  app.get('/api/pdfs/:id/analytics', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const pdfId = Number(req.params.id);
    const range = parseAnalyticsRange(req.query.range);
    const cutoffIso = getRangeCutoffIso(range);

    const data = await db.read((state) => {
      const doc = state.pdfDocuments.find(
        (d) => d.id === pdfId && d.userId === userId && d.status !== 'deleted'
      );
      if (!doc) return null;
      const allEvents = state.qrScanEvents
        .filter((e) => e.pdfDocumentId === doc.id)
        .sort((a, b) => b.scannedAt.localeCompare(a.scannedAt));
      const events = cutoffIso
        ? allEvents.filter((e) => e.scannedAt >= cutoffIso)
        : allEvents;

      const uniqueVisitors = new Set(events.map((e) => e.visitorIpHash)).size;
      const devices: Record<string, number> = {};
      const osCounts: Record<string, number> = {};
      const browserCounts: Record<string, number> = {};
      const refererCounts: Record<string, number> = {};
      for (const ev of events) {
        devices[ev.deviceType] = (devices[ev.deviceType] || 0) + 1;
        osCounts[ev.osFamily] = (osCounts[ev.osFamily] || 0) + 1;
        browserCounts[ev.browserFamily] = (browserCounts[ev.browserFamily] || 0) + 1;
        if (ev.refererHost) {
          refererCounts[ev.refererHost] = (refererCounts[ev.refererHost] || 0) + 1;
        }
      }

      const earliest = events.length > 0 ? events[events.length - 1].scannedAt : null;
      const dayKeys = buildUtcDayKeys(range, earliest);
      const dayBuckets = new Map<string, { date: string; scans: number }>();
      for (const key of dayKeys) {
        dayBuckets.set(key, { date: key, scans: 0 });
      }
      for (const ev of events) {
        const b = dayBuckets.get(toUtcDayKey(ev.scannedAt));
        if (b) b.scans += 1;
      }

      return {
        range,
        totalScans: events.length,
        uniqueVisitors,
        devices,
        osCounts,
        browserCounts,
        refererCounts,
        timeSeries: Array.from(dayBuckets.values()),
        peakHours: buildPeakHours(events.map((e) => e.scannedAt)),
        recentEvents: events.slice(0, 40).map((e) => ({
          id: e.id,
          deviceType: e.deviceType,
          osFamily: e.osFamily,
          browserFamily: e.browserFamily,
          refererHost: e.refererHost,
          scannedAt: e.scannedAt,
        })),
      };
    });

    if (!data) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Document not found' });
    }
    res.json(data);
  });

  // --------------------------------------------------------------------------
  // PUBLIC Dynamic QR Resolver (/d/:token)
  // NOTE: Intentionally independent of owner's subscription expiration!
  // --------------------------------------------------------------------------
  async function serveDocumentStream(req: Request, res: Response, doc: PdfDocumentRecord) {
    try {
      const exists = await localStorageAdapter.exists(doc.storageKey);
      if (!exists) {
        return res
          .status(404)
          .send('Document file missing from storage. Re-upload this PDF from your dashboard to restore the link.');
      }

      await db.withTransaction((state) => {
        const qr = state.qrCodes.find((q) => q.pdfDocumentId === doc.id);
        const nowIso = new Date().toISOString();
        const ua = parseUserAgent(req.get('user-agent') || '');
        const referer = req.get('referer');
        let refererHost: string | null = null;
        if (referer) {
          try {
            refererHost = new URL(referer).hostname;
          } catch {
            refererHost = null;
          }
        }
        if (qr) {
          qr.totalScans += 1;
          qr.lastScannedAt = nowIso;
          state.qrScanEvents.push({
            id: db.nextId('qrScanEvents'),
            qrCodeId: qr.id,
            pdfDocumentId: doc.id,
            visitorIpHash: hashIp(getClientIp(req)),
            deviceType: ua.deviceType,
            osFamily: ua.osFamily,
            browserFamily: ua.browserFamily,
            refererHost,
            scannedAt: nowIso,
          });
        }
      });

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        formatContentDisposition('inline', doc.originalFilename)
      );
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', 'sandbox');
      res.setHeader('Cache-Control', 'no-store, max-age=0');

      const stream = localStorageAdapter.getStream(doc.storageKey);
      stream.pipe(res);
    } catch (err) {
      console.error('QR resolve stream error:', err);
      res.status(500).send('Unable to deliver document.');
    }
  }

  function renderUnlockPage(token: string, title: string, errorMessage?: string): string {
    const safeTitle = escapeHtml(title);
    const safeErr = errorMessage ? `<p class="err">${escapeHtml(errorMessage)}</p>` : '';
    return `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>MRF-QR · مستند محمي بكلمة مرور</title>
  <style>
    body{font-family:system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px}
    .card{background:#fff;border:1px solid #e2e8f0;border-radius:10px;max-width:400px;width:100%;padding:24px}
    h1{font-size:18px;margin:0 0 6px}
    p{font-size:13px;color:#475569;margin:0 0 16px}
    .err{color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;padding:8px 10px;border-radius:6px;margin-bottom:12px}
    input{width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #cbd5e1;border-radius:6px;font-size:14px;margin-bottom:12px}
    button{width:100%;padding:10px 14px;background:#0f172a;color:#fff;border:0;border-radius:6px;font-size:14px;font-weight:600;cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <h1>${safeTitle}</h1>
    <p>هذا المستند محمي بكلمة مرور. أدخل كلمة المرور لفتح ملف PDF.<br>This document is password-protected.</p>
    ${safeErr}
    <form method="POST" action="/d/${encodeURIComponent(token)}/unlock">
      <input type="password" name="password" placeholder="كلمة المرور / Password" required autofocus />
      <button type="submit">فتح المستند / Unlock PDF</button>
    </form>
  </div>
</body>
</html>`;
  }

  app.get('/d/:token', async (req, res) => {
    const token = req.params.token;
    const ipHash = hashIp(getClientIp(req));

    const lookup = await db.withTransaction((state) => {
      const doc = state.pdfDocuments.find((d) => d.documentToken === token);
      if (!doc || doc.status !== 'active') {
        const rl = checkAndIncrementRateLimit(state, `qr404:${ipHash}`, 30, 60 * 1000, 5 * 60 * 1000);
        return { found: false as const, rateLimited: !rl.allowed };
      }
      const qr = state.qrCodes.find((q) => q.pdfDocumentId === doc.id);
      if (!qr || !qr.isActive) {
        return { found: false as const, rateLimited: false };
      }
      return { found: true as const, doc };
    });

    if (!lookup.found) {
      if (lookup.rateLimited) {
        return res.status(429).send('Too many invalid document requests.');
      }
      return res.status(404).send(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>MRF-QR</title></head><body style="font-family:system-ui;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#f8fafc;color:#0f172a;"><div style="text-align:center"><h2>المستند غير متاح / Document Not Available</h2><p style="color:#64748b">الرابط غير صحيح أو تم إيقافه من قِبل المالك.</p></div></body></html>`);
    }

    const doc = lookup.doc;
    if (isSocialCrawlerUserAgent(req.get('user-agent') || '')) {
      const baseUrl = buildPublicBaseUrl(req);
      const canonicalUrl = `${baseUrl}/d/${encodeURIComponent(doc.documentToken)}`;
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(
        renderCrawlerPreviewHtml({
          title: `${doc.title} — MRF-QR`,
          description: doc.isPasswordProtected
            ? 'Password-protected PDF document shared via MRF-QR.'
            : `View or download ${doc.originalFilename} via MRF-QR dynamic QR link.`,
          canonicalUrl,
          ogType: 'article',
          siteName: 'MRF-QR',
          jsonLd: {
            '@context': 'https://schema.org',
            '@type': 'DigitalDocument',
            name: doc.title,
            url: canonicalUrl,
            encodingFormat: 'application/pdf',
          },
        })
      );
    }

    if (doc.isPasswordProtected && doc.accessPasswordHash) {
      const unlockSig = typeof req.query.unlock === 'string' ? req.query.unlock : '';
      const exp = Number(req.query.exp || 0);
      if (unlockSig && exp > Date.now()) {
        const expected = signValue(`unlock:${doc.documentToken}:${exp}`);
        const a = Buffer.from(unlockSig);
        const b = Buffer.from(expected);
        if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
          return serveDocumentStream(req, res, doc);
        }
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.status(200).send(renderUnlockPage(doc.documentToken, doc.title));
    }

    return serveDocumentStream(req, res, doc);
  });

  app.post('/d/:token/unlock', async (req, res) => {
    const token = req.params.token;
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const doc = await db.read((state) =>
      state.pdfDocuments.find((d) => d.documentToken === token && d.status === 'active')
    );
    if (!doc || !doc.isPasswordProtected || !doc.accessPasswordHash) {
      return res.status(404).send('Document not found');
    }
    if (!verifyPassword(password, doc.accessPasswordHash)) {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res
        .status(401)
        .send(renderUnlockPage(doc.documentToken, doc.title, 'كلمة المرور غير صحيحة / Incorrect password'));
    }
    const exp = Date.now() + 60 * 1000;
    const sig = signValue(`unlock:${doc.documentToken}:${exp}`);
    return res.redirect(303, `/d/${encodeURIComponent(doc.documentToken)}?unlock=${sig}&exp=${exp}`);
  });

  // --------------------------------------------------------------------------
  // Wallet, Ledger, Serial Activation & Preview Checkout
  // --------------------------------------------------------------------------
  app.get('/api/wallet', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const data = await db.withTransaction((state) => {
      const summary = serializeUserSummary(state, userId);
      const transactions = state.creditTransactions
        .filter((t) => t.userId === userId)
        .slice(0, 50);
      const activations = state.serialActivations
        .filter((a) => a.userId === userId)
        .sort((a, b) => b.activatedAt.localeCompare(a.activatedAt))
        .map((a) => {
          const serial = state.serialNumbers.find((s) => s.id === a.serialId);
          return {
            ...a,
            maskedHint: serial?.maskedHint || 'MRFQ-••••',
            serialType: serial?.serialType || 'custom',
          };
        });
      const orders = state.orders
        .filter((o) => o.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return {
        ...summary,
        transactions,
        activations,
        orders,
      };
    });
    res.json(data);
  });

  app.post('/api/serials/redeem', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const rawCode = typeof req.body?.code === 'string' ? req.body.code : '';
    const normalized = normalizeSerialInput(rawCode);
    const ipHash = hashIp(getClientIp(req));

    if (normalized.length < 12) {
      return res.status(400).json({ error: 'INVALID_SERIAL_FORMAT', message: 'Invalid serial code format' });
    }

    const serialHash = hashSerialCode(normalized);

    try {
      const outcome = await db.withTransaction((state) => {
        const rlUser = checkAndIncrementRateLimit(
          state,
          `serial_user:${userId}`,
          5,
          15 * 60 * 1000,
          15 * 60 * 1000
        );
        const rlIp = checkAndIncrementRateLimit(
          state,
          `serial_ip:${ipHash}`,
          10,
          15 * 60 * 1000,
          15 * 60 * 1000
        );
        if (!rlUser.allowed || !rlIp.allowed) {
          throw new Error('RATE_LIMITED');
        }

        const serial = state.serialNumbers.find((s) => s.serialHash === serialHash);
        if (!serial) {
          throw new Error('SERIAL_NOT_FOUND');
        }
        if (serial.status === 'revoked') {
          throw new Error('SERIAL_REVOKED');
        }
        if (serial.status === 'redeemed' || state.serialActivations.some((a) => a.serialId === serial.id)) {
          throw new Error('SERIAL_ALREADY_USED');
        }
        const now = new Date();
        const nowIso = now.toISOString();
        if (serial.expiresAt && serial.expiresAt <= nowIso) {
          serial.status = 'expired';
          throw new Error('SERIAL_EXPIRED');
        }

        const wallet = state.creditWallets.find((w) => w.userId === userId);
        if (!wallet) throw new Error('WALLET_MISSING');

        let grantedSubscriptionId: number | null = null;
        let grantedCredits = 0;

        if (serial.serialType === 'credit_package') {
          const pkg = state.creditPackages.find((p) => p.id === serial.targetPackageId);
          const creditsToAdd = pkg ? pkg.creditsAmount : serial.customCredits || 0;
          if (creditsToAdd <= 0) throw new Error('SERIAL_MISCONFIGURED');
          wallet.purchasedCreditsBalance += creditsToAdd;
          wallet.version += 1;
          wallet.updatedAt = nowIso;
          grantedCredits = creditsToAdd;

          state.creditTransactions.unshift({
            id: db.nextId('creditTransactions'),
            userId,
            walletBucket: 'purchased',
            transactionType: 'serial_grant',
            amountDelta: creditsToAdd,
            balanceAfter: wallet.purchasedCreditsBalance,
            referenceType: 'serial_number',
            referenceId: serial.id,
            idempotencyKey: `serial_redeem_pkg_${serial.id}`,
            note: `Redeemed serial ${serial.maskedHint}`,
            createdAt: nowIso,
          });
        } else {
          // Subscription / Promotional / Custom serial
          const plan =
            state.subscriptionPlans.find((p) => p.id === serial.targetPlanId) ||
            state.subscriptionPlans[0];
          const durationDays =
            serial.customDurationDays ||
            (serial.serialType === 'annual_subscription' ? 365 : plan.durationDays);
          const creditsToGrant =
            serial.customCredits !== null && serial.customCredits !== undefined
              ? serial.customCredits
              : plan.creditsPerCycle;

          // Mark previous active subscriptions as superseded/expired on cycle replacement or extend
          syncUserSubscriptions(state, userId);
          for (const existing of state.subscriptions) {
            if (existing.userId === userId && existing.status === 'active') {
              existing.status = 'expired';
            }
          }

          const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();
          const subId = db.nextId('subscriptions');
          state.subscriptions.push({
            id: subId,
            userId,
            planId: plan.id,
            status: 'active',
            sourceType: 'serial',
            sourceReferenceId: serial.id,
            startsAt: nowIso,
            endsAt,
            autoRenew: false,
            createdAt: nowIso,
          });
          grantedSubscriptionId = subId;

          if (creditsToGrant > 0) {
            wallet.subscriptionCreditsBalance = creditsToGrant;
            wallet.version += 1;
            wallet.updatedAt = nowIso;
            grantedCredits = creditsToGrant;
            state.creditTransactions.unshift({
              id: db.nextId('creditTransactions'),
              userId,
              walletBucket: 'subscription',
              transactionType: 'serial_grant',
              amountDelta: creditsToGrant,
              balanceAfter: wallet.subscriptionCreditsBalance,
              referenceType: 'serial_number',
              referenceId: serial.id,
              idempotencyKey: `serial_redeem_sub_${serial.id}`,
              note: `Subscription serial ${serial.maskedHint} (${plan.code})`,
              createdAt: nowIso,
            });
          }
        }

        serial.status = 'redeemed';
        const activationId = db.nextId('serialActivations');
        state.serialActivations.push({
          id: activationId,
          serialId: serial.id,
          userId,
          grantedSubscriptionId,
          grantedCredits,
          ipAddressHash: ipHash,
          activatedAt: nowIso,
        });

        resetRateLimit(state, `serial_user:${userId}`);
        writeAuditLog(state, 'user', userId, 'serial.redeemed', 'serial_numbers', serial.id, {
          maskedHint: serial.maskedHint,
          grantedCredits,
          grantedSubscriptionId,
        });

        return {
          grantedCredits,
          grantedSubscriptionId,
          summary: serializeUserSummary(state, userId),
        };
      });

      res.json({ ok: true, ...outcome });
    } catch (err) {
      if (err instanceof Error) {
        const map: Record<string, [number, string]> = {
          RATE_LIMITED: [429, 'Too many invalid serial attempts. Please wait 15 minutes.'],
          SERIAL_NOT_FOUND: [404, 'Serial number not recognized.'],
          SERIAL_REVOKED: [403, 'This serial number has been revoked by an administrator.'],
          SERIAL_ALREADY_USED: [409, 'This serial number has already been redeemed.'],
          SERIAL_EXPIRED: [410, 'This serial number has expired.'],
        };
        const found = map[err.message];
        if (found) {
          return res.status(found[0]).json({ error: err.message, message: found[1] });
        }
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Serial activation failed' });
    }
  });

  // Customer Serial Order Requests (Request in-app + Merchant QR / WhatsApp fulfillment)
  app.get('/api/serial-orders/mine', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const orders = await db.read((state) =>
      state.serialOrderRequests
        .filter((o) => o.userId === userId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, 30)
    );
    res.json({ orders });
  });

  app.post('/api/serial-orders', requireUser, async (req: AuthenticatedRequest, res) => {
    const userId = req.authUserId!;
    const { itemType, itemId, note } = req.body ?? {};

    if (itemType !== 'plan' && itemType !== 'credit_package') {
      return res.status(400).json({ error: 'INVALID_ITEM_TYPE', message: 'Invalid item type' });
    }
    const targetId = Number(itemId);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ error: 'INVALID_ITEM', message: 'Please select a valid plan or package' });
    }
    const cleanNote = typeof note === 'string' ? note.trim().slice(0, 300) : '';

    try {
      const order = await db.withTransaction((state) => {
        const rl = checkAndIncrementRateLimit(
          state,
          `serial_order_req:${userId}`,
          10,
          15 * 60 * 1000,
          15 * 60 * 1000
        );
        if (!rl.allowed) {
          throw new Error('RATE_LIMITED');
        }

        let itemCode = '';
        let itemTitleAr = '';
        let itemTitleEn = '';
        let amountCents = 0;
        let currency = 'USD';

        if (itemType === 'plan') {
          const plan = state.subscriptionPlans.find((p) => p.id === targetId && p.isActive);
          if (!plan) throw new Error('ITEM_NOT_FOUND');
          itemCode = plan.code;
          itemTitleAr = plan.nameAr;
          itemTitleEn = plan.nameEn;
          amountCents = plan.priceCents;
          currency = plan.currency;
        } else {
          const pkg = state.creditPackages.find((p) => p.id === targetId && p.isActive);
          if (!pkg) throw new Error('ITEM_NOT_FOUND');
          itemCode = pkg.code;
          itemTitleAr = pkg.nameAr;
          itemTitleEn = pkg.nameEn;
          amountCents = pkg.priceCents;
          currency = pkg.currency;
        }

        const now = new Date();
        const nowIso = now.toISOString();
        const id = db.nextId('serialOrderRequests');
        const orderCode = `REQ-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(id).padStart(3, '0')}`;

        const record = {
          id,
          orderCode,
          userId,
          itemType: itemType as 'plan' | 'credit_package',
          itemId: targetId,
          itemCode,
          itemTitleAr,
          itemTitleEn,
          amountCents,
          currency,
          note: cleanNote,
          status: 'pending' as const,
          fulfillmentMode: null,
          issuedSerialId: null,
          issuedSerialHint: null,
          adminNote: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        state.serialOrderRequests.push(record);

        writeAuditLog(state, 'user', userId, 'serial_order.created', 'serial_order_requests', id, {
          orderCode,
          itemType,
          itemCode,
        });
        return record;
      });

      res.status(201).json({ ok: true, order });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'RATE_LIMITED') {
          return res
            .status(429)
            .json({ error: 'RATE_LIMITED', message: 'Too many serial requests. Please wait a few minutes.' });
        }
        if (err.message === 'ITEM_NOT_FOUND') {
          return res.status(404).json({ error: 'ITEM_NOT_FOUND', message: 'Selected plan or package is unavailable' });
        }
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to create serial order request' });
    }
  });


  // --------------------------------------------------------------------------
  // ADMIN PORTAL (Isolated Admin Session + One-Time Claim / Env Passcode)
  // --------------------------------------------------------------------------
  app.get('/api/admin/status', async (_req, res) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    const claimed = await db.read((state) => Boolean(state.adminConfig.claimedPasscodeHash));
    res.json({
      configured: Boolean(envPass) || claimed,
      mode: envPass ? 'env' : claimed ? 'claimed' : 'unclaimed',
    });
  });

  app.post('/api/admin/claim', async (req, res) => {
    const envPass = process.env.ADMIN_PASSCODE?.trim();
    if (envPass) {
      return res.status(409).json({
        error: 'ENV_CONFIGURED',
        message: 'Admin passcode is configured via environment secret.',
      });
    }
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || passcode.length < 8) {
      return res.status(400).json({
        error: 'WEAK_PASSCODE',
        message: 'Admin passcode must be at least 8 characters.',
      });
    }

    try {
      await db.withTransaction((state) => {
        if (state.adminConfig.claimedPasscodeHash) {
          throw new Error('ALREADY_CLAIMED');
        }
        state.adminConfig.claimedPasscodeHash = hashPassword(passcode);
        state.adminConfig.claimedAt = new Date().toISOString();
        writeAuditLog(state, 'admin', null, 'admin.passcode_claimed', 'admin_config', 1);
      });
      const token = createSession('admin');
      setSessionCookie(res, req, ADMIN_SESSION_COOKIE, token);
      res.status(201).json({ ok: true, token });
    } catch (err) {
      if (err instanceof Error && err.message === 'ALREADY_CLAIMED') {
        return res.status(409).json({ error: 'ALREADY_CLAIMED', message: 'Admin passcode already claimed.' });
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to claim admin access' });
    }
  });

  app.post('/api/admin/login', async (req, res) => {
    const { passcode } = req.body ?? {};
    if (typeof passcode !== 'string' || !passcode) {
      return res.status(400).json({ error: 'INVALID_PASSCODE', message: 'Passcode required' });
    }
    const ipHash = hashIp(getClientIp(req));
    const rl = await db.withTransaction((state) =>
      checkAndIncrementRateLimit(state, `admin_login:${ipHash}`, 8, 15 * 60 * 1000, 15 * 60 * 1000)
    );
    if (!rl.allowed) {
      return res.status(429).json({ error: 'RATE_LIMITED', message: 'Too many admin login attempts' });
    }

    const envPass = process.env.ADMIN_PASSCODE?.trim();
    let valid = false;
    if (envPass) {
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPass);
      valid = a.length === b.length && crypto.timingSafeEqual(a, b);
    } else {
      const hash = await db.read((state) => state.adminConfig.claimedPasscodeHash);
      if (!hash) {
        return res.status(409).json({ error: 'UNCLAIMED', message: 'Admin passcode not yet claimed' });
      }
      valid = verifyPassword(passcode, hash);
    }

    if (!valid) {
      return res.status(401).json({ error: 'INVALID_PASSCODE', message: 'Incorrect admin passcode' });
    }
    await db.withTransaction((state) => {
      resetRateLimit(state, `admin_login:${ipHash}`);
      writeAuditLog(state, 'admin', null, 'admin.login', null, null);
    });
    const token = createSession('admin');
    setSessionCookie(res, req, ADMIN_SESSION_COOKIE, token);
    res.json({ ok: true, token });
  });

  app.get('/api/admin/me', requireAdmin, (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/admin/logout', (req: AuthenticatedRequest, res) => {
    const bearer = getBearerToken(req);
    const cookie = getCookieValue(req, ADMIN_SESSION_COOKIE);
    if (!bearer && cookie && !isCsrfSafeForCookieMutation(req)) {
      return res.status(403).json({ error: 'CSRF_REJECTED', message: 'Request origin check failed' });
    }
    if (bearer) sessions.delete(bearer);
    if (cookie) sessions.delete(cookie);
    clearSessionCookie(res, req, ADMIN_SESSION_COOKIE);
    res.json({ ok: true });
  });

  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const data = await db.withTransaction((state) => {
      for (const u of state.users) {
        syncUserSubscriptions(state, u.id);
      }
      const activeDocs = state.pdfDocuments.filter((d) => d.status !== 'deleted');
      const totalScans = state.qrCodes.reduce((sum, q) => sum + q.totalScans, 0);
      const revenueByCurrency = { USD: 0, IQD: 0 };
      for (const o of state.orders) {
        if (o.status !== 'paid') continue;
        if (String(o.currency || 'USD').toUpperCase() === 'IQD') {
          revenueByCurrency.IQD += o.amountCents;
        } else {
          revenueByCurrency.USD += o.amountCents;
        }
      }
      const revenueCents = revenueByCurrency.USD;

      return {
        kpis: {
          totalUsers: state.users.length,
          activeSubscriptions: state.subscriptions.filter((s) => s.status === 'active').length,
          totalDocuments: activeDocs.length,
          totalScans,
          unusedSerials: state.serialNumbers.filter((s) => s.status === 'unused').length,
          redeemedSerials: state.serialNumbers.filter((s) => s.status === 'redeemed').length,
          revenueCents,
          revenueByCurrency,
        },
        storageProviders: state.storageProviders,
        hostingerStorage: getHostingerStorageStatus(),
        otpiqConfigured: isOtpiqConfigured(),
        otpProviderEffective: resolveOtpProvider(state.salesSettings.otpProvider),
        salesSettings: state.salesSettings,
        plans: state.subscriptionPlans.sort((a, b) => a.sortOrder - b.sortOrder),
        packages: state.creditPackages.sort((a, b) => a.sortOrder - b.sortOrder),
        serialOrders: state.serialOrderRequests
          .slice()
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 100)
          .map((ord) => {
            const u = state.users.find((usr) => usr.id === ord.userId);
            const prof = state.userProfiles.find((p) => p.userId === ord.userId);
            const bio = state.bioProfiles.find((bp) => bp.userId === ord.userId);
            return {
              ...ord,
              userEmail: u?.email || '',
              userFullName: prof?.fullName || '',
              userPhoneNumber: prof?.phoneNumber || null,
              userBioHandle: bio?.handle || null,
            };
          }),
        users: state.users.map((u) => {
          const profile = state.userProfiles.find((p) => p.userId === u.id);
          const bio = state.bioProfiles.find((bp) => bp.userId === u.id);
          const wallet = state.creditWallets.find((w) => w.userId === u.id);
          const activeSub = getActiveSubscription(state, u.id);
          const latestSub = state.subscriptions
            .filter((s) => s.userId === u.id)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;
          const docCount = state.pdfDocuments.filter(
            (d) => d.userId === u.id && d.status !== 'deleted'
          ).length;
          const hasActivatedSerial = state.serialActivations.some((a) => a.userId === u.id);
          return {
            id: u.id,
            email: u.email,
            fullName: profile?.fullName || '',
            phoneNumber: profile?.phoneNumber || null,
            phoneVerifiedAt: profile?.phoneVerifiedAt || null,
            bioHandle: bio?.handle || null,
            bioIsPublished: Boolean(bio?.isPublished),
            preferredLocale: profile?.preferredLocale || 'ar',
            status: u.status,
            hasActivatedSerial,
            wallet,
            activePlanCode: activeSub?.plan.code || null,
            latestSubscriptionStatus: latestSub?.status || 'none',
            latestSubscriptionEndsAt: latestSub?.endsAt || null,
            docCount,
            createdAt: u.createdAt,
          };
        }),
        serialBatches: state.serialBatches.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
        serials: state.serialNumbers
          .slice()
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 150)
          .map((s) => {
            const activation = state.serialActivations.find((a) => a.serialId === s.id);
            const activatedBy = activation
              ? state.users.find((u) => u.id === activation.userId)?.email || null
              : null;
            return {
              ...s,
              serialHash: undefined,
              activatedBy,
              activatedAt: activation?.activatedAt || null,
            };
          }),
        auditLogs: state.auditLogs.slice(0, 80),
      };
    });
    res.json(data);
  });

  app.patch('/api/admin/sales-settings', requireAdmin, async (req, res) => {
    const {
      whatsappNumber,
      telegramHandle,
      paymentInstructionsAr,
      paymentInstructionsEn,
      merchantQrLabelAr,
      merchantQrLabelEn,
      landingTheme,
      otpProvider,
      requirePhoneOtpOnRegister,
    } = req.body ?? {};
    const cleanPhone =
      typeof whatsappNumber === 'string'
        ? whatsappNumber.replace(/[^0-9+\-\s()]/g, '').trim().slice(0, 24)
        : '';
    const cleanTelegram =
      typeof telegramHandle === 'string'
        ? telegramHandle
            .trim()
            .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
            .replace(/^@+/, '')
            .replace(/[^a-zA-Z0-9_]/g, '')
            .slice(0, 64)
        : '';

    const updated = await db.withTransaction((state) => {
      if (typeof whatsappNumber === 'string') state.salesSettings.whatsappNumber = cleanPhone;
      if (typeof telegramHandle === 'string') state.salesSettings.telegramHandle = cleanTelegram;
      if (typeof paymentInstructionsAr === 'string') {
        state.salesSettings.paymentInstructionsAr = paymentInstructionsAr.trim().slice(0, 600);
      }
      if (typeof paymentInstructionsEn === 'string') {
        state.salesSettings.paymentInstructionsEn = paymentInstructionsEn.trim().slice(0, 600);
      }
      if (typeof merchantQrLabelAr === 'string') {
        state.salesSettings.merchantQrLabelAr = merchantQrLabelAr.trim().slice(0, 160);
      }
      if (typeof merchantQrLabelEn === 'string') {
        state.salesSettings.merchantQrLabelEn = merchantQrLabelEn.trim().slice(0, 160);
      }
      if (landingTheme === 'obsidian_gold' || landingTheme === 'classic_light') {
        state.salesSettings.landingTheme = landingTheme;
      }
      if (otpProvider === 'whatsapp-sms' || otpProvider === 'whatsapp' || otpProvider === 'sms') {
        state.salesSettings.otpProvider = otpProvider;
      }
      if (typeof requirePhoneOtpOnRegister === 'boolean') {
        state.salesSettings.requirePhoneOtpOnRegister = requirePhoneOtpOnRegister;
      }
      state.salesSettings.updatedAt = new Date().toISOString();
      writeAuditLog(state, 'admin', null, 'sales_settings.updated', 'sales_settings', 1, {
        whatsappNumber: state.salesSettings.whatsappNumber,
        hasMerchantQr: Boolean(state.salesSettings.merchantQrImageUrl),
        landingTheme: state.salesSettings.landingTheme,
        otpProvider: state.salesSettings.otpProvider,
        requirePhoneOtpOnRegister: state.salesSettings.requirePhoneOtpOnRegister,
      });
      return state.salesSettings;
    });

    res.json({ ok: true, salesSettings: updated });
  });

  app.post(
    '/api/admin/sales-settings/merchant-qr',
    requireAdmin,
    merchantQrUpload.single('qrImage'),
    async (req, res) => {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'NO_FILE', message: 'Please attach a QR code image.' });
      }
      const check = validateImageBuffer(file.buffer);
      if (!check.valid || !check.ext) {
        return res.status(400).json({
          error: 'INVALID_IMAGE',
          message: check.reason || 'Unsupported image format. Upload PNG, JPG, or WebP.',
        });
      }

      const storageKey = generateMerchantQrStorageKey(check.ext);
      await localStorageAdapter.putBuffer(storageKey, file.buffer);
      const filename = storageKey.replace(/^merchant_qr\//, '');
      const publicUrl = `/api/public/sales/merchant-qr/${filename}?v=${Date.now()}`;

      let oldKey: string | null = null;
      const salesSettings = await db.withTransaction((state) => {
        oldKey = extractLocalMerchantQrStorageKey(state.salesSettings.merchantQrImageUrl);
        state.salesSettings.merchantQrImageUrl = publicUrl;
        state.salesSettings.updatedAt = new Date().toISOString();
        writeAuditLog(state, 'admin', null, 'sales_settings.merchant_qr_uploaded', 'sales_settings', 1);
        return state.salesSettings;
      });

      if (oldKey && oldKey !== storageKey) {
        await localStorageAdapter.delete(oldKey).catch(() => {});
      }

      res.json({ ok: true, merchantQrImageUrl: publicUrl, salesSettings });
    }
  );

  app.delete('/api/admin/sales-settings/merchant-qr', requireAdmin, async (_req, res) => {
    let oldKey: string | null = null;
    const salesSettings = await db.withTransaction((state) => {
      oldKey = extractLocalMerchantQrStorageKey(state.salesSettings.merchantQrImageUrl);
      state.salesSettings.merchantQrImageUrl = null;
      state.salesSettings.updatedAt = new Date().toISOString();
      writeAuditLog(state, 'admin', null, 'sales_settings.merchant_qr_removed', 'sales_settings', 1);
      return state.salesSettings;
    });

    if (oldKey) {
      await localStorageAdapter.delete(oldKey).catch(() => {});
    }

    res.json({ ok: true, salesSettings });
  });

  app.post('/api/admin/serial-orders/:id/fulfill', requireAdmin, async (req, res) => {
    const orderId = Number(req.params.id);
    const mode: 'issue_code' | 'activate_directly' =
      req.body?.mode === 'activate_directly' ? 'activate_directly' : 'issue_code';
    const adminNote =
      typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 240) : null;

    try {
      const outcome = await db.withTransaction((state) => {
        const ord = state.serialOrderRequests.find((o) => o.id === orderId);
        if (!ord) throw new Error('ORDER_NOT_FOUND');
        if (ord.status !== 'pending') throw new Error('ORDER_NOT_PENDING');

        const user = state.users.find((u) => u.id === ord.userId);
        const wallet = state.creditWallets.find((w) => w.userId === ord.userId);
        if (!user || !wallet) throw new Error('USER_NOT_FOUND');

        const now = new Date();
        const nowIso = now.toISOString();

        // Generate unique HMAC-hashed serial
        let code = generateSerialCode();
        let hash = hashSerialCode(code);
        while (state.serialNumbers.some((s) => s.serialHash === hash)) {
          code = generateSerialCode();
          hash = hashSerialCode(code);
        }
        const maskedHint = maskSerialCode(code);
        const serialId = db.nextId('serialNumbers');

        let serialType: SerialType = 'monthly_subscription';
        let targetPlanId: number | null = null;
        let targetPackageId: number | null = null;

        if (ord.itemType === 'credit_package') {
          serialType = 'credit_package';
          targetPackageId = ord.itemId;
        } else {
          const plan =
            state.subscriptionPlans.find((p) => p.id === ord.itemId) || state.subscriptionPlans[0];
          serialType = plan.billingInterval === 'annual' ? 'annual_subscription' : 'monthly_subscription';
          targetPlanId = plan.id;
        }

        const serialRecord = {
          id: serialId,
          batchId: null,
          serialHash: hash,
          maskedHint,
          serialType,
          targetPlanId,
          targetPackageId,
          customCredits: null,
          customDurationDays: null,
          status: 'unused' as 'unused' | 'redeemed',
          expiresAt: null,
          revokedAt: null,
          revocationReason: null,
          createdAt: nowIso,
        };
        state.serialNumbers.push(serialRecord);

        if (mode === 'activate_directly') {
          let grantedSubscriptionId: number | null = null;
          let grantedCredits = 0;

          if (serialType === 'credit_package') {
            const pkg = state.creditPackages.find((p) => p.id === targetPackageId);
            const creditsToAdd = pkg ? pkg.creditsAmount : 0;
            if (creditsToAdd <= 0) throw new Error('ITEM_INVALID');
            wallet.purchasedCreditsBalance += creditsToAdd;
            wallet.version += 1;
            wallet.updatedAt = nowIso;
            grantedCredits = creditsToAdd;

            state.creditTransactions.unshift({
              id: db.nextId('creditTransactions'),
              userId: user.id,
              walletBucket: 'purchased',
              transactionType: 'serial_grant',
              amountDelta: creditsToAdd,
              balanceAfter: wallet.purchasedCreditsBalance,
              referenceType: 'serial_number',
              referenceId: serialId,
              idempotencyKey: `admin_order_direct_pkg_${ord.id}`,
              note: `Direct activation for ${ord.orderCode} (${maskedHint})`,
              createdAt: nowIso,
            });
          } else {
            const plan =
              state.subscriptionPlans.find((p) => p.id === targetPlanId) || state.subscriptionPlans[0];
            const durationDays = plan.durationDays || 30;
            const creditsToGrant = plan.creditsPerCycle;

            syncUserSubscriptions(state, user.id);
            for (const existing of state.subscriptions) {
              if (existing.userId === user.id && existing.status === 'active') {
                existing.status = 'expired';
              }
            }

            const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();
            const subId = db.nextId('subscriptions');
            state.subscriptions.push({
              id: subId,
              userId: user.id,
              planId: plan.id,
              status: 'active',
              sourceType: 'serial',
              sourceReferenceId: serialId,
              startsAt: nowIso,
              endsAt,
              autoRenew: false,
              createdAt: nowIso,
            });
            grantedSubscriptionId = subId;

            if (creditsToGrant > 0) {
              wallet.subscriptionCreditsBalance = creditsToGrant;
              wallet.version += 1;
              wallet.updatedAt = nowIso;
              grantedCredits = creditsToGrant;
              state.creditTransactions.unshift({
                id: db.nextId('creditTransactions'),
                userId: user.id,
                walletBucket: 'subscription',
                transactionType: 'serial_grant',
                amountDelta: creditsToGrant,
                balanceAfter: wallet.subscriptionCreditsBalance,
                referenceType: 'serial_number',
                referenceId: serialId,
                idempotencyKey: `admin_order_direct_sub_${ord.id}`,
                note: `Direct activation ${ord.orderCode} (${plan.code})`,
                createdAt: nowIso,
              });
            }
          }

          serialRecord.status = 'redeemed';
          state.serialActivations.push({
            id: db.nextId('serialActivations'),
            serialId,
            userId: user.id,
            grantedSubscriptionId,
            grantedCredits,
            ipAddressHash: 'admin_direct',
            activatedAt: nowIso,
          });
        }

        ord.status = 'fulfilled';
        ord.fulfillmentMode = mode;
        ord.issuedSerialId = serialId;
        ord.issuedSerialHint = maskedHint;
        ord.adminNote = adminNote;
        ord.updatedAt = nowIso;

        writeAuditLog(state, 'admin', null, 'serial_order.fulfilled', 'serial_order_requests', ord.id, {
          orderCode: ord.orderCode,
          mode,
          maskedHint,
        });

        return {
          order: ord,
          oneTimePlaintextSerial: mode === 'issue_code' ? code : null,
          maskedHint,
        };
      });

      res.json({ ok: true, ...outcome });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'ORDER_NOT_FOUND') {
          return res.status(404).json({ error: 'NOT_FOUND', message: 'Order request not found' });
        }
        if (err.message === 'ORDER_NOT_PENDING') {
          return res.status(409).json({ error: 'ALREADY_PROCESSED', message: 'Order was already processed' });
        }
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to fulfill serial order' });
    }
  });

  app.post('/api/admin/serial-orders/:id/cancel', requireAdmin, async (req, res) => {
    const orderId = Number(req.params.id);
    const adminNote =
      typeof req.body?.adminNote === 'string' ? req.body.adminNote.trim().slice(0, 240) : null;
    const ok = await db.withTransaction((state) => {
      const ord = state.serialOrderRequests.find((o) => o.id === orderId);
      if (!ord || ord.status !== 'pending') return false;
      ord.status = 'cancelled';
      ord.adminNote = adminNote;
      ord.updatedAt = new Date().toISOString();
      writeAuditLog(state, 'admin', null, 'serial_order.cancelled', 'serial_order_requests', ord.id, {
        orderCode: ord.orderCode,
      });
      return true;
    });
    if (!ok) {
      return res.status(400).json({ error: 'CANNOT_CANCEL', message: 'Only pending requests can be cancelled' });
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/serials/generate', requireAdmin, async (req, res) => {
    const {
      serialType,
      quantity,
      label,
      targetPlanId,
      targetPackageId,
      customCredits,
      customDurationDays,
      expiresAt,
    } = req.body ?? {};

    const validTypes: SerialType[] = [
      'monthly_subscription',
      'annual_subscription',
      'credit_package',
      'promotional',
      'custom',
    ];
    if (!validTypes.includes(serialType)) {
      return res.status(400).json({ error: 'INVALID_TYPE', message: 'Invalid serial type' });
    }
    const qty = Math.min(100, Math.max(1, Number(quantity) || 1));
    const cleanLabel =
      typeof label === 'string' && label.trim() ? label.trim().slice(0, 120) : `Batch ${serialType}`;

    const generatedPlaintext: { id: number; code: string; maskedHint: string }[] = [];

    const batch = await db.withTransaction((state) => {
      const now = new Date();
      const nowIso = now.toISOString();
      const batchId = db.nextId('serialBatches');
      const batchCode = `BATCH-${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}-${String(batchId).padStart(3, '0')}`;

      const batchRecord = {
        id: batchId,
        batchCode,
        serialType: serialType as SerialType,
        quantity: qty,
        label: cleanLabel,
        createdAt: nowIso,
      };
      state.serialBatches.push(batchRecord);

      for (let i = 0; i < qty; i++) {
        let code = generateSerialCode();
        let hash = hashSerialCode(code);
        while (state.serialNumbers.some((s) => s.serialHash === hash)) {
          code = generateSerialCode();
          hash = hashSerialCode(code);
        }
        const maskedHint = maskSerialCode(code);
        const serialId = db.nextId('serialNumbers');

        state.serialNumbers.push({
          id: serialId,
          batchId,
          serialHash: hash,
          maskedHint,
          serialType: serialType as SerialType,
          targetPlanId: targetPlanId ? Number(targetPlanId) : null,
          targetPackageId: targetPackageId ? Number(targetPackageId) : null,
          customCredits:
            customCredits !== undefined && customCredits !== null && customCredits !== ''
              ? Math.max(0, Number(customCredits))
              : null,
          customDurationDays:
            customDurationDays !== undefined && customDurationDays !== null && customDurationDays !== ''
              ? Math.max(1, Number(customDurationDays))
              : null,
          status: 'unused',
          expiresAt: typeof expiresAt === 'string' && expiresAt.trim() ? new Date(expiresAt).toISOString() : null,
          revokedAt: null,
          revocationReason: null,
          createdAt: nowIso,
        });

        // Plaintext returned ONCE to admin response; never written to DB or audit_logs
        generatedPlaintext.push({ id: serialId, code, maskedHint });
      }

      writeAuditLog(state, 'admin', null, 'serial.batch_generated', 'serial_batches', batchId, {
        batchCode,
        serialType,
        quantity: qty,
      });

      return batchRecord;
    });

    res.status(201).json({
      ok: true,
      batch,
      oneTimePlaintextSerials: generatedPlaintext,
    });
  });

  app.post('/api/admin/serials/:id/revoke', requireAdmin, async (req, res) => {
    const serialId = Number(req.params.id);
    const reason =
      typeof req.body?.reason === 'string' && req.body.reason.trim()
        ? req.body.reason.trim().slice(0, 200)
        : 'Administrative revocation';

    const ok = await db.withTransaction((state) => {
      const serial = state.serialNumbers.find((s) => s.id === serialId);
      if (!serial || serial.status !== 'unused') return false;
      serial.status = 'revoked';
      serial.revokedAt = new Date().toISOString();
      serial.revocationReason = reason;
      writeAuditLog(state, 'admin', null, 'serial.revoked', 'serial_numbers', serial.id, {
        maskedHint: serial.maskedHint,
        reason,
      });
      return true;
    });

    if (!ok) {
      return res.status(400).json({ error: 'CANNOT_REVOKE', message: 'Only unused serials can be revoked' });
    }
    res.json({ ok: true });
  });

  app.post('/api/admin/plans', requireAdmin, async (req, res) => {
    const {
      code,
      nameAr,
      nameEn,
      descriptionAr,
      descriptionEn,
      billingInterval,
      durationDays,
      priceCents,
      currency,
      creditsPerCycle,
      maxPdfSizeMb,
      isActive,
      sortOrder,
    } = req.body ?? {};

    const cleanCode =
      typeof code === 'string'
        ? code
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_')
            .slice(0, 40)
        : '';
    const cleanNameAr = typeof nameAr === 'string' ? nameAr.trim().slice(0, 120) : '';
    const cleanNameEn = typeof nameEn === 'string' ? nameEn.trim().slice(0, 120) : '';

    if (!cleanCode || (!cleanNameAr && !cleanNameEn)) {
      return res
        .status(400)
        .json({ error: 'INVALID_PLAN', message: 'Plan code and name are required.' });
    }

    const interval: 'monthly' | 'annual' | 'custom' =
      billingInterval === 'annual' || billingInterval === 'custom' ? billingInterval : 'monthly';
    const cleanCurrency: 'USD' | 'IQD' =
      typeof currency === 'string' && currency.trim().toUpperCase() === 'IQD' ? 'IQD' : 'USD';
    const days = Math.max(1, Math.min(3650, Math.round(Number(durationDays) || (interval === 'annual' ? 365 : 30))));
    const price = Math.max(0, Math.round(Number(priceCents) || 0));
    const credits = Math.max(0, Math.round(Number(creditsPerCycle) || 0));
    const maxMb = Math.max(1, Math.min(50, Math.round(Number(maxPdfSizeMb) || 20)));

    try {
      const created = await db.withTransaction((state) => {
        if (state.subscriptionPlans.some((p) => p.code.toLowerCase() === cleanCode)) {
          throw new Error('DUPLICATE_CODE');
        }
        const plan: SubscriptionPlanRecord = {
          id: db.nextId('subscriptionPlans'),
          code: cleanCode,
          nameAr: cleanNameAr || cleanNameEn,
          nameEn: cleanNameEn || cleanNameAr,
          descriptionAr:
            typeof descriptionAr === 'string' && descriptionAr.trim()
              ? descriptionAr.trim().slice(0, 280)
              : `${cleanNameAr || cleanNameEn} — ${credits} رصيد`,
          descriptionEn:
            typeof descriptionEn === 'string' && descriptionEn.trim()
              ? descriptionEn.trim().slice(0, 280)
              : `${cleanNameEn || cleanNameAr} — ${credits} credits`,
          billingInterval: interval,
          durationDays: days,
          priceCents: price,
          currency: cleanCurrency,
          creditsPerCycle: credits,
          maxPdfSizeMb: maxMb,
          isActive: typeof isActive === 'boolean' ? isActive : true,
          sortOrder:
            typeof sortOrder === 'number' && Number.isFinite(sortOrder)
              ? Math.round(sortOrder)
              : state.subscriptionPlans.length + 1,
        };
        state.subscriptionPlans.push(plan);
        writeAuditLog(state, 'admin', null, 'plan.created', 'subscription_plans', plan.id, {
          code: plan.code,
          priceCents: plan.priceCents,
          currency: plan.currency,
          creditsPerCycle: plan.creditsPerCycle,
        });
        return plan;
      });
      res.status(201).json({ plan: created });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_CODE') {
        return res.status(409).json({ error: 'DUPLICATE_CODE', message: 'Plan code already exists.' });
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to create plan' });
    }
  });

  app.patch('/api/admin/plans/:id', requireAdmin, async (req, res) => {
    const planId = Number(req.params.id);
    const {
      nameAr,
      nameEn,
      descriptionAr,
      descriptionEn,
      billingInterval,
      durationDays,
      priceCents,
      currency,
      creditsPerCycle,
      maxPdfSizeMb,
      isActive,
      sortOrder,
    } = req.body ?? {};
    const updated = await db.withTransaction((state) => {
      const plan = state.subscriptionPlans.find((p) => p.id === planId);
      if (!plan) return null;
      if (typeof nameAr === 'string' && nameAr.trim()) plan.nameAr = nameAr.trim().slice(0, 120);
      if (typeof nameEn === 'string' && nameEn.trim()) plan.nameEn = nameEn.trim().slice(0, 120);
      if (typeof descriptionAr === 'string') plan.descriptionAr = descriptionAr.trim().slice(0, 280);
      if (typeof descriptionEn === 'string') plan.descriptionEn = descriptionEn.trim().slice(0, 280);
      if (billingInterval === 'monthly' || billingInterval === 'annual' || billingInterval === 'custom') {
        plan.billingInterval = billingInterval;
      }
      if (typeof durationDays === 'number' && Number.isFinite(durationDays) && durationDays >= 1) {
        plan.durationDays = Math.min(3650, Math.round(durationDays));
      }
      if (typeof priceCents === 'number' && Number.isFinite(priceCents) && priceCents >= 0) {
        plan.priceCents = Math.round(priceCents);
      }
      if (typeof currency === 'string') {
        const up = currency.trim().toUpperCase();
        if (up === 'USD' || up === 'IQD') plan.currency = up;
      }
      if (typeof creditsPerCycle === 'number' && Number.isFinite(creditsPerCycle) && creditsPerCycle >= 0) {
        plan.creditsPerCycle = Math.round(creditsPerCycle);
      }
      if (typeof maxPdfSizeMb === 'number' && Number.isFinite(maxPdfSizeMb) && maxPdfSizeMb >= 1) {
        plan.maxPdfSizeMb = Math.min(50, Math.round(maxPdfSizeMb));
      }
      if (typeof isActive === 'boolean') plan.isActive = isActive;
      if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
        plan.sortOrder = Math.round(sortOrder);
      }
      writeAuditLog(state, 'admin', null, 'plan.updated', 'subscription_plans', plan.id, {
        nameEn: plan.nameEn,
        priceCents: plan.priceCents,
        currency: plan.currency,
        creditsPerCycle: plan.creditsPerCycle,
        durationDays: plan.durationDays,
        isActive: plan.isActive,
      });
      return plan;
    });
    if (!updated) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ plan: updated });
  });

  app.delete('/api/admin/plans/:id', requireAdmin, async (req, res) => {
    const planId = Number(req.params.id);
    try {
      const ok = await db.withTransaction((state) => {
        const idx = state.subscriptionPlans.findIndex((p) => p.id === planId);
        if (idx === -1) return false;
        const inUse =
          state.subscriptions.some((s) => s.planId === planId) ||
          state.serialNumbers.some((s) => s.targetPlanId === planId);
        if (inUse) throw new Error('PLAN_IN_USE');
        const [removed] = state.subscriptionPlans.splice(idx, 1);
        writeAuditLog(state, 'admin', null, 'plan.deleted', 'subscription_plans', planId, {
          code: removed.code,
        });
        return true;
      });
      if (!ok) return res.status(404).json({ error: 'NOT_FOUND' });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof Error && err.message === 'PLAN_IN_USE') {
        return res.status(409).json({
          error: 'PLAN_IN_USE',
          message: 'This plan is linked to existing subscriptions or serials. Hide it instead.',
        });
      }
      res.status(500).json({ error: 'SERVER_ERROR' });
    }
  });

  app.post('/api/admin/packages', requireAdmin, async (req, res) => {
    const { code, nameAr, nameEn, priceCents, currency, creditsAmount, isActive, sortOrder } = req.body ?? {};
    const cleanCode =
      typeof code === 'string'
        ? code
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]/g, '_')
            .slice(0, 40)
        : '';
    const cleanNameAr = typeof nameAr === 'string' ? nameAr.trim().slice(0, 120) : '';
    const cleanNameEn = typeof nameEn === 'string' ? nameEn.trim().slice(0, 120) : '';
    const cleanCurrency: 'USD' | 'IQD' =
      typeof currency === 'string' && currency.trim().toUpperCase() === 'IQD' ? 'IQD' : 'USD';
    const credits = Math.max(1, Math.round(Number(creditsAmount) || 0));
    const price = Math.max(0, Math.round(Number(priceCents) || 0));

    if (!cleanCode || (!cleanNameAr && !cleanNameEn) || credits < 1) {
      return res
        .status(400)
        .json({ error: 'INVALID_PACKAGE', message: 'Package code, name, and credits >= 1 are required.' });
    }

    try {
      const created = await db.withTransaction((state) => {
        if (state.creditPackages.some((p) => p.code.toLowerCase() === cleanCode)) {
          throw new Error('DUPLICATE_CODE');
        }
        const pkg = {
          id: db.nextId('creditPackages'),
          code: cleanCode,
          nameAr: cleanNameAr || cleanNameEn,
          nameEn: cleanNameEn || cleanNameAr,
          creditsAmount: credits,
          priceCents: price,
          currency: cleanCurrency,
          isActive: typeof isActive === 'boolean' ? isActive : true,
          sortOrder:
            typeof sortOrder === 'number' && Number.isFinite(sortOrder)
              ? Math.round(sortOrder)
              : state.creditPackages.length + 1,
        };
        state.creditPackages.push(pkg);
        writeAuditLog(state, 'admin', null, 'package.created', 'credit_packages', pkg.id, {
          code: pkg.code,
          priceCents: pkg.priceCents,
          currency: pkg.currency,
          creditsAmount: pkg.creditsAmount,
        });
        return pkg;
      });
      res.status(201).json({ package: created });
    } catch (err) {
      if (err instanceof Error && err.message === 'DUPLICATE_CODE') {
        return res.status(409).json({ error: 'DUPLICATE_CODE', message: 'Package code already exists.' });
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to create package' });
    }
  });

  app.patch('/api/admin/packages/:id', requireAdmin, async (req, res) => {
    const pkgId = Number(req.params.id);
    const { nameAr, nameEn, priceCents, currency, creditsAmount, isActive, sortOrder } = req.body ?? {};
    const updated = await db.withTransaction((state) => {
      const pkg = state.creditPackages.find((p) => p.id === pkgId);
      if (!pkg) return null;
      if (typeof nameAr === 'string' && nameAr.trim()) pkg.nameAr = nameAr.trim().slice(0, 120);
      if (typeof nameEn === 'string' && nameEn.trim()) pkg.nameEn = nameEn.trim().slice(0, 120);
      if (typeof priceCents === 'number' && Number.isFinite(priceCents) && priceCents >= 0) {
        pkg.priceCents = Math.round(priceCents);
      }
      if (typeof currency === 'string') {
        const up = currency.trim().toUpperCase();
        if (up === 'USD' || up === 'IQD') pkg.currency = up;
      }
      if (typeof creditsAmount === 'number' && Number.isFinite(creditsAmount) && creditsAmount >= 1) {
        pkg.creditsAmount = Math.round(creditsAmount);
      }
      if (typeof isActive === 'boolean') pkg.isActive = isActive;
      if (typeof sortOrder === 'number' && Number.isFinite(sortOrder)) {
        pkg.sortOrder = Math.round(sortOrder);
      }
      writeAuditLog(state, 'admin', null, 'package.updated', 'credit_packages', pkg.id, {
        nameEn: pkg.nameEn,
        priceCents: pkg.priceCents,
        currency: pkg.currency,
        creditsAmount: pkg.creditsAmount,
        isActive: pkg.isActive,
      });
      return pkg;
    });
    if (!updated) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ package: updated });
  });

  app.post('/api/admin/catalog/currency', requireAdmin, async (req, res) => {
    const rawTarget = typeof req.body?.currency === 'string' ? req.body.currency.trim().toUpperCase() : '';
    if (rawTarget !== 'USD' && rawTarget !== 'IQD') {
      return res.status(400).json({ error: 'INVALID_CURRENCY', message: 'Currency must be USD or IQD.' });
    }
    const targetCurrency: 'USD' | 'IQD' = rawTarget;
    const rawRate = Number(req.body?.usdToIqdRate);
    const rate = Number.isFinite(rawRate) && rawRate > 0 && rawRate <= 100000 ? rawRate : 1500;
    const convertAmounts = req.body?.convertAmounts !== false;

    const convertCents = (amountCents: number, fromRaw: string | undefined): number => {
      const from: 'USD' | 'IQD' = String(fromRaw || 'USD').toUpperCase() === 'IQD' ? 'IQD' : 'USD';
      if (!convertAmounts || from === targetCurrency) {
        return amountCents;
      }
      const units = amountCents / 100;
      if (from === 'USD' && targetCurrency === 'IQD') {
        const iqd = Math.round((units * rate) / 250) * 250;
        return Math.max(0, iqd) * 100;
      }
      const usd = units / rate;
      if (usd >= 1) {
        return Math.round(usd * 2) * 50; // nearest $0.50
      }
      return Math.max(0, Math.round(usd * 100));
    };

    try {
      const summary = await db.withTransaction((state) => {
        let updatedPlans = 0;
        let updatedPackages = 0;
        for (const p of state.subscriptionPlans) {
          const nextCents = convertCents(p.priceCents, p.currency);
          if (p.currency !== targetCurrency || p.priceCents !== nextCents) {
            p.priceCents = nextCents;
            p.currency = targetCurrency;
            updatedPlans += 1;
          }
        }
        for (const pkg of state.creditPackages) {
          const nextCents = convertCents(pkg.priceCents, pkg.currency);
          if (pkg.currency !== targetCurrency || pkg.priceCents !== nextCents) {
            pkg.priceCents = nextCents;
            pkg.currency = targetCurrency;
            updatedPackages += 1;
          }
        }
        writeAuditLog(state, 'admin', null, 'catalog.currency_switched', 'catalog', null, {
          targetCurrency,
          convertAmounts,
          usdToIqdRate: rate,
          updatedPlans,
          updatedPackages,
        });
        return { targetCurrency, updatedPlans, updatedPackages };
      });
      res.json(summary);
    } catch {
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to update catalog currency' });
    }
  });

  app.delete('/api/admin/packages/:id', requireAdmin, async (req, res) => {
    const pkgId = Number(req.params.id);
    try {
      const ok = await db.withTransaction((state) => {
        const idx = state.creditPackages.findIndex((p) => p.id === pkgId);
        if (idx === -1) return false;
        const inUse = state.serialNumbers.some((s) => s.targetPackageId === pkgId);
        if (inUse) throw new Error('PACKAGE_IN_USE');
        const [removed] = state.creditPackages.splice(idx, 1);
        writeAuditLog(state, 'admin', null, 'package.deleted', 'credit_packages', pkgId, {
          code: removed.code,
        });
        return true;
      });
      if (!ok) return res.status(404).json({ error: 'NOT_FOUND' });
      res.json({ ok: true });
    } catch (err) {
      if (err instanceof Error && err.message === 'PACKAGE_IN_USE') {
        return res.status(409).json({
          error: 'PACKAGE_IN_USE',
          message: 'This package is linked to existing serials. Hide it instead.',
        });
      }
      res.status(500).json({ error: 'SERVER_ERROR' });
    }
  });

  app.post('/api/admin/users/:id/expire-subscription', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    const count = await db.withTransaction((state) => {
      let expiredCount = 0;
      const pastIso = new Date(Date.now() - 1000).toISOString();
      for (const sub of state.subscriptions) {
        if (sub.userId === userId && sub.status === 'active') {
          sub.status = 'expired';
          sub.endsAt = pastIso;
          expiredCount += 1;
        }
      }
      writeAuditLog(state, 'admin', null, 'subscription.expired_by_admin', 'users', userId, {
        expiredCount,
      });
      return expiredCount;
    });
    res.json({ ok: true, expiredCount: count });
  });

  app.post('/api/admin/users/:id/adjust-credits', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    const { bucket, delta, note } = req.body ?? {};
    const amount = Number(delta);
    if (!['trial', 'subscription', 'purchased'].includes(bucket) || !Number.isInteger(amount) || amount === 0) {
      return res.status(400).json({ error: 'INVALID_ADJUSTMENT', message: 'Provide valid bucket and non-zero integer delta' });
    }

    try {
      const wallet = await db.withTransaction((state) => {
        const w = state.creditWallets.find((item) => item.userId === userId);
        if (!w) throw new Error('NOT_FOUND');
        let nextVal = 0;
        if (bucket === 'trial') {
          if (w.trialCreditsBalance + amount < 0) throw new Error('NEGATIVE_BALANCE');
          w.trialCreditsBalance += amount;
          nextVal = w.trialCreditsBalance;
        } else if (bucket === 'subscription') {
          if (w.subscriptionCreditsBalance + amount < 0) throw new Error('NEGATIVE_BALANCE');
          w.subscriptionCreditsBalance += amount;
          nextVal = w.subscriptionCreditsBalance;
        } else {
          if (w.purchasedCreditsBalance + amount < 0) throw new Error('NEGATIVE_BALANCE');
          w.purchasedCreditsBalance += amount;
          nextVal = w.purchasedCreditsBalance;
        }
        w.version += 1;
        w.updatedAt = new Date().toISOString();
        state.creditTransactions.unshift({
          id: db.nextId('creditTransactions'),
          userId,
          walletBucket: bucket as WalletBucket,
          transactionType: 'admin_adjustment',
          amountDelta: amount,
          balanceAfter: nextVal,
          referenceType: 'admin',
          referenceId: null,
          idempotencyKey: `admin_adj_${userId}_${crypto.randomUUID()}`,
          note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 150) : 'Admin adjustment',
          createdAt: w.updatedAt,
        });
        writeAuditLog(state, 'admin', null, 'wallet.adjusted', 'users', userId, { bucket, delta: amount });
        return w;
      });
      res.json({ ok: true, wallet });
    } catch (err) {
      if (err instanceof Error && err.message === 'NEGATIVE_BALANCE') {
        return res.status(400).json({ error: 'NEGATIVE_BALANCE', message: 'Cannot reduce credit balance below zero' });
      }
      res.status(404).json({ error: 'NOT_FOUND', message: 'User wallet not found' });
    }
  });

  app.patch('/api/admin/users/:id/status', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    const ok = await db.withTransaction((state) => {
      const u = state.users.find((item) => item.id === userId);
      if (!u) return false;
      u.status = status;
      if (status === 'active') {
        u.failedLoginAttempts = 0;
        u.lockedUntil = null;
      }
      writeAuditLog(state, 'admin', null, 'user.status_updated', 'users', userId, { status });
      return true;
    });
    if (!ok) return res.status(404).json({ error: 'NOT_FOUND' });
    res.json({ ok: true });
  });

  app.post('/api/admin/users/:id/activate', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'INVALID_USER_ID', message: 'Invalid user ID.' });
    }

    const mode: 'plan' | 'account_only' =
      req.body?.mode === 'account_only' ? 'account_only' : 'plan';
    const requestedPlanId = Number(req.body?.planId);
    const customCreditsRaw =
      req.body?.customCredits !== undefined && req.body?.customCredits !== null && req.body?.customCredits !== ''
        ? Number(req.body.customCredits)
        : null;
    const customDurationRaw =
      req.body?.customDurationDays !== undefined &&
      req.body?.customDurationDays !== null &&
      req.body?.customDurationDays !== ''
        ? Number(req.body.customDurationDays)
        : null;

    if (
      customCreditsRaw !== null &&
      (!Number.isInteger(customCreditsRaw) || customCreditsRaw < 0 || customCreditsRaw > 100000)
    ) {
      return res.status(400).json({
        error: 'INVALID_CREDITS',
        message: 'Custom credits must be a whole number between 0 and 100000.',
      });
    }
    if (
      customDurationRaw !== null &&
      (!Number.isInteger(customDurationRaw) || customDurationRaw < 1 || customDurationRaw > 3650)
    ) {
      return res.status(400).json({
        error: 'INVALID_DURATION',
        message: 'Duration days must be between 1 and 3650.',
      });
    }

    try {
      const result = await db.withTransaction((state) => {
        const user = state.users.find((u) => u.id === userId);
        const wallet = state.creditWallets.find((w) => w.userId === userId);
        if (!user || !wallet) throw new Error('USER_NOT_FOUND');

        user.status = 'active';
        user.failedLoginAttempts = 0;
        user.lockedUntil = null;

        if (mode === 'account_only') {
          writeAuditLog(state, 'admin', null, 'user.activated_account_only', 'users', userId);
          return {
            userId,
            status: user.status,
            activatedPlanCode: null,
            grantedCredits: 0,
            endsAt: null,
          };
        }

        const plan =
          (Number.isInteger(requestedPlanId) && requestedPlanId > 0
            ? state.subscriptionPlans.find((p) => p.id === requestedPlanId)
            : null) ||
          state.subscriptionPlans.find((p) => p.isActive) ||
          state.subscriptionPlans[0];

        if (!plan) throw new Error('PLAN_NOT_FOUND');

        const now = new Date();
        const nowIso = now.toISOString();
        const durationDays = customDurationRaw ?? (plan.durationDays || 30);
        const creditsToGrant = customCreditsRaw ?? plan.creditsPerCycle;

        let code = generateSerialCode();
        let hash = hashSerialCode(code);
        while (state.serialNumbers.some((s) => s.serialHash === hash)) {
          code = generateSerialCode();
          hash = hashSerialCode(code);
        }
        const maskedHint = maskSerialCode(code);
        const serialId = db.nextId('serialNumbers');
        const serialType: SerialType =
          plan.billingInterval === 'annual'
            ? 'annual_subscription'
            : plan.billingInterval === 'custom'
            ? 'custom'
            : 'monthly_subscription';

        state.serialNumbers.push({
          id: serialId,
          batchId: null,
          serialHash: hash,
          maskedHint,
          serialType,
          targetPlanId: plan.id,
          targetPackageId: null,
          customCredits: customCreditsRaw,
          customDurationDays: customDurationRaw,
          status: 'redeemed',
          expiresAt: null,
          revokedAt: null,
          revocationReason: null,
          createdAt: nowIso,
        });

        syncUserSubscriptions(state, userId);
        for (const existing of state.subscriptions) {
          if (existing.userId === userId && existing.status === 'active') {
            existing.status = 'expired';
          }
        }

        const endsAt = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000).toISOString();
        const subId = db.nextId('subscriptions');
        state.subscriptions.push({
          id: subId,
          userId,
          planId: plan.id,
          status: 'active',
          sourceType: 'admin_grant',
          sourceReferenceId: serialId,
          startsAt: nowIso,
          endsAt,
          autoRenew: false,
          createdAt: nowIso,
        });

        if (creditsToGrant > 0) {
          wallet.subscriptionCreditsBalance = creditsToGrant;
          wallet.version += 1;
          wallet.updatedAt = nowIso;
          state.creditTransactions.unshift({
            id: db.nextId('creditTransactions'),
            userId,
            walletBucket: 'subscription',
            transactionType: 'subscription_grant',
            amountDelta: creditsToGrant,
            balanceAfter: wallet.subscriptionCreditsBalance,
            referenceType: 'admin_grant',
            referenceId: subId,
            idempotencyKey: `admin_activate_${userId}_${crypto.randomUUID()}`,
            note: `Admin activated ${plan.code} (${durationDays}d)`,
            createdAt: nowIso,
          });
        }

        state.serialActivations.push({
          id: db.nextId('serialActivations'),
          serialId,
          userId,
          grantedSubscriptionId: subId,
          grantedCredits: creditsToGrant,
          ipAddressHash: 'admin_console',
          activatedAt: nowIso,
        });

        writeAuditLog(state, 'admin', null, 'user.activated_by_admin', 'users', userId, {
          planCode: plan.code,
          durationDays,
          grantedCredits: creditsToGrant,
          maskedHint,
        });

        return {
          userId,
          status: user.status,
          activatedPlanCode: plan.code,
          grantedCredits: creditsToGrant,
          endsAt,
        };
      });

      res.json({ ok: true, ...result });
    } catch (err) {
      if (err instanceof Error && err.message === 'USER_NOT_FOUND') {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
      }
      if (err instanceof Error && err.message === 'PLAN_NOT_FOUND') {
        return res.status(400).json({ error: 'PLAN_NOT_FOUND', message: 'No subscription plan available.' });
      }
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to activate user.' });
    }
  });

  app.delete('/api/admin/users/:id', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'INVALID_USER_ID', message: 'Invalid user ID.' });
    }

    try {
      const removed = await db.withTransaction((state) => {
        const userIdx = state.users.findIndex((u) => u.id === userId);
        if (userIdx === -1) return null;
        const user = state.users[userIdx];

        const userDocs = state.pdfDocuments.filter((d) => d.userId === userId);
        const userDocIds = new Set(userDocs.map((d) => d.id));
        const userQrIds = new Set(
          state.qrCodes.filter((q) => userDocIds.has(q.pdfDocumentId)).map((q) => q.id)
        );
        const userBioProfiles = state.bioProfiles.filter((bp) => bp.userId === userId);
        const userBioProfileIds = new Set(userBioProfiles.map((bp) => bp.id));
        const userBioLinks = state.bioLinks.filter((bl) => userBioProfileIds.has(bl.bioProfileId));

        // Collect storage keys and Hostinger asset URLs to delete after commit
        const keysToDelete = new Set<string>();
        const hostingerUrlsToDelete = new Set<string>();
        for (const doc of userDocs) {
          if (doc.storageKey) keysToDelete.add(doc.storageKey);
          if (doc.status !== 'deleted' && doc.fileSizeBytes > 0) {
            const sp = state.storageProviders.find((p) => p.id === doc.storageProviderId);
            if (sp) {
              sp.usedBytes = Math.max(0, sp.usedBytes - doc.fileSizeBytes);
            }
          }
        }
        for (const bp of userBioProfiles) {
          const avatarKey = extractLocalBioAvatarStorageKey(bp.avatarUrl);
          if (avatarKey) {
            keysToDelete.add(avatarKey);
          } else if (bp.avatarUrl && /^https?:\/\//i.test(bp.avatarUrl)) {
            hostingerUrlsToDelete.add(bp.avatarUrl);
          }
        }
        for (const bl of userBioLinks) {
          const videoKey = extractLocalBioVideoStorageKey(bl.url);
          if (videoKey) {
            const sharedElsewhere = state.bioLinks.some(
              (other) => !userBioProfileIds.has(other.bioProfileId) && extractLocalBioVideoStorageKey(other.url) === videoKey
            );
            if (!sharedElsewhere) keysToDelete.add(videoKey);
          } else if (/^https?:\/\//i.test(bl.url)) {
            const cleanUrl = bl.url.split('?')[0];
            const sharedElsewhere = state.bioLinks.some(
              (other) => !userBioProfileIds.has(other.bioProfileId) && other.url.split('?')[0] === cleanUrl
            );
            if (!sharedElsewhere) hostingerUrlsToDelete.add(bl.url);
          }
        }

        state.bioInquiries = state.bioInquiries.filter((inq) => !userBioProfileIds.has(inq.bioProfileId));
        state.bioEvents = state.bioEvents.filter((ev) => !userBioProfileIds.has(ev.bioProfileId));
        state.bioLinks = state.bioLinks.filter((bl) => !userBioProfileIds.has(bl.bioProfileId));
        state.bioProfiles = state.bioProfiles.filter((bp) => bp.userId !== userId);
        state.qrScanEvents = state.qrScanEvents.filter(
          (ev) => !userDocIds.has(ev.pdfDocumentId) && !userQrIds.has(ev.qrCodeId)
        );
        state.qrCodes = state.qrCodes.filter((q) => !userDocIds.has(q.pdfDocumentId));
        state.pdfDocuments = state.pdfDocuments.filter((d) => d.userId !== userId);
        state.serialOrderRequests = state.serialOrderRequests.filter((o) => o.userId !== userId);
        state.serialActivations = state.serialActivations.filter((a) => a.userId !== userId);
        state.payments = state.payments.filter((p) => p.userId !== userId);
        state.orders = state.orders.filter((o) => o.userId !== userId);
        state.subscriptions = state.subscriptions.filter((s) => s.userId !== userId);
        state.creditTransactions = state.creditTransactions.filter((t) => t.userId !== userId);
        state.creditWallets = state.creditWallets.filter((w) => w.userId !== userId);
        state.userProfiles = state.userProfiles.filter((p) => p.userId !== userId);
        state.userPasskeys = state.userPasskeys.filter((pk) => pk.userId !== userId);
        state.users.splice(userIdx, 1);

        writeAuditLog(state, 'admin', null, 'user.deleted_by_admin', 'users', userId, {
          email: user.email,
          deletedDocs: userDocs.length,
        });

        return {
          deletedUserId: userId,
          deletedEmail: user.email,
          keysToDelete: Array.from(keysToDelete),
          hostingerUrlsToDelete: Array.from(hostingerUrlsToDelete),
        };
      });

      if (!removed) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'User not found.' });
      }

      // Immediately revoke any active user sessions
      for (const [token, session] of sessions.entries()) {
        if (session.role === 'user' && session.userId === userId) {
          sessions.delete(token);
        }
      }

      if (removed.keysToDelete.length > 0) {
        await Promise.allSettled(
          removed.keysToDelete.map((storageKey) => localStorageAdapter.delete(storageKey))
        );
      }
      if (removed.hostingerUrlsToDelete.length > 0) {
        await Promise.allSettled(
          removed.hostingerUrlsToDelete.map((url) => deleteHostingerAssetByUrl(url))
        );
      }

      res.json({
        ok: true,
        deletedUserId: removed.deletedUserId,
        deletedEmail: removed.deletedEmail,
      });
    } catch (err) {
      console.error('Delete user error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to delete user.' });
    }
  });

  app.patch('/api/admin/users/:id/bio-status', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'INVALID_USER_ID', message: 'Invalid user ID.' });
    }
    if (typeof req.body?.isPublished !== 'boolean') {
      return res.status(400).json({
        error: 'INVALID_STATUS',
        message: 'isPublished boolean is required.',
      });
    }
    const nextPublished = req.body.isPublished;

    try {
      const updated = await db.withTransaction((state) => {
        const bio = state.bioProfiles.find((bp) => bp.userId === userId);
        if (!bio) return null;
        bio.isPublished = nextPublished;
        bio.updatedAt = new Date().toISOString();
        writeAuditLog(
          state,
          'admin',
          null,
          nextPublished ? 'bio.published_by_admin' : 'bio.stopped_by_admin',
          'bio_profiles',
          bio.id,
          { userId, handle: bio.handle, isPublished: nextPublished }
        );
        return {
          userId,
          bioProfileId: bio.id,
          bioHandle: bio.handle,
          isPublished: bio.isPublished,
        };
      });

      if (!updated) {
        return res.status(404).json({
          error: 'BIO_NOT_FOUND',
          message: 'No @handle bio profile found for this user.',
        });
      }

      res.json({ ok: true, ...updated });
    } catch (err) {
      console.error('Toggle user bio status error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to update @handle status.' });
    }
  });

  app.delete('/api/admin/users/:id/bio', requireAdmin, async (req, res) => {
    const userId = Number(req.params.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(400).json({ error: 'INVALID_USER_ID', message: 'Invalid user ID.' });
    }

    try {
      const removed = await db.withTransaction((state) => {
        const bioIdx = state.bioProfiles.findIndex((bp) => bp.userId === userId);
        if (bioIdx === -1) return null;
        const bio = state.bioProfiles[bioIdx];
        const bioLinks = state.bioLinks.filter((bl) => bl.bioProfileId === bio.id);

        const keysToDelete = new Set<string>();
        const hostingerUrlsToDelete = new Set<string>();

        const avatarKey = extractLocalBioAvatarStorageKey(bio.avatarUrl);
        if (avatarKey) {
          const sharedElsewhere = state.bioProfiles.some(
            (other) => other.id !== bio.id && extractLocalBioAvatarStorageKey(other.avatarUrl) === avatarKey
          );
          if (!sharedElsewhere) keysToDelete.add(avatarKey);
        } else if (bio.avatarUrl && /^https?:\/\//i.test(bio.avatarUrl)) {
          const cleanAvatar = bio.avatarUrl.split('?')[0];
          const sharedElsewhere = state.bioProfiles.some(
            (other) => other.id !== bio.id && (other.avatarUrl || '').split('?')[0] === cleanAvatar
          );
          if (!sharedElsewhere) hostingerUrlsToDelete.add(bio.avatarUrl);
        }

        for (const bl of bioLinks) {
          const videoKey = extractLocalBioVideoStorageKey(bl.url);
          if (videoKey) {
            const sharedElsewhere = state.bioLinks.some(
              (other) => other.bioProfileId !== bio.id && extractLocalBioVideoStorageKey(other.url) === videoKey
            );
            if (!sharedElsewhere) keysToDelete.add(videoKey);
          } else if (/^https?:\/\//i.test(bl.url)) {
            const cleanUrl = bl.url.split('?')[0];
            const sharedElsewhere = state.bioLinks.some(
              (other) => other.bioProfileId !== bio.id && other.url.split('?')[0] === cleanUrl
            );
            if (!sharedElsewhere) hostingerUrlsToDelete.add(bl.url);
          }
        }

        state.bioInquiries = state.bioInquiries.filter((inq) => inq.bioProfileId !== bio.id);
        state.bioEvents = state.bioEvents.filter((ev) => ev.bioProfileId !== bio.id);
        state.bioLinks = state.bioLinks.filter((bl) => bl.bioProfileId !== bio.id);
        state.bioProfiles.splice(bioIdx, 1);

        writeAuditLog(state, 'admin', null, 'bio.deleted_by_admin', 'bio_profiles', bio.id, {
          userId,
          handle: bio.handle,
          deletedLinks: bioLinks.length,
        });

        return {
          userId,
          deletedHandle: bio.handle,
          deletedLinks: bioLinks.length,
          keysToDelete: Array.from(keysToDelete),
          hostingerUrlsToDelete: Array.from(hostingerUrlsToDelete),
        };
      });

      if (!removed) {
        return res.status(404).json({
          error: 'BIO_NOT_FOUND',
          message: 'No @handle bio profile found for this user.',
        });
      }

      if (removed.keysToDelete.length > 0) {
        await Promise.allSettled(
          removed.keysToDelete.map((storageKey) => localStorageAdapter.delete(storageKey))
        );
      }
      if (removed.hostingerUrlsToDelete.length > 0) {
        await Promise.allSettled(
          removed.hostingerUrlsToDelete.map((url) => deleteHostingerAssetByUrl(url))
        );
      }

      res.json({
        ok: true,
        userId: removed.userId,
        deletedHandle: removed.deletedHandle,
        deletedLinks: removed.deletedLinks,
      });
    } catch (err) {
      console.error('Delete user bio error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to delete @handle.' });
    }
  });

  registerBioRoutes(app, {
    requireUser,
    getClientIp,
    buildPublicBaseUrl,
    checkAndIncrementRateLimit,
  });

  registerPasskeyRoutes(app, {
    requireUser,
    getClientIp,
    checkAndIncrementRateLimit,
    resetRateLimit,
    createSession,
    setUserSessionCookie: (res, req, token) =>
      setSessionCookie(res, req, USER_SESSION_COOKIE, token),
    serializeUserSummary,
    writeAuditLog,
  });

  registerOtpRoutes(app, {
    requireUser,
    requireAdmin,
    getClientIp,
    checkAndIncrementRateLimit,
    resetRateLimit,
    createSession,
    setUserSessionCookie: (res, req, token) =>
      setSessionCookie(res, req, USER_SESSION_COOKIE, token),
    serializeUserSummary,
    writeAuditLog,
  });

  rawApp.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const isRateLimited = isMySqlConnectionLimitError(err);
    if (isRateLimited) {
      console.warn(`MySQL rate limit [${req.method} ${req.path}]: ER_USER_LIMIT_REACHED`);
    } else {
      console.error(`Unhandled route error [${req.method} ${req.path}]:`, err);
    }
    if (res.headersSent) return;
    if (err instanceof multer.MulterError) {
      const isTooLarge = err.code === 'LIMIT_FILE_SIZE';
      return res.status(isTooLarge ? 413 : 400).json({
        error: err.code || 'UPLOAD_ERROR',
        message: isTooLarge
          ? 'Uploaded file exceeds the allowed size limit.'
          : err.message || 'Upload failed.',
      });
    }
    const msg = err instanceof Error ? err.message : String(err);
    const isDbError =
      isRateLimited || /Access denied|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|Database|mysql|ER_/i.test(msg);
    if (req.path.startsWith('/api/')) {
      return res.status(isDbError ? 503 : 500).json({
        error: isRateLimited ? 'DATABASE_RATE_LIMITED' : isDbError ? 'DATABASE_ERROR' : 'SERVER_ERROR',
        message: isRateLimited
          ? 'Your MySQL host hit its hourly connection limit (max_connections_per_hour). Connections are now pooled and cached—please wait for the hourly reset.'
          : isDbError
            ? 'Database connection failed. Please check MySQL credentials and Remote MySQL access.'
            : 'Internal server error',
      });
    }
    res.status(isDbError ? 503 : 500).send('Service temporarily unavailable.');
  });
}
