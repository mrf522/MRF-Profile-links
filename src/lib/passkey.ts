import {
  browserSupportsWebAuthn,
  startAuthentication,
  startRegistration,
  type PublicKeyCredentialCreationOptionsJSON,
  type PublicKeyCredentialRequestOptionsJSON,
} from '@simplewebauthn/browser';
import { apiRequest, ApiError } from './api';
import type { LocaleCode, PasskeyItem, UserSummary } from '../types';

export function isPasskeySupported(): boolean {
  try {
    return typeof window !== 'undefined' && browserSupportsWebAuthn();
  } catch {
    return false;
  }
}

export function formatPasskeyError(err: unknown, locale: LocaleCode): string {
  const isAr = locale === 'ar';
  if (err instanceof ApiError) {
    return err.message;
  }
  if (err instanceof Error) {
    if (err.name === 'NotAllowedError') {
      const inIframe = typeof window !== 'undefined' && window.self !== window.top;
      if (inIframe) {
        return isAr
          ? 'قد يحظر المتصفح البصمة داخل نافذة المعاينة المدمجة، أو تم إلغاء الطلب. افتح التطبيق في تبويب مستقل وحاول مجدداً.'
          : 'Biometric prompt was cancelled or blocked inside this embedded preview frame. Open the app in its own tab and try again.';
      }
      return isAr
        ? 'تم إلغاء عملية التحقق بالبصمة أو انتهت المهلة.'
        : 'Biometric verification was cancelled or timed out.';
    }
    if (err.name === 'SecurityError') {
      return isAr
        ? 'مفاتيح المرور غير متاحة على هذا النطاق. افتح التطبيق عبر رابط HTTPS مستقل.'
        : 'Passkeys are not available on this frame or domain. Open the app directly via HTTPS.';
    }
    if (err.name === 'InvalidStateError') {
      return isAr
        ? 'هذا الجهاز مسجّل بالفعل كمفتاح مرور في حسابك.'
        : 'This device is already registered as a passkey on your account.';
    }
    if (err.name === 'NotSupportedError') {
      return isAr
        ? 'متصفحك أو جهازك لا يدعم تسجيل الدخول بالبصمة (WebAuthn).'
        : 'Your browser or device does not support WebAuthn passkeys.';
    }
    return err.message;
  }
  return isAr ? 'تعذر إتمام التحقق بالبصمة.' : 'Biometric authentication failed.';
}

export async function loginWithPasskey(
  email?: string
): Promise<{ token: string } & UserSummary> {
  const { challengeId, options } = await apiRequest<{
    challengeId: string;
    options: PublicKeyCredentialRequestOptionsJSON;
  }>('/api/auth/passkeys/login/options', {
    method: 'POST',
    body: email && email.trim() ? { email: email.trim().toLowerCase() } : {},
  });

  const assertion = await startAuthentication({ optionsJSON: options });

  return apiRequest<{ token: string } & UserSummary>('/api/auth/passkeys/login/verify', {
    method: 'POST',
    body: { challengeId, response: assertion },
  });
}

export async function registerNewPasskey(
  token: string,
  label: string
): Promise<{ ok: boolean; passkey: PasskeyItem }> {
  const { challengeId, options } = await apiRequest<{
    challengeId: string;
    options: PublicKeyCredentialCreationOptionsJSON;
  }>('/api/auth/passkeys/register/options', {
    method: 'POST',
    token,
    body: {},
  });

  const attestation = await startRegistration({ optionsJSON: options });

  return apiRequest<{ ok: boolean; passkey: PasskeyItem }>('/api/auth/passkeys/register/verify', {
    method: 'POST',
    token,
    body: { challengeId, response: attestation, label },
  });
}
