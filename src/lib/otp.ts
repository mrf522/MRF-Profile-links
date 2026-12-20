import type { LocaleCode, OtpProvider } from '../types';

export function normalizePhonePreview(raw: string): string | null {
  const ascii = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .trim();
  if (!ascii) return null;
  let digits = ascii.replace(/[^0-9]/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) {
    digits = digits.slice(2);
  }
  if (digits.startsWith('07') && digits.length === 11) {
    digits = `964${digits.slice(1)}`;
  } else if (digits.startsWith('7') && digits.length === 10) {
    digits = `964${digits}`;
  }
  if (!/^[1-9][0-9]{8,14}$/.test(digits)) {
    return null;
  }
  return digits;
}

export function getOtpProviderLabel(provider: OtpProvider | undefined, locale: LocaleCode): string {
  const isAr = locale === 'ar';
  switch (provider) {
    case 'whatsapp':
      return isAr ? 'واتساب فقط' : 'WhatsApp only';
    case 'sms':
      return isAr ? 'رسالة SMS فقط' : 'SMS only';
    case 'whatsapp-sms':
    default:
      return isAr ? 'واتساب + SMS احتياطي' : 'WhatsApp + SMS fallback';
  }
}
