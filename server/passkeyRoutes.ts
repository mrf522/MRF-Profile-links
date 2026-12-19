import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
  type AuthenticatorTransport,
  type AuthenticationResponseJSON,
  type RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { db, type StoreState, type UserPasskeyRecord } from './db.ts';
import { hashIp } from './security.ts';

interface RouteRegistrar {
  get: (routePath: string, ...handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>) => unknown;
  post: (routePath: string, ...handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>) => unknown;
  delete: (routePath: string, ...handlers: Array<(req: Request, res: Response, next: NextFunction) => unknown>) => unknown;
}

interface AuthenticatedRequest extends Request {
  authRole?: 'user' | 'admin';
  authUserId?: number;
}

interface PasskeyRouteDeps {
  requireUser: (req: AuthenticatedRequest, res: Response, next: NextFunction) => void;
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
  setUserSessionCookie?: (res: Response, req: Request, token: string) => void;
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

interface PendingChallenge {
  challenge: string;
  type: 'register' | 'login';
  userId?: number;
  rpID: string;
  expectedOrigin: string;
  expiresAt: number;
}

const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const RP_NAME = 'MRF-QR';
const pendingChallenges = new Map<string, PendingChallenge>();

function pruneExpiredChallenges(): void {
  const now = Date.now();
  for (const [id, entry] of pendingChallenges.entries()) {
    if (entry.expiresAt <= now) {
      pendingChallenges.delete(id);
    }
  }
}

function resolveHostAndOrigin(req: Request): { rpID: string; expectedOrigin: string } {
  const rawHostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost')
    .split(',')[0]
    .trim();
  const safeHost = rawHostHeader.replace(/[^a-zA-Z0-9.:[\]-]/g, '') || 'localhost';
  const hostname = safeHost.split(':')[0].toLowerCase() || 'localhost';

  const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();
  const safeProto = protoHeader === 'http' ? 'http' : 'https';

  const requestOriginHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (requestOriginHeader) {
    try {
      const parsed = new URL(requestOriginHeader);
      const originHostname = parsed.hostname.toLowerCase();
      if (
        (parsed.protocol === 'https:' || parsed.protocol === 'http:') &&
        originHostname === hostname
      ) {
        return { rpID: hostname, expectedOrigin: parsed.origin };
      }
    } catch {
      // Fall back to derived host origin below
    }
  }

  return {
    rpID: hostname,
    expectedOrigin: `${safeProto}://${safeHost}`,
  };
}

function inferDeviceLabel(userAgent: string): string {
  const ua = userAgent.toLowerCase();
  if (/iphone|ipad/.test(ua)) return 'Apple Face ID / Touch ID';
  if (/macintosh|mac os x/.test(ua)) return 'Mac Touch ID / Passkey';
  if (/windows/.test(ua)) return 'Windows Hello';
  if (/android/.test(ua)) return 'Android Biometric Passkey';
  return 'Passkey Device';
}

function sanitizeLabel(input: unknown, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const cleaned = input.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);
  return cleaned || fallback;
}

function serializePasskeyPublic(pk: UserPasskeyRecord) {
  return {
    id: pk.id,
    label: pk.label,
    deviceType: pk.deviceType,
    backedUp: pk.backedUp,
    transports: pk.transports,
    createdAt: pk.createdAt,
    lastUsedAt: pk.lastUsedAt,
  };
}

function toBase64Url(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64url');
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  const buf = Buffer.from(value, 'base64url');
  const out = new Uint8Array(buf.byteLength);
  out.set(buf);
  return out;
}

export function registerPasskeyRoutes(app: RouteRegistrar, deps: PasskeyRouteDeps): void {
  const {
    requireUser,
    getClientIp,
    checkAndIncrementRateLimit,
    resetRateLimit,
    createSession,
    setUserSessionCookie,
    serializeUserSummary,
    writeAuditLog,
  } = deps;

  // List the signed-in user's registered passkeys (public metadata only)
  app.get('/api/auth/passkeys', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const items = await db.read((state) =>
        state.userPasskeys
          .filter((pk) => pk.userId === req.authUserId)
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          .map(serializePasskeyPublic)
      );
      res.json({ passkeys: items });
    } catch (err) {
      console.error('List passkeys error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to load passkeys' });
    }
  });

  // Start WebAuthn passkey registration for the authenticated user
  app.post(
    '/api/auth/passkeys/register/options',
    requireUser,
    async (req: AuthenticatedRequest, res: Response) => {
      pruneExpiredChallenges();
      try {
        const { rpID, expectedOrigin } = resolveHostAndOrigin(req);
        const userId = req.authUserId!;

        const data = await db.withTransaction((state) => {
          const rl = checkAndIncrementRateLimit(
            state,
            `passkey_reg:${userId}`,
            15,
            15 * 60 * 1000,
            10 * 60 * 1000
          );
          if (!rl.allowed) {
            throw new Error(`RATE_LIMITED:${rl.retryAfterSec}`);
          }
          const user = state.users.find((u) => u.id === userId);
          if (!user) throw new Error('USER_NOT_FOUND');
          const profile = state.userProfiles.find((p) => p.userId === userId);
          const existing = state.userPasskeys.filter((pk) => pk.userId === userId);
          if (existing.length >= 10) {
            throw new Error('MAX_PASSKEYS');
          }
          return { user, profile, existing };
        });

        const options = await generateRegistrationOptions({
          rpName: RP_NAME,
          rpID,
          userName: data.user.email,
          userDisplayName: data.profile?.fullName || data.user.email,
          userID: fromBase64Url(Buffer.from(data.user.uuid, 'utf8').toString('base64url')),
          attestationType: 'none',
          excludeCredentials: data.existing.map((pk) => ({
            id: pk.credentialId,
            transports: pk.transports as AuthenticatorTransport[],
          })),
          authenticatorSelection: {
            residentKey: 'preferred',
            userVerification: 'preferred',
          },
        });

        const challengeId = crypto.randomBytes(24).toString('base64url');
        pendingChallenges.set(challengeId, {
          challenge: options.challenge,
          type: 'register',
          userId,
          rpID,
          expectedOrigin,
          expiresAt: Date.now() + CHALLENGE_TTL_MS,
        });

        res.json({ challengeId, options });
      } catch (err) {
        if (err instanceof Error) {
          if (err.message.startsWith('RATE_LIMITED:')) {
            return res.status(429).json({
              error: 'RATE_LIMITED',
              message: 'Too many passkey setup attempts. Please wait a moment.',
            });
          }
          if (err.message === 'MAX_PASSKEYS') {
            return res.status(400).json({
              error: 'MAX_PASSKEYS',
              message: 'You can register up to 10 passkeys per account.',
            });
          }
          if (err.message === 'USER_NOT_FOUND') {
            return res.status(404).json({ error: 'NOT_FOUND', message: 'User not found' });
          }
        }
        console.error('Passkey register options error:', err);
        res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to prepare biometric setup' });
      }
    }
  );

  // Verify registration response and persist the passkey public key
  app.post(
    '/api/auth/passkeys/register/verify',
    requireUser,
    async (req: AuthenticatedRequest, res: Response) => {
      pruneExpiredChallenges();
      const { challengeId, response, label } = req.body ?? {};
      const userId = req.authUserId!;

      if (typeof challengeId !== 'string' || !response || typeof response !== 'object') {
        return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Invalid passkey payload' });
      }

      const pending = pendingChallenges.get(challengeId);
      // Always consume the challenge immediately to prevent replay attacks
      pendingChallenges.delete(challengeId);

      if (
        !pending ||
        pending.type !== 'register' ||
        pending.userId !== userId ||
        pending.expiresAt <= Date.now()
      ) {
        return res.status(400).json({
          error: 'CHALLENGE_EXPIRED',
          message: 'Passkey setup session expired. Please try again.',
        });
      }

      try {
        const verification = await verifyRegistrationResponse({
          response: response as RegistrationResponseJSON,
          expectedChallenge: pending.challenge,
          expectedOrigin: pending.expectedOrigin,
          expectedRPID: pending.rpID,
          requireUserVerification: false,
        });

        if (!verification.verified || !verification.registrationInfo) {
          return res.status(400).json({
            error: 'VERIFICATION_FAILED',
            message: 'Could not verify this passkey.',
          });
        }

        const { credential, credentialDeviceType, credentialBackedUp } =
          verification.registrationInfo;
        const deviceLabel = sanitizeLabel(
          label,
          inferDeviceLabel(String(req.headers['user-agent'] || ''))
        );
        const nowIso = new Date().toISOString();

        const created = await db.withTransaction((state) => {
          const duplicate = state.userPasskeys.find((pk) => pk.credentialId === credential.id);
          if (duplicate) {
            throw new Error('PASSKEY_EXISTS');
          }
          const newRecord: UserPasskeyRecord = {
            id: db.nextId('userPasskeys'),
            userId,
            credentialId: credential.id,
            publicKey: toBase64Url(credential.publicKey),
            counter: credential.counter,
            deviceType: credentialDeviceType === 'singleDevice' ? 'singleDevice' : 'multiDevice',
            backedUp: Boolean(credentialBackedUp),
            transports: Array.isArray(credential.transports) ? credential.transports : [],
            label: deviceLabel,
            createdAt: nowIso,
            lastUsedAt: null,
          };
          state.userPasskeys.push(newRecord);
          writeAuditLog(state, 'user', userId, 'passkey.registered', 'user_passkeys', newRecord.id, {
            label: deviceLabel,
            deviceType: newRecord.deviceType,
          });
          return serializePasskeyPublic(newRecord);
        });

        res.status(201).json({ ok: true, passkey: created });
      } catch (err) {
        if (err instanceof Error && err.message === 'PASSKEY_EXISTS') {
          return res.status(409).json({
            error: 'PASSKEY_EXISTS',
            message: 'This device passkey is already registered.',
          });
        }
        console.error('Passkey register verify error:', err);
        res.status(400).json({
          error: 'VERIFICATION_FAILED',
          message: 'Passkey registration could not be verified.',
        });
      }
    }
  );

  // Remove a registered passkey belonging to the signed-in user
  app.delete('/api/auth/passkeys/:id', requireUser, async (req: AuthenticatedRequest, res: Response) => {
    const passkeyId = Number(req.params.id);
    if (!Number.isInteger(passkeyId) || passkeyId <= 0) {
      return res.status(400).json({ error: 'INVALID_ID', message: 'Invalid passkey ID' });
    }

    try {
      const removed = await db.withTransaction((state) => {
        const idx = state.userPasskeys.findIndex(
          (pk) => pk.id === passkeyId && pk.userId === req.authUserId
        );
        if (idx === -1) return null;
        const [deleted] = state.userPasskeys.splice(idx, 1);
        writeAuditLog(state, 'user', req.authUserId!, 'passkey.removed', 'user_passkeys', deleted.id, {
          label: deleted.label,
        });
        return deleted;
      });

      if (!removed) {
        return res.status(404).json({ error: 'NOT_FOUND', message: 'Passkey not found' });
      }
      res.json({ ok: true, deletedId: removed.id });
    } catch (err) {
      console.error('Delete passkey error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to remove passkey' });
    }
  });

  // Start WebAuthn passkey authentication (supports optional email or 1-tap discoverable login)
  app.post('/api/auth/passkeys/login/options', async (req: Request, res: Response) => {
    pruneExpiredChallenges();
    const ipHash = hashIp(getClientIp(req));
    const normalizedEmail =
      typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';

    try {
      const { rpID, expectedOrigin } = resolveHostAndOrigin(req);

      const allowCredentials = await db.withTransaction((state) => {
        const rl = checkAndIncrementRateLimit(
          state,
          `passkey_login:${ipHash}`,
          20,
          15 * 60 * 1000,
          10 * 60 * 1000
        );
        if (!rl.allowed) {
          throw new Error(`RATE_LIMITED:${rl.retryAfterSec}`);
        }
        if (!normalizedEmail) {
          return undefined;
        }
        const user = state.users.find((u) => u.email === normalizedEmail);
        if (!user) {
          // Keep response indistinguishable from discoverable flow to prevent email enumeration
          return undefined;
        }
        const creds = state.userPasskeys.filter((pk) => pk.userId === user.id);
        if (creds.length === 0) {
          return undefined;
        }
        return creds.map((pk) => ({
          id: pk.credentialId,
          transports: pk.transports as AuthenticatorTransport[],
        }));
      });

      const options = await generateAuthenticationOptions({
        rpID,
        userVerification: 'preferred',
        allowCredentials,
      });

      const challengeId = crypto.randomBytes(24).toString('base64url');
      pendingChallenges.set(challengeId, {
        challenge: options.challenge,
        type: 'login',
        rpID,
        expectedOrigin,
        expiresAt: Date.now() + CHALLENGE_TTL_MS,
      });

      res.json({ challengeId, options });
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('RATE_LIMITED:')) {
        return res.status(429).json({
          error: 'RATE_LIMITED',
          message: 'Too many biometric sign-in attempts. Try again later.',
        });
      }
      console.error('Passkey login options error:', err);
      res.status(500).json({ error: 'SERVER_ERROR', message: 'Failed to start biometric sign-in' });
    }
  });

  // Verify WebAuthn assertion and create an authenticated user session
  app.post('/api/auth/passkeys/login/verify', async (req: Request, res: Response) => {
    pruneExpiredChallenges();
    const { challengeId, response } = req.body ?? {};
    const ipHash = hashIp(getClientIp(req));

    if (
      typeof challengeId !== 'string' ||
      !response ||
      typeof response !== 'object' ||
      typeof (response as AuthenticationResponseJSON).id !== 'string'
    ) {
      return res.status(400).json({ error: 'INVALID_REQUEST', message: 'Invalid biometric payload' });
    }

    const pending = pendingChallenges.get(challengeId);
    // Consume challenge immediately so assertions cannot be replayed
    pendingChallenges.delete(challengeId);

    if (!pending || pending.type !== 'login' || pending.expiresAt <= Date.now()) {
      return res.status(400).json({
        error: 'CHALLENGE_EXPIRED',
        message: 'Sign-in request expired. Please try again.',
      });
    }

    const authResponse = response as AuthenticationResponseJSON;

    try {
      const lookup = await db.read((state) => {
        const passkey = state.userPasskeys.find((pk) => pk.credentialId === authResponse.id);
        if (!passkey) return null;
        const user = state.users.find((u) => u.id === passkey.userId);
        if (!user) return null;
        return { passkey, user };
      });

      if (!lookup) {
        return res.status(401).json({
          error: 'PASSKEY_NOT_FOUND',
          message: 'No registered MRF-QR account matches this passkey.',
        });
      }
      if (lookup.user.status === 'suspended') {
        return res.status(403).json({
          error: 'ACCOUNT_SUSPENDED',
          message: 'Account is suspended',
        });
      }
      if (lookup.user.lockedUntil && new Date(lookup.user.lockedUntil).getTime() > Date.now()) {
        return res.status(429).json({
          error: 'ACCOUNT_LOCKED',
          message: 'Account temporarily locked due to failed logins',
        });
      }

      const verification = await verifyAuthenticationResponse({
        response: authResponse,
        expectedChallenge: pending.challenge,
        expectedOrigin: pending.expectedOrigin,
        expectedRPID: pending.rpID,
        credential: {
          id: lookup.passkey.credentialId,
          publicKey: fromBase64Url(lookup.passkey.publicKey),
          counter: lookup.passkey.counter,
          transports: lookup.passkey.transports as AuthenticatorTransport[],
        },
        requireUserVerification: false,
      });

      if (!verification.verified) {
        return res.status(401).json({
          error: 'VERIFICATION_FAILED',
          message: 'Biometric verification failed.',
        });
      }

      const newCounter = verification.authenticationInfo.newCounter;
      const nowIso = new Date().toISOString();

      const summary = await db.withTransaction((state) => {
        const pk = state.userPasskeys.find((item) => item.id === lookup.passkey.id);
        if (pk) {
          pk.counter = newCounter;
          pk.lastUsedAt = nowIso;
        }
        const user = state.users.find((u) => u.id === lookup.user.id);
        if (user) {
          user.failedLoginAttempts = 0;
          user.lockedUntil = null;
          user.lastLoginAt = nowIso;
        }
        resetRateLimit(state, `passkey_login:${ipHash}`);
        resetRateLimit(state, `login:${ipHash}`);
        writeAuditLog(state, 'user', lookup.user.id, 'auth.passkey_login', 'user_passkeys', lookup.passkey.id, {
          label: lookup.passkey.label,
        });
        return serializeUserSummary(state, lookup.user.id);
      });

      if (!summary.user) {
        return res.status(401).json({ error: 'INVALID_CREDENTIALS', message: 'User not found' });
      }

      const token = createSession('user', summary.user.id);
      setUserSessionCookie?.(res, req, token);
      res.json({ token, ...summary });
    } catch (err) {
      console.error('Passkey login verify error:', err);
      res.status(401).json({
        error: 'VERIFICATION_FAILED',
        message: 'Could not complete biometric sign-in.',
      });
    }
  });
}
