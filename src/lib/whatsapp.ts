export function normalizePhoneForWhatsApp(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    return digits.slice(2);
  }
  // Normalize Iraqi local mobile format (e.g. 07729298910 -> 9647729298910)
  if (digits.length === 11 && digits.startsWith('07')) {
    return `964${digits.slice(1)}`;
  }
  if (digits.length === 10 && digits.startsWith('7')) {
    return `964${digits}`;
  }
  return digits;
}

export function buildWhatsAppUrl(rawPhone: string, message?: string): string | null {
  const normalized = normalizePhoneForWhatsApp(rawPhone);
  if (!normalized || normalized.length < 8) return null;
  if (message && message.trim()) {
    return `https://wa.me/${normalized}?text=${encodeURIComponent(message.trim())}`;
  }
  return `https://wa.me/${normalized}`;
}

export function buildTelegramUrl(rawHandle: string): string | null {
  const clean = rawHandle
    .trim()
    .replace(/^https?:\/\/(t\.me|telegram\.me)\//i, '')
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9_]/g, '');
  if (!clean) return null;
  return `https://t.me/${clean}`;
}
