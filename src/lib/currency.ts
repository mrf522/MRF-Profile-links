import type { LocaleCode } from '../types';

export type SupportedCurrency = 'USD' | 'IQD';

export const DEFAULT_USD_TO_IQD_RATE = 1500;

export function normalizeCurrency(value?: string | null): SupportedCurrency {
  return String(value || 'USD').trim().toUpperCase() === 'IQD' ? 'IQD' : 'USD';
}

export function formatPrice(
  amountCents: number,
  currency: string | undefined | null,
  locale: LocaleCode = 'en',
  options?: { compact?: boolean }
): string {
  const code = normalizeCurrency(currency);
  const safeCents = Number.isFinite(amountCents) ? Math.max(0, amountCents) : 0;

  if (code === 'IQD') {
    const dinars = Math.round(safeCents / 100);
    const formatted = dinars.toLocaleString('en-US', {
      maximumFractionDigits: 0,
    });
    return locale === 'ar' ? `${formatted} د.ع` : `${formatted} IQD`;
  }

  const dollars = safeCents / 100;
  const isWhole = Math.round(safeCents) % 100 === 0;
  if (options?.compact && isWhole) {
    return `$${dollars.toFixed(0)}`;
  }
  return `$${dollars.toLocaleString('en-US', {
    minimumFractionDigits: isWhole && options?.compact ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatPriceInputValue(amountCents: number, currency: SupportedCurrency): string {
  const safeCents = Number.isFinite(amountCents) ? Math.max(0, amountCents) : 0;
  if (currency === 'IQD') {
    return String(Math.round(safeCents / 100));
  }
  return (safeCents / 100).toFixed(2);
}

export function parsePriceToCents(raw: string | number, currency: SupportedCurrency): number {
  const numeric = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(numeric) || numeric < 0) return 0;
  if (currency === 'IQD') {
    return Math.round(numeric) * 100;
  }
  return Math.round(numeric * 100);
}

export function convertPriceAmount(
  rawAmount: string | number,
  fromCurrency: SupportedCurrency,
  toCurrency: SupportedCurrency,
  usdToIqdRate: number = DEFAULT_USD_TO_IQD_RATE
): string {
  if (fromCurrency === toCurrency) return String(rawAmount);
  const numeric = Number(rawAmount);
  const rate = Number.isFinite(usdToIqdRate) && usdToIqdRate > 0 ? usdToIqdRate : DEFAULT_USD_TO_IQD_RATE;
  if (!Number.isFinite(numeric) || numeric <= 0) {
    return toCurrency === 'IQD' ? '0' : '0.00';
  }
  if (fromCurrency === 'USD' && toCurrency === 'IQD') {
    // Round to nearest 250 IQD (smallest common Iraqi banknote denomination)
    const converted = Math.round((numeric * rate) / 250) * 250;
    return String(Math.max(250, converted));
  }
  // IQD -> USD rounded to nearest $0.50 when >= $1
  const usd = numeric / rate;
  if (usd >= 1) {
    return (Math.round(usd * 2) / 2).toFixed(2);
  }
  return usd.toFixed(2);
}

export function currencyLabel(currency: SupportedCurrency, locale: LocaleCode): string {
  if (currency === 'IQD') {
    return locale === 'ar' ? 'دينار عراقي (د.ع)' : 'IQD (د.ع)';
  }
  return locale === 'ar' ? 'دولار (USD)' : 'USD ($)';
}

export function currencyShortLabel(currency: SupportedCurrency, locale: LocaleCode): string {
  if (currency === 'IQD') {
    return locale === 'ar' ? 'د.ع' : 'IQD';
  }
  return 'USD';
}
