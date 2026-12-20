import crypto from 'node:crypto';
import type { OtpProvider } from './db.ts';
import { signValue } from './security.ts';

const OTPIQ_API_URL = 'https://api.otpiq.com/api/sms';
const OTPIQ_TIMEOUT_MS = 12000;

export function convertArabicDigits(input: string): string {
  return input
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
}

export function normalizeOtpiqPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const ascii = convertArabicDigits(raw).trim();
  if (!ascii) return null;

  let digits = ascii.replace(/[^0-9]/g, '');
  if (!digits) return null;

  // Strip international 00 prefix if entered
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }

  // Normalize local Iraqi mobile format: 07XXXXXXXXX -> 9647XXXXXXXXX
  if (digits.startsWith('07') && digits.length === 11) {
    digits = `964${digits.slice(1)}`;
  } else if (digits.startsWith('7') && digits.length === 10) {
    digits = `964${digits}`;
  }

  if (digits.startsWith('0')) {
    return null;
  }
  if (!/^[1-9][0-9]{8,14}$/.test(digits)) {
    return null;
  }
  return digits;
}

export function maskPhoneNumber(phone: string): string {
  const digits = normalizeOtpiqPhone(phone) || String(phone || '').replace(/[^0-9]/g, '');
  if (digits.length <= 6) return `+${digits}`;
  return `+${digits.slice(0, 4)}••••${digits.slice(-4)}`;
}

export function isOtpiqConfigured(): boolean {
  return Boolean(process.env.OTPIQ_API_KEY?.trim());
}

export function resolveOtpProvider(settingProvider?: string | null): OtpProvider {
  if (settingProvider === 'whatsapp' || settingProvider === 'sms' || settingProvider === 'whatsapp-sms') {
    return settingProvider;
  }
  const envProvider = process.env.OTPIQ_PROVIDER?.trim();
  if (envProvider === 'whatsapp' || envProvider === 'sms' || envProvider === 'whatsapp-sms') {
    return envProvider;
  }
  return 'whatsapp-sms';
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(challengeId: string, code: string): string {
  return signValue(`otp:${challengeId}:${code.trim()}`);
}

export function verifyOtpHash(challengeId: string, code: string, expectedHash: string): boolean {
  const cleanCode = convertArabicDigits(code).replace(/\s+/g, '').trim();
  if (!/^\d{4,10}$/.test(cleanCode)) return false;
  const candidate = Buffer.from(hashOtpCode(challengeId, cleanCode), 'utf8');
  const expected = Buffer.from(expectedHash, 'utf8');
  if (candidate.length !== expected.length) return false;
  return crypto.timingSafeEqual(candidate, expected);
}

export interface OtpiqSendResult {
  ok: boolean;
  status: number;
  data?: unknown;
  errorMessage?: string;
}

export async function sendOtpiqVerificationCode(params: {
  phoneNumber: string;
  verificationCode: string;
  provider?: OtpProvider;
}): Promise<OtpiqSendResult> {
  const apiKey = process.env.OTPIQ_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      errorMessage: 'OTPIQ_API_KEY is not configured in server secrets.',
    };
  }

  const normalizedPhone = normalizeOtpiqPhone(params.phoneNumber);
  if (!normalizedPhone) {
    return {
      ok: false,
      status: 400,
      errorMessage: 'Invalid international phone number.',
    };
  }

  const provider = resolveOtpProvider(params.provider);

  try {
    const response = await fetch(OTPIQ_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        phoneNumber: normalizedPhone,
        smsType: 'verification',
        provider,
        verificationCode: params.verificationCode,
      }),
      signal: AbortSignal.timeout(OTPIQ_TIMEOUT_MS),
    });

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      const apiMsg =
        parsed && typeof parsed === 'object' && 'message' in parsed
          ? String((parsed as { message?: unknown }).message || '')
          : typeof parsed === 'string'
            ? parsed
            : `OTPIQ HTTP ${response.status}`;
      return {
        ok: false,
        status: response.status,
        data: parsed,
        errorMessage: apiMsg || 'Failed to send verification code via OTPIQ.',
      };
    }

    return {
      ok: true,
      status: response.status,
      data: parsed,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Network error calling OTPIQ';
    return {
      ok: false,
      status: 502,
      errorMessage: msg,
    };
  }
}
