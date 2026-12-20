import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db, type OtpProvider, type StoreState } from './db.ts';
import { isMySqlConnectionLimitError } from './mysql.ts';
import {
  generateOtpCode,
  hashOtpCode,
  isOtpiqConfigured,
  maskPhoneNumber,
  normalizeOtpiqPhone,
  resolveOtpProvider,
  sendOtpiqVerificationCode,
  verifyOtpHash,
} from './otpiq.ts';
import { hashIp, hashPassword, signValue } from './security.ts';

interface RouteRegistrar {
  get: (routePath: string, ...handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>) => unknown;
  post: (routePath: string, ...handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>) => unknown;
}

interface AuthenticatedRequest extends Request {
  authUserId?: number;
}

interface OtpRouteDeps {
  requireUser: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;
  requireAdmin: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;
  getClientIp: (req: Request) => string;
  checkAndIncrementRateLimit: (
    state: StoreState,
    bucketKey: string,
    maxAttempts: number,
    windowMs: number,
    blockMs: number
  ) => { allowed: boolean; retryAfterSec?: number };
  resetRateLimit: (state: StoreState, bucketKey: string) => void;
  createSession: (role: 'user' | 'admin', userId?: number) => string;
  setUserSessionCookie: (res: Response, req: Request, token: string) => void;
  serializeUserSummary: (state: StoreState, userId: number) => {
    user: { id: number } | null;
    [key: string]: unknown;
  };
  writeAuditLog: (
    state: StoreState,
    actorType: 'user' | 'admin' | 'system' | 'webhook',
    actorId: number | null,
    action: string,
    targetType: string | null,
    targetId: number | null,
    metadata?: Record<string, unknown> | null
  ) => void;
}

type OtpPurpose = 'register' | 'login' | 'reset_password' | 'user_verify';

interface OtpChallenge {
  id: string;
  purpose: OtpPurpose;
  phoneNumber: string;
  provider: OtpProvider;
  userId?: number;
  codeHash: string;
  attempts: number;
  expiresAt: number;
  createdAt: number;
}

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_COOLDOWN_MS = 45 * 1000;
const MAX_VERIFY_ATTEMPTS = 5;
const PHONE_PROOF_TTL_MS = 20 * 60 * 1000;

const otpChallenges = new Map<string, OtpChallenge>();
const resendCooldowns = new Map<string, number>();

function pruneOtpMaps(): void {
  const now = Date.now();
  for (const [id, item] of otpChallenges.entries()) {
    if (item.expiresAt <= now) {
      otpChallenges.delete(id);
    }
  }
  for (const [key, until] of resendCooldowns.entries()) {
    if (until <= now) {
      resendCooldowns.delete(key);
    }
  }
}

export function issuePhoneProofToken(normalizedPhone: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      phone: normalizedPhone,
      exp: Date.now() + PHONE_PROOF_TTL_MS,
      nonce: crypto.randomBytes(8).toString('hex'),
    }),
    'utf8'
  ).toString('base64url');
  const sig = signValue(`phone_proof:${payload}`);
  return `${payload}.${sig}`;
}

export function verifyPhoneProofToken(token: unknown, expectedNormalizedPhone: string): boolean {
  if (typeof token !== 'string' || !expectedNormalizedPhone) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = signValue(`phone_proof:${payload}`);
  const actualBuf = Buffer.from(sig, 'utf8');
  const expectedBuf = Buffer.from(expectedSig, 'utf8');
  if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
    return false;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      phone?: string;
      exp?: number;
    };
    if (typeof parsed.exp !== 'number' || parsed.exp <= Date.now()) {
      return false;
    }
    return parsed.phone === expectedNormalizedPhone;
  } catch {
    return false;
  }
}

function getCooldownRemainingSec(purpose: OtpPurpose, normalizedPhone: string): number {
  const key = `${purpose}:${normalizedPhone}`;
  const until = resendCooldowns.get(key) || 0;
  const diff = until - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

function setCooldown(purpose: OtpPurpose, normalizedPhone: string): void {
  resendCooldowns.set(`${purpose}:${normalizedPhone}`, Date.now() + RESEND_COOLDOWN_MS);
}

function clearCooldown(purpose: OtpPurpose, normalizedPhone: string): void {
  resendCooldowns.delete(`${purpose}:${normalizedPhone}`);
}

export function registerOtpRoutes(app: RouteRegistrar, deps: OtpRouteDeps): void {
  const {
    requireUser,
    requireAdmin,
    getClientIp,
    checkAndIncrementRateLimit,
    resetRateLimit,
    createSession,
    setUserSessionCookie,
    serializeUserSummary,
    writeAuditLog,
  } = deps;

  app.get('/api/auth/otp/config', async (_req: Request, res: Response) => {
    try {
      const settings = await db.read((state) => state.salesSettings);
      res.json({
        configured: isOtpiqConfigured(),
        provider: resolveOtpProvider(settings.otpProvider),
        requiredOnRegister: settings.requirePhoneOtpOnRegister !== false,
      });
    } catch (err) {
      if (isMySqlConnectionLimitError(err)) {
        return res.json({
          configured: isOtpiqConfigured(),
          provider: resolveOtpProvider(null),
          requiredOnRegister: true,
        });
      }
      throw err;
    }
  });

  // --------------------------------------------------------------------------
  // Registration Phone OTP (Send + Verify -> Signed Phone Proof Token)
  // --------------------------------------------------------------------------
  app.post('/api/auth/otp/send-register', async (req: Request, res: Response) => {
    pruneOtpMaps();
    if (!isOtpiqConfigured()) {
      return res.status(503).json({
        error: 'OTPIQ_NOT_CONFIGURED',
        message: 'Phone verification service is not configured yet.',
      });
    }

    const normalizedPhone = normalizeOtpiqPhone(req.body?.phoneNumber);
    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Please enter a valid mobile number (e.g. 07729298910 or 9647729298910).',
      });
    }

    const cooldownSec = getCooldownRemainingSec('register', normalizedPhone);
    if (cooldownSec > 0) {
      return res.status(429).json({
        error: 'COOLDOWN',
        retryAfterSec: cooldownSec,
        message: `Please wait ${cooldownSec}s before requesting another code.`,
      });
    }

    const ipHash = hashIp(getClientIp(req));

    try {
      const prep = await db.withTransaction((state) => {
        const ipLimit = checkAndIncrementRateLimit(
          state,
          `otp_send_ip:${ipHash}`,
          10,
          15 * 60 * 1000,
          15 * 60 * 1000
        );
        if (!ipLimit.allowed) {
          throw new Error(`RATE_LIMITED:${ipLimit.retryAfterSec}`);
        }
        const phoneLimit = checkAndIncrementRateLimit(
          state,
          `otp_reg_phone:${normalizedPhone}`,
          5,
          30 * 60 * 1000,
          30 * 60 * 1000
        );
        if (!phoneLimit.allowed) {
          throw new Error(`RATE_LIMITED:${phoneLimit.retryAfterSec}`);
        }

        const existingVerified = state.userProfiles.find(
          (p) => p.phoneVerifiedAt && normalizeOtpiqPhone(p.phoneNumber) === normalizedPhone
        );
        if (existingVerified) {
          throw new Error('PHONE_IN_USE');
        }

        return {
          provider: resolveOtpProvider(state.salesSettings.otpProvider),
        };
      });

      const challengeId = crypto.randomBytes(20).toString('base64url');
      const code = generateOtpCode();
      const challenge: OtpChallenge = {
        id: challengeId,
        purpose: 'register',
        phoneNumber: normalizedPhone,
        provider: prep.provider,
        codeHash: hashOtpCode(challengeId, code),
        attempts: 0,
        expiresAt: Date.now() + OTP_TTL_MS,
        createdAt: Date.now(),
      };

      otpChallenges.set(challengeId, challenge);
      setCooldown('register', normalizedPhone);

      const sendResult = await sendOtpiqVerificationCode({
        phoneNumber: normalizedPhone,
        verificationCode: code,
        provider: prep.provider,
      });

      if (!sendResult.ok) {
        otpChallenges.delete(challengeId);
        clearCooldown('register', normalizedPhone);
        return res.status(sendResult.status >= 400 && sendResult.status < 500 ? 400 : 502).json({
          error: 'OTPIQ_SEND_FAILED',
          message: sendResult.errorMessage || 'Failed to send verification code.',
        });
      }

      res.json({
        ok: true,
        challengeId,
        phoneNumber: normalizedPhone,
        maskedPhone: maskPhoneNumber(normalizedPhone),
        provider: prep.provider,
        expiresInSec: Math.floor(OTP_TTL_MS / 1000),
        cooldownSec: Math.floor(RESEND_COOLDOWN_MS / 1000),
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.startsWith('RATE_LIMITED:')) {
          const retryAfterSec = Number(err.message.split(':')[1] || 60);
          return res.status(429).json({
            error: 'RATE_LIMITED',
            retryAfterSec,
            message: 'Too many OTP requests. Please try again later.',
          });
        }
        if (err.message === 'PHONE_IN_USE') {
          return res.status(409).json({
            error: 'PHONE_IN_USE',
            message: 'This phone number is already verified on another account.',
          });
        }
      }
      console.error('OTP send-register error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to send verification code.' });
    }
  });

  app.post('/api/auth/otp/verify-register', async (req: Request, res: Response) => {
    pruneOtpMaps();
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Challenge ID and code are required.' });
    }

    const challenge = otpChallenges.get(challengeId);
    if (!challenge || challenge.purpose !== 'register' || challenge.expiresAt <= Date.now()) {
      otpChallenges.delete(challengeId);
      return res.status(400).json({
        error: 'OTP_EXPIRED',
        message: 'Verification code expired. Please request a new code.',
      });
    }

    if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpChallenges.delete(challengeId);
      return res.status(429).json({
        error: 'OTP_TOO_MANY_ATTEMPTS',
        message: 'Too many incorrect attempts. Please request a new code.',
      });
    }

    if (!verifyOtpHash(challenge.id, code, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
        otpChallenges.delete(challengeId);
      }
      return res.status(400).json({
        error: 'OTP_INVALID',
        remainingAttempts: Math.max(0, MAX_VERIFY_ATTEMPTS - challenge.attempts),
        message: 'Incorrect verification code.',
      });
    }

    otpChallenges.delete(challengeId);
    const verificationToken = issuePhoneProofToken(challenge.phoneNumber);
    res.json({
      ok: true,
      phoneNumber: challenge.phoneNumber,
      maskedPhone: maskPhoneNumber(challenge.phoneNumber),
      verificationToken,
    });
  });

  // --------------------------------------------------------------------------
  // Sign-In & Password Reset via Verified Phone OTP
  // --------------------------------------------------------------------------
  app.post('/api/auth/otp/send-login', async (req: Request, res: Response) => {
    pruneOtpMaps();
    if (!isOtpiqConfigured()) {
      return res.status(503).json({
        error: 'OTPIQ_NOT_CONFIGURED',
        message: 'Phone verification service is not configured yet.',
      });
    }

    const purpose: 'login' | 'reset_password' =
      req.body?.purpose === 'reset_password' ? 'reset_password' : 'login';
    const normalizedPhone = normalizeOtpiqPhone(req.body?.phoneNumber);
    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Please enter a valid mobile number.',
      });
    }

    const cooldownSec = getCooldownRemainingSec(purpose, normalizedPhone);
    if (cooldownSec > 0) {
      return res.status(429).json({
        error: 'COOLDOWN',
        retryAfterSec: cooldownSec,
        message: `Please wait ${cooldownSec}s before requesting another code.`,
      });
    }

    const ipHash = hashIp(getClientIp(req));

    try {
      const lookup = await db.withTransaction((state) => {
        const ipLimit = checkAndIncrementRateLimit(
          state,
          `otp_login_ip:${ipHash}`,
          12,
          15 * 60 * 1000,
          15 * 60 * 1000
        );
        if (!ipLimit.allowed) {
          throw new Error(`RATE_LIMITED:${ipLimit.retryAfterSec}`);
        }
        const phoneLimit = checkAndIncrementRateLimit(
          state,
          `otp_login_phone:${normalizedPhone}`,
          5,
          30 * 60 * 1000,
          30 * 60 * 1000
        );
        if (!phoneLimit.allowed) {
          throw new Error(`RATE_LIMITED:${phoneLimit.retryAfterSec}`);
        }

        // Only allow OTP sign-in or password reset for verified phone numbers
        const matchedProfiles = state.userProfiles.filter(
          (p) => p.phoneVerifiedAt && normalizeOtpiqPhone(p.phoneNumber) === normalizedPhone
        );
        if (matchedProfiles.length !== 1) {
          throw new Error('VERIFIED_PHONE_NOT_FOUND');
        }
        const user = state.users.find((u) => u.id === matchedProfiles[0].userId);
        if (!user) {
          throw new Error('VERIFIED_PHONE_NOT_FOUND');
        }
        if (user.status === 'suspended') {
          throw new Error('ACCOUNT_SUSPENDED');
        }
        if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
          throw new Error('ACCOUNT_LOCKED');
        }

        return {
          userId: user.id,
          provider: resolveOtpProvider(state.salesSettings.otpProvider),
        };
      });

      const challengeId = crypto.randomBytes(20).toString('base64url');
      const code = generateOtpCode();
      otpChallenges.set(challengeId, {
        id: challengeId,
        purpose,
        phoneNumber: normalizedPhone,
        provider: lookup.provider,
        userId: lookup.userId,
        codeHash: hashOtpCode(challengeId, code),
        attempts: 0,
        expiresAt: Date.now() + OTP_TTL_MS,
        createdAt: Date.now(),
      });
      setCooldown(purpose, normalizedPhone);

      const sendResult = await sendOtpiqVerificationCode({
        phoneNumber: normalizedPhone,
        verificationCode: code,
        provider: lookup.provider,
      });

      if (!sendResult.ok) {
        otpChallenges.delete(challengeId);
        clearCooldown(purpose, normalizedPhone);
        return res.status(sendResult.status >= 400 && sendResult.status < 500 ? 400 : 502).json({
          error: 'OTPIQ_SEND_FAILED',
          message: sendResult.errorMessage || 'Failed to send verification code.',
        });
      }

      res.json({
        ok: true,
        challengeId,
        purpose,
        maskedPhone: maskPhoneNumber(normalizedPhone),
        provider: lookup.provider,
        expiresInSec: Math.floor(OTP_TTL_MS / 1000),
        cooldownSec: Math.floor(RESEND_COOLDOWN_MS / 1000),
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message.startsWith('RATE_LIMITED:')) {
          const retryAfterSec = Number(err.message.split(':')[1] || 60);
          return res.status(429).json({
            error: 'RATE_LIMITED',
            retryAfterSec,
            message: 'Too many requests. Please try again later.',
          });
        }
        if (err.message === 'VERIFIED_PHONE_NOT_FOUND') {
          return res.status(404).json({
            error: 'VERIFIED_PHONE_NOT_FOUND',
            message: 'No account has this verified phone number. Sign in with email and verify your phone in Security settings first.',
          });
        }
        if (err.message === 'ACCOUNT_SUSPENDED') {
          return res.status(403).json({ error: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' });
        }
        if (err.message === 'ACCOUNT_LOCKED') {
          return res.status(429).json({
            error: 'ACCOUNT_LOCKED',
            message: 'Account temporarily locked due to failed logins',
          });
        }
      }
      console.error('OTP send-login error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to send verification code.' });
    }
  });

  app.post('/api/auth/otp/verify-login', async (req: Request, res: Response) => {
    pruneOtpMaps();
    const { challengeId, code, newPassword } = req.body ?? {};
    const ipHash = hashIp(getClientIp(req));

    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Challenge ID and code are required.' });
    }

    const challenge = otpChallenges.get(challengeId);
    if (
      !challenge ||
      (challenge.purpose !== 'login' && challenge.purpose !== 'reset_password') ||
      !challenge.userId ||
      challenge.expiresAt <= Date.now()
    ) {
      otpChallenges.delete(challengeId);
      return res.status(400).json({
        error: 'OTP_EXPIRED',
        message: 'Verification code expired. Please request a new code.',
      });
    }

    if (challenge.purpose === 'reset_password') {
      if (typeof newPassword !== 'string' || newPassword.length < 8) {
        return res.status(400).json({
          error: 'WEAK_PASSWORD',
          message: 'New password must be at least 8 characters.',
        });
      }
    }

    if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpChallenges.delete(challengeId);
      return res.status(429).json({
        error: 'OTP_TOO_MANY_ATTEMPTS',
        message: 'Too many incorrect attempts. Please request a new code.',
      });
    }

    if (!verifyOtpHash(challenge.id, code, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
        otpChallenges.delete(challengeId);
      }
      return res.status(400).json({
        error: 'OTP_INVALID',
        remainingAttempts: Math.max(0, MAX_VERIFY_ATTEMPTS - challenge.attempts),
        message: 'Incorrect verification code.',
      });
    }

    otpChallenges.delete(challengeId);

    try {
      const summary = await db.withTransaction((state) => {
        const user = state.users.find((u) => u.id === challenge.userId);
        const profile = state.userProfiles.find((p) => p.userId === challenge.userId);
        if (
          !user ||
          !profile ||
          !profile.phoneVerifiedAt ||
          normalizeOtpiqPhone(profile.phoneNumber) !== challenge.phoneNumber
        ) {
          throw new Error('VERIFIED_PHONE_NOT_FOUND');
        }
        if (user.status === 'suspended') {
          throw new Error('ACCOUNT_SUSPENDED');
        }

        const nowIso = new Date().toISOString();
        user.failedLoginAttempts = 0;
        user.lockedUntil = null;
        user.lastLoginAt = nowIso;
        if (challenge.purpose === 'reset_password' && typeof newPassword === 'string') {
          user.passwordHash = hashPassword(newPassword);
        }

        resetRateLimit(state, `login:${ipHash}`);
        resetRateLimit(state, `otp_login_ip:${ipHash}`);
        resetRateLimit(state, `otp_login_phone:${challenge.phoneNumber}`);

        writeAuditLog(
          state,
          'user',
          user.id,
          challenge.purpose === 'reset_password' ? 'auth.otp_password_reset' : 'auth.otp_login',
          'users',
          user.id,
          { maskedPhone: maskPhoneNumber(challenge.phoneNumber) }
        );
        return serializeUserSummary(state, user.id);
      });

      if (!summary.user) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'User not found' });
      }

      const token = createSession('user', summary.user.id);
      setUserSessionCookie(res, req, token);
      res.json({ token, ...summary });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'ACCOUNT_SUSPENDED') {
          return res.status(403).json({ error: 'ACCOUNT_SUSPENDED', message: 'Account is suspended' });
        }
        if (err.message === 'VERIFIED_PHONE_NOT_FOUND') {
          return res.status(404).json({
            error: 'VERIFIED_PHONE_NOT_FOUND',
            message: 'Verified phone record not found for this account.',
          });
        }
      }
      console.error('OTP verify-login error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to complete OTP verification.' });
    }
  });

  // --------------------------------------------------------------------------
  // Logged-In User Phone Verification / Update
  // --------------------------------------------------------------------------
  app.post('/api/user/phone/send-otp', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    pruneOtpMaps();
    if (!isOtpiqConfigured()) {
      return res.status(503).json({
        error: 'OTPIQ_NOT_CONFIGURED',
        message: 'Phone verification service is not configured yet.',
      });
    }

    const userId = req.authUserId!;
    const rawInput = typeof req.body?.phoneNumber === 'string' ? req.body.phoneNumber : '';

    try {
      const prep = await db.withTransaction((state) => {
        const profile = state.userProfiles.find((p) => p.userId === userId);
        const normalizedPhone = normalizeOtpiqPhone(rawInput || profile?.phoneNumber || '');
        if (!normalizedPhone) {
          throw new Error('INVALID_PHONE');
        }

        const cooldownSec = getCooldownRemainingSec('user_verify', normalizedPhone);
        if (cooldownSec > 0) {
          throw new Error(`COOLDOWN:${cooldownSec}`);
        }

        const userLimit = checkAndIncrementRateLimit(
          state,
          `otp_user_verify:${userId}`,
          8,
          30 * 60 * 1000,
          15 * 60 * 1000
        );
        if (!userLimit.allowed) {
          throw new Error(`RATE_LIMITED:${userLimit.retryAfterSec}`);
        }

        const conflict = state.userProfiles.find(
          (p) =>
            p.userId !== userId &&
            p.phoneVerifiedAt &&
            normalizeOtpiqPhone(p.phoneNumber) === normalizedPhone
        );
        if (conflict) {
          throw new Error('PHONE_IN_USE');
        }

        return {
          normalizedPhone,
          provider: resolveOtpProvider(state.salesSettings.otpProvider),
        };
      });

      const challengeId = crypto.randomBytes(20).toString('base64url');
      const code = generateOtpCode();
      otpChallenges.set(challengeId, {
        id: challengeId,
        purpose: 'user_verify',
        phoneNumber: prep.normalizedPhone,
        provider: prep.provider,
        userId,
        codeHash: hashOtpCode(challengeId, code),
        attempts: 0,
        expiresAt: Date.now() + OTP_TTL_MS,
        createdAt: Date.now(),
      });
      setCooldown('user_verify', prep.normalizedPhone);

      const sendResult = await sendOtpiqVerificationCode({
        phoneNumber: prep.normalizedPhone,
        verificationCode: code,
        provider: prep.provider,
      });

      if (!sendResult.ok) {
        otpChallenges.delete(challengeId);
        clearCooldown('user_verify', prep.normalizedPhone);
        return res.status(sendResult.status >= 400 && sendResult.status < 500 ? 400 : 502).json({
          error: 'OTPIQ_SEND_FAILED',
          message: sendResult.errorMessage || 'Failed to send verification code.',
        });
      }

      res.json({
        ok: true,
        challengeId,
        phoneNumber: prep.normalizedPhone,
        maskedPhone: maskPhoneNumber(prep.normalizedPhone),
        provider: prep.provider,
        expiresInSec: Math.floor(OTP_TTL_MS / 1000),
        cooldownSec: Math.floor(RESEND_COOLDOWN_MS / 1000),
      });
    } catch (err) {
      if (err instanceof Error) {
        if (err.message === 'INVALID_PHONE') {
          return res.status(400).json({
            error: 'INVALID_PHONE',
            message: 'Please enter a valid mobile number.',
          });
        }
        if (err.message.startsWith('COOLDOWN:')) {
          const retryAfterSec = Number(err.message.split(':')[1] || 30);
          return res.status(429).json({
            error: 'COOLDOWN',
            retryAfterSec,
            message: `Please wait ${retryAfterSec}s before requesting another code.`,
          });
        }
        if (err.message.startsWith('RATE_LIMITED:')) {
          return res.status(429).json({
            error: 'RATE_LIMITED',
            message: 'Too many verification attempts. Try again later.',
          });
        }
        if (err.message === 'PHONE_IN_USE') {
          return res.status(409).json({
            error: 'PHONE_IN_USE',
            message: 'This phone number is already verified on another account.',
          });
        }
      }
      console.error('User phone send-otp error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to send verification code.' });
    }
  });

  app.post('/api/user/phone/verify-otp', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    pruneOtpMaps();
    const userId = req.authUserId!;
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Challenge ID and code are required.' });
    }

    const challenge = otpChallenges.get(challengeId);
    if (
      !challenge ||
      challenge.purpose !== 'user_verify' ||
      challenge.userId !== userId ||
      challenge.expiresAt <= Date.now()
    ) {
      otpChallenges.delete(challengeId);
      return res.status(400).json({
        error: 'OTP_EXPIRED',
        message: 'Verification code expired. Please request a new code.',
      });
    }

    if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
      otpChallenges.delete(challengeId);
      return res.status(429).json({
        error: 'OTP_TOO_MANY_ATTEMPTS',
        message: 'Too many incorrect attempts. Please request a new code.',
      });
    }

    if (!verifyOtpHash(challenge.id, code, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= MAX_VERIFY_ATTEMPTS) {
        otpChallenges.delete(challengeId);
      }
      return res.status(400).json({
        error: 'OTP_INVALID',
        remainingAttempts: Math.max(0, MAX_VERIFY_ATTEMPTS - challenge.attempts),
        message: 'Incorrect verification code.',
      });
    }

    otpChallenges.delete(challengeId);

    try {
      const updated = await db.withTransaction((state) => {
        const conflict = state.userProfiles.find(
          (p) =>
            p.userId !== userId &&
            p.phoneVerifiedAt &&
            normalizeOtpiqPhone(p.phoneNumber) === challenge.phoneNumber
        );
        if (conflict) {
          throw new Error('PHONE_IN_USE');
        }
        const profile = state.userProfiles.find((p) => p.userId === userId);
        if (!profile) {
          throw new Error('USER_NOT_FOUND');
        }
        const nowIso = new Date().toISOString();
        profile.phoneNumber = challenge.phoneNumber;
        profile.phoneVerifiedAt = nowIso;
        profile.updatedAt = nowIso;

        writeAuditLog(state, 'user', userId, 'user.phone_verified', 'user_profiles', userId, {
          maskedPhone: maskPhoneNumber(challenge.phoneNumber),
        });

        return profile;
      });

      res.json({
        ok: true,
        phoneNumber: updated.phoneNumber,
        phoneVerifiedAt: updated.phoneVerifiedAt,
        profile: updated,
      });
    } catch (err) {
      if (err instanceof Error && err.message === 'PHONE_IN_USE') {
        return res.status(409).json({
          error: 'PHONE_IN_USE',
          message: 'This phone number is already verified on another account.',
        });
      }
      console.error('User phone verify-otp error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to verify phone number.' });
    }
  });

  // --------------------------------------------------------------------------
  // Admin OTPIQ Test Send Endpoint
  // --------------------------------------------------------------------------
  app.post('/api/admin/otp/test', requireAdmin, async (req: Request, res: Response) => {
    if (!isOtpiqConfigured()) {
      return res.status(503).json({
        error: 'OTPIQ_NOT_CONFIGURED',
        message: 'Add OTPIQ_API_KEY in AI Studio Settings -> Secrets first.',
      });
    }

    const normalizedPhone = normalizeOtpiqPhone(req.body?.phoneNumber);
    if (!normalizedPhone) {
      return res.status(400).json({
        error: 'INVALID_PHONE',
        message: 'Enter a valid destination phone number (e.g. 07729298910 or 9647729298910).',
      });
    }

    const savedSettings = await db.read((state) => state.salesSettings);
    const provider = resolveOtpProvider(
      typeof req.body?.provider === 'string' ? req.body.provider : savedSettings.otpProvider
    );
    const code = generateOtpCode();

    const result = await sendOtpiqVerificationCode({
      phoneNumber: normalizedPhone,
      verificationCode: code,
      provider,
    });

    await db.withTransaction((state) => {
      writeAuditLog(state, 'admin', null, 'admin.otp_test', 'sales_settings', 1, {
        maskedPhone: maskPhoneNumber(normalizedPhone),
        provider,
        ok: result.ok,
        status: result.status,
      });
    });

    if (!result.ok) {
      return res.status(result.status >= 400 && result.status < 500 ? 400 : 502).json({
        error: 'OTPIQ_SEND_FAILED',
        message: result.errorMessage || 'Failed to send test OTP.',
        otpiqResponse: result.data ?? null,
      });
    }

    res.json({
      ok: true,
      maskedPhone: maskPhoneNumber(normalizedPhone),
      provider,
      otpiqResponse: result.data ?? null,
    });
  });
}
