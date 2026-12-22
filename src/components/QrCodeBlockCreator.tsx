import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import QRCode from 'qrcode';
import {
  AppWindow,
  Barcode,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Contact,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Link2,
  Mail,
  MapPin,
  MessageSquareText,
  Plus,
  QrCode,
  ReceiptText,
  ScanLine,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type { BioButtonDesign, LocaleCode } from '../types';
import type { BioThemeConfig } from '../lib/bioThemes';
import { LocationMapPicker } from './LocationMapPicker';

export type QrContentKind =
  | 'text'
  | 'url'
  | 'wifi'
  | 'contact'
  | 'location'
  | 'sms'
  | 'email'
  | 'app'
  | 'barcode'
  | 'invoice';

export const BARCODE128_PREFIX = 'BARCODE128:';

// Complete ISO/IEC 15417 Code-128 pattern table (indices 0..106)
// Symbols 0..105 have 6 bar/space widths summing to 11; symbol 106 (STOP) has 7 widths summing to 13.
const CODE128_PATTERNS: readonly string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

export function isBarcodePayload(raw: string): boolean {
  return (raw || '').startsWith(BARCODE128_PREFIX);
}

export function stripBarcodePrefix(raw: string): string {
  return isBarcodePayload(raw) ? raw.slice(BARCODE128_PREFIX.length) : raw;
}

export function buildCode128SvgMarkup(rawText: string, fgHex = '#0F172A', bgHex = '#FFFFFF'): string {
  const clean = stripBarcodePrefix(rawText).replace(/[^\x20-\x7E]/g, '').slice(0, 64) || 'MRF-QR';
  const codes: number[] = [104];
  let checksum = 104;
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i) - 32;
    codes.push(code);
    checksum += code * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106);

  const barWidth = 2;
  const barHeight = 76;
  const quiet = 14;
  let x = quiet;
  const rects: string[] = [];

  for (const sym of codes) {
    const pat = CODE128_PATTERNS[sym] || CODE128_PATTERNS[0];
    for (let i = 0; i < pat.length; i += 1) {
      const w = Number(pat[i]) * barWidth;
      if (i % 2 === 0) {
        rects.push(`<rect x="${x}" y="8" width="${w}" height="${barHeight}" fill="${fgHex}"/>`);
      }
      x += w;
    }
  }

  const totalWidth = x + quiet;
  const safeLabel = clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalWidth} 108" width="${totalWidth}" height="108" role="img" aria-label="${safeLabel}"><rect width="${totalWidth}" height="108" fill="${bgHex}"/>${rects.join('')}<text x="${totalWidth / 2}" y="100" text-anchor="middle" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="12" font-weight="600" fill="${fgHex}">${safeLabel}</text></svg>`;
}

export function Code128BarcodeSvg({
  value,
  className = '',
}: {
  value: string;
  className?: string;
}) {
  const clean = stripBarcodePrefix(value).replace(/[^\x20-\x7E]/g, '').slice(0, 64) || 'MRF-QR';
  const { totalWidth, bars } = useMemo(() => {
    const codes: number[] = [104];
    let checksum = 104;
    for (let i = 0; i < clean.length; i += 1) {
      const code = clean.charCodeAt(i) - 32;
      codes.push(code);
      checksum += code * (i + 1);
    }
    codes.push(checksum % 103);
    codes.push(106);

    const barWidth = 2;
    const quiet = 14;
    let x = quiet;
    const out: Array<{ x: number; w: number }> = [];
    for (const sym of codes) {
      const pat = CODE128_PATTERNS[sym] || CODE128_PATTERNS[0];
      for (let i = 0; i < pat.length; i += 1) {
        const w = Number(pat[i]) * barWidth;
        if (i % 2 === 0) out.push({ x, w });
        x += w;
      }
    }
    return { totalWidth: x + quiet, bars: out };
  }, [clean]);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${totalWidth} 108`}
      className={className || 'mrf-qr-plate w-full max-w-[280px] h-auto rounded-lg bg-white'}
      role="img"
      aria-label={clean}
    >
      <rect width={totalWidth} height="108" fill="#FFFFFF" />
      {bars.map((b, i) => (
        <rect key={`${b.x}-${i}`} x={b.x} y="8" width={b.w} height="76" fill="#0F172A" />
      ))}
      <text
        x={totalWidth / 2}
        y="100"
        textAnchor="middle"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fontSize="12"
        fontWeight="600"
        fill="#0F172A"
      >
        {clean}
      </text>
    </svg>
  );
}

function encodeZatcaTlv(fields: Array<{ tag: number; value: string }>): string {
  const encoder = new TextEncoder();
  const chunks: number[] = [];
  for (const field of fields) {
    const valBytes = encoder.encode(field.value);
    const len = Math.min(valBytes.length, 255);
    chunks.push(field.tag, len);
    for (let i = 0; i < len; i += 1) chunks.push(valBytes[i]);
  }
  let binary = '';
  for (const byte of chunks) binary += String.fromCharCode(byte);
  return typeof btoa === 'function' ? btoa(binary) : '';
}

function decodeZatcaTlv(base64: string): Record<number, string> | null {
  try {
    if (typeof atob !== 'function' || !/^[A-Za-z0-9+/=]{16,}$/.test(base64.trim())) return null;
    const bin = atob(base64.trim());
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    const decoder = new TextDecoder('utf-8', { fatal: false });
    const out: Record<number, string> = {};
    let idx = 0;
    while (idx + 2 <= bytes.length) {
      const tag = bytes[idx];
      const len = bytes[idx + 1];
      idx += 2;
      if (tag < 1 || tag > 9 || idx + len > bytes.length) return null;
      out[tag] = decoder.decode(bytes.slice(idx, idx + len));
      idx += len;
    }
    return out[1] ? out : null;
  } catch {
    return null;
  }
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:""])/g, '\\$1');
}

function unescapeWifiField(val: string): string {
  return val.replace(/\\([\\;,:""])/g, '$1');
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1200);
}

export interface ParsedQrField {
  label: string;
  value: string;
  mono?: boolean;
  copyable?: boolean;
}

export interface ParsedQrInfo {
  kind: QrContentKind;
  kindLabel: string;
  summary: string;
  openHref: string | null;
  openLabel: string;
  copyValue: string;
  fields: ParsedQrField[];
}

export function parseQrDetails(raw: string, locale: LocaleCode): ParsedQrInfo {
  const isAr = locale === 'ar';
  const v = (raw || '').trim();

  if (isBarcodePayload(v)) {
    const code = stripBarcodePrefix(v);
    return {
      kind: 'barcode',
      kindLabel: isAr ? 'رمز شريطي' : 'Barcode',
      summary: code,
      openHref: null,
      openLabel: '',
      copyValue: code,
      fields: [{ label: isAr ? 'قيمة الباركود' : 'Barcode Value', value: code, mono: true, copyable: true }],
    };
  }

  if (/^WIFI:/i.test(v)) {
    const body = v.slice(5).replace(/;;$/, '');
    const parts = body.match(/(?:\\.|[^;])+/g) || [];
    const map: Record<string, string> = {};
    for (const p of parts) {
      const colon = p.indexOf(':');
      if (colon > 0) map[p.slice(0, colon).toUpperCase()] = unescapeWifiField(p.slice(colon + 1));
    }
    const ssid = map.S || '';
    const pass = map.P || '';
    const sec = map.T || 'WPA';
    const fields: ParsedQrField[] = [];
    if (ssid) fields.push({ label: isAr ? 'اسم الشبكة' : 'Network', value: ssid, mono: true, copyable: true });
    if (pass) fields.push({ label: isAr ? 'كلمة المرور' : 'Password', value: pass, mono: true, copyable: true });
    fields.push({
      label: isAr ? 'الحماية' : 'Security',
      value: sec === 'nopass' ? (isAr ? 'مفتوحة' : 'Open') : sec,
    });
    return {
      kind: 'wifi',
      kindLabel: isAr ? 'شبكة WiFi' : 'WiFi',
      summary: ssid || (isAr ? 'امسح للاتصال بالشبكة' : 'Scan to join network'),
      openHref: null,
      openLabel: '',
      copyValue: pass || ssid,
      fields,
    };
  }

  if (/^BEGIN:VCARD/i.test(v)) {
    const fn = v.match(/^FN:(.+)$/im)?.[1]?.trim() || '';
    const org = v.match(/^ORG:(.+)$/im)?.[1]?.trim() || '';
    const tel = v.match(/^TEL[^:]*:(.+)$/im)?.[1]?.trim() || '';
    const email = v.match(/^EMAIL[^:]*:(.+)$/im)?.[1]?.trim() || '';
    const fields: ParsedQrField[] = [];
    if (fn) fields.push({ label: isAr ? 'الاسم' : 'Name', value: fn });
    if (org) fields.push({ label: isAr ? 'الجهة' : 'Organization', value: org });
    if (tel) fields.push({ label: isAr ? 'الهاتف' : 'Phone', value: tel, mono: true, copyable: true });
    if (email) fields.push({ label: isAr ? 'البريد' : 'Email', value: email, mono: true, copyable: true });
    return {
      kind: 'contact',
      kindLabel: isAr ? 'جهة اتصال' : 'Contact',
      summary: [fn, tel || email].filter(Boolean).join(' • ') || (isAr ? 'بطاقة اتصال' : 'Contact card'),
      openHref: tel ? `tel:${tel}` : email ? `mailto:${email}` : null,
      openLabel: tel ? (isAr ? 'اتصال' : 'Call') : isAr ? 'إرسال بريد' : 'Email',
      copyValue: tel || email || fn || v,
      fields,
    };
  }

  if (/^geo:/i.test(v)) {
    const coords = v.slice(4).split('?')[0].trim();
    const mapsUrl = `https://www.google.com/maps?q=${encodeURIComponent(coords)}`;
    return {
      kind: 'location',
      kindLabel: isAr ? 'موقع جغرافي' : 'Location',
      summary: coords,
      openHref: mapsUrl,
      openLabel: isAr ? 'فتح بالخريطة' : 'Open Map',
      copyValue: coords,
      fields: [{ label: isAr ? 'الإحداثيات' : 'Coordinates', value: coords, mono: true, copyable: true }],
    };
  }

  if (/^(SMSTO|sms):/i.test(v)) {
    const rest = v.replace(/^(SMSTO|sms):/i, '');
    const sep = rest.indexOf(':');
    const phone = sep >= 0 ? rest.slice(0, sep) : rest;
    const msg = sep >= 0 ? rest.slice(sep + 1) : '';
    const fields: ParsedQrField[] = [];
    if (phone) fields.push({ label: isAr ? 'الرقم' : 'Phone', value: phone, mono: true, copyable: true });
    if (msg) fields.push({ label: isAr ? 'الرسالة' : 'Message', value: msg });
    return {
      kind: 'sms',
      kindLabel: isAr ? 'رسالة SMS' : 'SMS',
      summary: phone || msg || (isAr ? 'رسالة نصية' : 'SMS message'),
      openHref: phone ? `sms:${phone}` : null,
      openLabel: isAr ? 'إرسال SMS' : 'Send SMS',
      copyValue: phone || msg,
      fields,
    };
  }

  if (/^mailto:/i.test(v)) {
    const withoutPrefix = v.slice(7);
    const [toPart, queryPart] = withoutPrefix.split('?');
    const params = new URLSearchParams(queryPart || '');
    const subj = params.get('subject') || '';
    const body = params.get('body') || '';
    const fields: ParsedQrField[] = [];
    if (toPart) fields.push({ label: isAr ? 'البريد' : 'To', value: toPart, mono: true, copyable: true });
    if (subj) fields.push({ label: isAr ? 'الموضوع' : 'Subject', value: subj });
    if (body) fields.push({ label: isAr ? 'النص' : 'Message', value: body });
    return {
      kind: 'email',
      kindLabel: isAr ? 'بريد إلكتروني' : 'Email',
      summary: toPart || subj,
      openHref: v,
      openLabel: isAr ? 'إرسال بريد' : 'Send Email',
      copyValue: toPart,
      fields,
    };
  }

  if (/^https?:\/\//i.test(v)) {
    const isApp = /play\.google\.com|apps\.apple\.com/i.test(v);
    let host = v;
    try {
      host = new URL(v).hostname.replace(/^www\./, '');
    } catch {
      host = v;
    }
    return {
      kind: isApp ? 'app' : 'url',
      kindLabel: isApp ? (isAr ? 'تطبيق' : 'App') : isAr ? 'رابط URL' : 'Link',
      summary: host,
      openHref: v,
      openLabel: isApp ? (isAr ? 'تحميل التطبيق' : 'Get App') : isAr ? 'فتح الرابط' : 'Open Link',
      copyValue: v,
      fields: [{ label: isAr ? 'الرابط' : 'URL', value: v, mono: true, copyable: true }],
    };
  }

  const tlv = decodeZatcaTlv(v);
  if (tlv) {
    const fields: ParsedQrField[] = [];
    if (tlv[1]) fields.push({ label: isAr ? 'البائع' : 'Seller', value: tlv[1] });
    if (tlv[2]) fields.push({ label: isAr ? 'الرقم الضريبي' : 'VAT No.', value: tlv[2], mono: true, copyable: true });
    if (tlv[4]) fields.push({ label: isAr ? 'الإجمالي' : 'Total', value: tlv[4], mono: true });
    if (tlv[5]) fields.push({ label: isAr ? 'الضريبة' : 'VAT', value: tlv[5], mono: true });
    if (tlv[3]) fields.push({ label: isAr ? 'التاريخ' : 'Date', value: tlv[3].replace('T', ' ').slice(0, 16), mono: true });
    return {
      kind: 'invoice',
      kindLabel: isAr ? 'فاتورة إلكترونية' : 'E-Invoice',
      summary: [tlv[1], tlv[4]].filter(Boolean).join(' • '),
      openHref: null,
      openLabel: '',
      copyValue: v,
      fields,
    };
  }

  return {
    kind: 'text',
    kindLabel: isAr ? 'نص' : 'Text',
    summary: v.length > 48 ? `${v.slice(0, 48)}…` : v,
    openHref: null,
    openLabel: '',
    copyValue: v,
    fields: [{ label: isAr ? 'المحتوى' : 'Content', value: v }],
  };
}

export function detectQrKindLabel(raw: string, locale: LocaleCode): string {
  return parseQrDetails(raw, locale).kindLabel;
}

const QR_ICON_BY_KIND: Record<QrContentKind, typeof FileText> = {
  text: FileText,
  url: Link2,
  wifi: Wifi,
  contact: Contact,
  location: MapPin,
  sms: MessageSquareText,
  email: Mail,
  app: AppWindow,
  barcode: Barcode,
  invoice: ReceiptText,
};

interface QrCodePayloadCardProps {
  title: string;
  subtitle?: string;
  payload: string;
  locale: LocaleCode;
  isHighlighted?: boolean;
  buttonDesign?: BioButtonDesign;
  radiusClass: string;
  cardShadowCss: string;
  theme: BioThemeConfig;
  onTrackClick?: () => void;
}

export function QrCodePayloadCard({
  title,
  subtitle,
  payload,
  locale,
  isHighlighted,
  buttonDesign = 'glass',
  radiusClass,
  cardShadowCss,
  theme,
  onTrackClick,
}: QrCodePayloadCardProps) {
  const isAr = locale === 'ar';
  const [expanded, setExpanded] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const info = useMemo(() => parseQrDetails(payload, locale), [payload, locale]);
  const KindIcon = QR_ICON_BY_KIND[info.kind] || QrCode;
  const barcodeMode = info.kind === 'barcode';

  useEffect(() => {
    let active = true;
    if (barcodeMode || !payload.trim()) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(payload.trim(), {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [payload, barcodeMode]);

  const handleCopy = async (val: string, key: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      onTrackClick?.();
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore
    }
  };

  const handleDownload = async () => {
    onTrackClick?.();
    const safeName = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mrf-qr';
    if (barcodeMode) {
      const svg = buildCode128SvgMarkup(payload);
      triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${safeName}-barcode.svg`);
      return;
    }
    if (qrDataUrl) {
      const res = await fetch(qrDataUrl);
      const blob = await res.blob();
      triggerBlobDownload(blob, `${safeName}-qr.png`);
    }
  };

  const cardBg = isHighlighted ? theme.accentBg : theme.surfaceBg;
  const cardText = isHighlighted ? theme.accentText : theme.textPrimary;
  const subText = isHighlighted ? theme.accentText : theme.textSecondary;
  const borderCol = isHighlighted ? theme.accentBg : theme.cardBorder;
  const iconBg = isHighlighted
    ? theme.isDark
      ? 'rgba(0,0,0,0.12)'
      : 'rgba(255,255,255,0.22)'
    : theme.accentBg;
  const iconColor = theme.accentText;
  const innerSurface = isHighlighted
    ? theme.isDark
      ? 'rgba(0,0,0,0.07)'
      : 'rgba(255,255,255,0.18)'
    : theme.isDark
      ? 'rgba(255,255,255,0.06)'
      : 'rgba(15,23,42,0.04)';
  const innerBorder = isHighlighted
    ? theme.isDark
      ? 'rgba(0,0,0,0.14)'
      : 'rgba(255,255,255,0.32)'
    : theme.cardBorder;

  const isOutlineBtn = buttonDesign === 'outline';
  const isSolidBtn = buttonDesign === 'solid';
  const liveCardBg = isHighlighted
    ? theme.accentBg
    : isOutlineBtn
      ? 'transparent'
      : isSolidBtn
        ? theme.surfaceBg
        : theme.isDark
          ? 'rgba(255, 255, 255, 0.048)'
          : 'rgba(255, 255, 255, 0.9)';
  const liveCardGradient = isHighlighted
    ? 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.06) 100%)'
    : isOutlineBtn || isSolidBtn
      ? 'none'
      : theme.isDark
        ? 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.01) 100%)'
        : 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(248,250,252,0.75) 100%)';
  const liveBorder = isHighlighted
    ? theme.accentBg
    : isOutlineBtn
      ? theme.isDark
        ? 'rgba(255, 255, 255, 0.24)'
        : 'rgba(15, 23, 42, 0.2)'
      : isSolidBtn
        ? theme.cardBorder
        : theme.isDark
          ? 'rgba(255, 255, 255, 0.1)'
          : 'rgba(15, 23, 42, 0.08)';
  const liveShadow = isHighlighted
    ? theme.isDark
      ? '0 18px 38px -10px rgba(0,0,0,0.82), 0 8px 18px -8px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -1px 0 rgba(0,0,0,0.2)'
      : '0 16px 34px -10px rgba(15,23,42,0.34), 0 6px 14px -6px rgba(15,23,42,0.2), inset 0 1px 0 rgba(255,255,255,0.28)'
    : isOutlineBtn
      ? theme.isDark
        ? '0 12px 28px -10px rgba(0,0,0,0.62), 0 4px 10px -4px rgba(0,0,0,0.4)'
        : '0 10px 24px -10px rgba(15,23,42,0.16), 0 3px 8px -4px rgba(15,23,42,0.08)'
      : isSolidBtn
        ? cardShadowCss !== 'none'
          ? cardShadowCss
          : theme.isDark
            ? '0 12px 28px -10px rgba(0,0,0,0.68)'
            : '0 10px 24px -10px rgba(15,23,42,0.16)'
        : theme.isDark
          ? '0 14px 32px -10px rgba(0,0,0,0.78), 0 6px 14px -6px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.14)'
          : '0 12px 28px -10px rgba(15,23,42,0.2), 0 4px 10px -4px rgba(15,23,42,0.1), inset 0 1px 0 rgba(255,255,255,0.92)';

  return (
    <div
      className={`bio-motion-card border overflow-hidden ${isOutlineBtn || isSolidBtn ? '' : 'backdrop-blur-md'} ${radiusClass}`}
      style={{
        backgroundColor: liveCardBg,
        backgroundImage: liveCardGradient,
        borderColor: liveBorder,
        color: cardText,
        boxShadow: liveShadow,
      }}
    >
      {/* Refined collapsed row matching the live Bio button stack */}
      <button
        type="button"
        onClick={() => {
          setExpanded((v) => !v);
          onTrackClick?.();
        }}
        className="group w-full min-h-[64px] flex items-center gap-3 px-3.5 py-3 cursor-pointer text-center transition-opacity hover:opacity-98"
      >
        <span
          className="w-11 h-11 rounded-[12px] border flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-[1.06]"
          style={{
            backgroundColor: isHighlighted ? 'rgba(0,0,0,0.12)' : iconBg,
            color: iconColor,
            borderColor: isHighlighted ? 'rgba(255,255,255,0.2)' : innerBorder,
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.12)',
          }}
        >
          <KindIcon className="w-5 h-5" strokeWidth={2} />
        </span>

        <div className="flex-1 min-w-0 text-center px-1">
          <div
            className="text-[15px] font-semibold tracking-[-0.01em] leading-snug truncate"
            style={{
              textShadow:
                theme.isDark && !isHighlighted ? '0 1px 4px rgba(0,0,0,0.45)' : undefined,
            }}
          >
            {title}
          </div>
          {subtitle && (
            <div
              className="text-[12px] truncate mt-0.5 opacity-65 font-normal"
              style={{ color: subText }}
            >
              {subtitle}
            </div>
          )}
        </div>

        <div className="w-11 h-11 flex items-center justify-center shrink-0">
          {!barcodeMode && qrDataUrl && !expanded ? (
            <span className="mrf-qr-plate w-10 h-10 rounded-[10px] bg-white p-0.5 flex items-center justify-center border border-black/10 shadow-xs">
              <img src={qrDataUrl} alt="" className="w-full h-full object-contain rounded-[6px]" />
            </span>
          ) : (
            <span
              className="w-8 h-8 rounded-full flex items-center justify-center"
              style={{
                backgroundColor: isHighlighted
                  ? 'rgba(0,0,0,0.12)'
                  : theme.isDark
                    ? 'rgba(255,255,255,0.06)'
                    : 'rgba(15,23,42,0.05)',
                color: cardText,
              }}
            >
              {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </span>
          )}
        </div>
      </button>

      {/* Expanded high-contrast, theme-native details + scannable QR/Barcode */}
      {expanded && (
        <div
          className="px-4 pb-4 pt-3 space-y-3.5 border-t"
          style={{ borderColor: innerBorder }}
        >
          {/* Scannable Code Plate */}
          <div className="flex justify-center">
            <div className="mrf-qr-plate bg-white rounded-2xl p-3 border border-black/10 shadow-sm max-w-full">
              {barcodeMode ? (
                <Code128BarcodeSvg value={payload} className="mrf-qr-plate w-full max-w-[260px] h-auto block" />
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={title}
                  className="w-44 h-44 object-contain rounded-lg block"
                />
              ) : (
                <div className="w-44 h-44 flex items-center justify-center text-slate-400">
                  <QrCode className="w-10 h-10 opacity-40" />
                </div>
              )}
            </div>
          </div>

          {/* Parsed Human-Readable Content */}
          {info.fields.length > 0 && (
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ backgroundColor: innerSurface, borderColor: innerBorder }}
            >
              {info.fields.map((f, idx) => (
                <div
                  key={`${f.label}-${idx}`}
                  className="px-3 py-2 flex items-center justify-between gap-3"
                  style={{ borderColor: innerBorder }}
                >
                  <div className="min-w-0 flex-1 text-start">
                    <div
                      className="text-[11px] font-semibold opacity-75"
                      style={{ color: subText }}
                    >
                      {f.label}
                    </div>
                    <div
                      dir={f.mono ? 'ltr' : 'auto'}
                      className={`text-xs font-bold break-all mt-0.5 ${f.mono ? 'font-mono text-start' : ''}`}
                      style={{ color: cardText }}
                    >
                      {f.value}
                    </div>
                  </div>
                  {f.copyable && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleCopy(f.value, `field-${idx}`);
                      }}
                      className="p-1.5 rounded-lg shrink-0 cursor-pointer transition-opacity hover:opacity-80"
                      style={{ backgroundColor: cardBg, color: cardText, border: `1px solid ${innerBorder}` }}
                      aria-label={isAr ? 'نسخ' : 'Copy'}
                    >
                      {copiedKey === `field-${idx}` ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Theme-matched Actions */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {info.openHref && (
              <a
                href={info.openHref}
                target={info.openHref.startsWith('http') ? '_blank' : undefined}
                rel="noopener noreferrer"
                onClick={() => onTrackClick?.()}
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-semibold transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
                style={{
                  backgroundColor: isHighlighted ? theme.surfaceBg : theme.accentBg,
                  color: isHighlighted ? theme.textPrimary : theme.accentText,
                  boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.22)',
                }}
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{info.openLabel}</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
              style={{
                backgroundColor: innerSurface,
                borderColor: innerBorder,
                color: cardText,
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{barcodeMode ? (isAr ? 'تنزيل SVG' : 'Save SVG') : isAr ? 'تنزيل PNG' : 'Save PNG'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopy(info.copyValue, 'main')}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-xs font-semibold border cursor-pointer transition-all duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
              style={{
                backgroundColor: innerSurface,
                borderColor: innerBorder,
                color: cardText,
              }}
            >
              {copiedKey === 'main' ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'main' ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface QrCodeBlockCreatorProps {
  locale: LocaleCode;
  saving?: boolean;
  standalone?: boolean;
  onAddToBio: (input: {
    title: string;
    subtitle: string;
    payload: string;
    iconKey: string;
    isHighlighted: boolean;
  }) => Promise<boolean>;
}

const QR_TYPE_CARDS: Array<{
  id: QrContentKind;
  labelAr: string;
  labelEn: string;
  icon: typeof FileText;
  iconKey: string;
}> = [
  { id: 'text', labelAr: 'نص', labelEn: 'Text', icon: FileText, iconKey: 'auto' },
  { id: 'url', labelAr: 'رابط URL', labelEn: 'URL Link', icon: Link2, iconKey: 'website' },
  { id: 'wifi', labelAr: 'شبكة WiFi', labelEn: 'WiFi Network', icon: Wifi, iconKey: 'website' },
  { id: 'contact', labelAr: 'جهة اتصال', labelEn: 'Contact', icon: Contact, iconKey: 'phone' },
  { id: 'location', labelAr: 'موقع جغرافي', labelEn: 'Location', icon: MapPin, iconKey: 'map' },
  { id: 'sms', labelAr: 'رسالة نصية SMS', labelEn: 'SMS Message', icon: MessageSquareText, iconKey: 'phone' },
  { id: 'email', labelAr: 'بريد إلكتروني', labelEn: 'Email', icon: Mail, iconKey: 'email' },
  { id: 'app', labelAr: 'تطبيق', labelEn: 'App', icon: AppWindow, iconKey: 'website' },
  { id: 'barcode', labelAr: 'رمز شريطي', labelEn: 'Barcode', icon: Barcode, iconKey: 'auto' },
  { id: 'invoice', labelAr: 'فاتورة إلكترونية', labelEn: 'E-Invoice', icon: ReceiptText, iconKey: 'pdf' },
];

const STUDIO_INPUT_CLASS =
  'w-full px-3 py-2 text-sm text-[#0F172A] placeholder:text-slate-400 bg-white border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221] transition-colors';
const STUDIO_MONO_INPUT_CLASS =
  'w-full px-3 py-2 text-sm font-mono text-[#0F172A] placeholder:text-slate-400 bg-white border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221] transition-colors';
const STUDIO_LABEL_CLASS = 'block text-xs font-bold text-[#0F172A] mb-1';

export function QrCodeBlockCreator({
  locale,
  saving = false,
  standalone = false,
  onAddToBio,
}: QrCodeBlockCreatorProps) {
  const isAr = locale === 'ar';
  const [mode, setMode] = useState<'create' | 'scan'>('create');
  const [selectedType, setSelectedType] = useState<QrContentKind | null>(null);
  const [generated, setGenerated] = useState(false);
  const [showBioAttach, setShowBioAttach] = useState(!standalone);

  const [cardTitle, setCardTitle] = useState('');
  const [cardSubtitle, setCardSubtitle] = useState('');
  const [highlight, setHighlight] = useState(false);

  const [textVal, setTextVal] = useState('');
  const [urlVal, setUrlVal] = useState('https://');
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cOrg, setCOrg] = useState('');
  const [geoLat, setGeoLat] = useState('33.3152');
  const [geoLng, setGeoLng] = useState('44.3661');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsBody, setSmsBody] = useState('');
  const [emailTo, setEmailTo] = useState('');
  const [emailSubj, setEmailSubj] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [appUrl, setAppUrl] = useState('https://');
  const [barcodeVal, setBarcodeVal] = useState('');
  const [invSeller, setInvSeller] = useState('');
  const [invVat, setInvVat] = useState('');
  const [invTotal, setInvTotal] = useState('');
  const [invTax, setInvTax] = useState('');
  const [invDate, setInvDate] = useState(() => new Date().toISOString().slice(0, 16));

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const scanFileRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [scanningCam, setScanningCam] = useState(false);
  const [scanResult, setScanResult] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setScanningCam(false);
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const computedPayload = useMemo(() => {
    switch (selectedType) {
      case 'text':
        return textVal.trim();
      case 'url': {
        const raw = urlVal.trim();
        if (!raw || raw === 'https://') return '';
        return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      }
      case 'wifi':
        if (!wifiSsid.trim()) return '';
        return `WIFI:T:${wifiEnc};S:${escapeWifiField(wifiSsid.trim())};P:${escapeWifiField(wifiPass)};H:${wifiHidden ? 'true' : 'false'};;`;
      case 'contact': {
        if (!cName.trim() && !cPhone.trim() && !cEmail.trim()) return '';
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${cName.trim()}`,
          cOrg.trim() ? `ORG:${cOrg.trim()}` : '',
          cPhone.trim() ? `TEL:${cPhone.trim()}` : '',
          cEmail.trim() ? `EMAIL:${cEmail.trim()}` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\n');
      }
      case 'location':
        return geoLat.trim() && geoLng.trim() ? `geo:${geoLat.trim()},${geoLng.trim()}` : '';
      case 'sms':
        return smsPhone.trim() ? `SMSTO:${smsPhone.trim()}:${smsBody.trim()}` : '';
      case 'email': {
        if (!emailTo.trim()) return '';
        const params = new URLSearchParams();
        if (emailSubj.trim()) params.set('subject', emailSubj.trim());
        if (emailBody.trim()) params.set('body', emailBody.trim());
        const q = params.toString();
        return `mailto:${emailTo.trim()}${q ? `?${q}` : ''}`;
      }
      case 'app': {
        const raw = appUrl.trim();
        if (!raw || raw === 'https://') return '';
        return /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      }
      case 'barcode': {
        const clean = barcodeVal.trim().replace(/[^\x20-\x7E]/g, '').slice(0, 64);
        return clean ? `${BARCODE128_PREFIX}${clean}` : '';
      }
      case 'invoice': {
        if (!invSeller.trim() || !invTotal.trim()) return '';
        const isoDate = invDate ? new Date(invDate).toISOString() : new Date().toISOString();
        return encodeZatcaTlv([
          { tag: 1, value: invSeller.trim() },
          { tag: 2, value: invVat.trim() || '000000000000000' },
          { tag: 3, value: isoDate },
          { tag: 4, value: invTotal.trim() },
          { tag: 5, value: invTax.trim() || '0.00' },
        ]);
      }
      default:
        return '';
    }
  }, [
    selectedType,
    textVal,
    urlVal,
    wifiSsid,
    wifiPass,
    wifiEnc,
    wifiHidden,
    cName,
    cPhone,
    cEmail,
    cOrg,
    geoLat,
    geoLng,
    smsPhone,
    smsBody,
    emailTo,
    emailSubj,
    emailBody,
    appUrl,
    barcodeVal,
    invSeller,
    invVat,
    invTotal,
    invTax,
    invDate,
  ]);

  useEffect(() => {
    let active = true;
    if (!generated || !computedPayload || selectedType === 'barcode') {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(computedPayload, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    })
      .then((u) => {
        if (active) setQrDataUrl(u);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [computedPayload, generated, selectedType]);

  const activeMeta = useMemo(
    () => QR_TYPE_CARDS.find((c) => c.id === selectedType) || null,
    [selectedType]
  );

  const parsedPreview = useMemo(
    () => (computedPayload ? parseQrDetails(computedPayload, locale) : null),
    [computedPayload, locale]
  );

  const handleSelectCard = (id: QrContentKind) => {
    setSelectedType(id);
    setGenerated(false);
    setLocalError(null);
    setShowBioAttach(!standalone);
    const meta = QR_TYPE_CARDS.find((c) => c.id === id);
    if (meta) setCardTitle(isAr ? meta.labelAr : meta.labelEn);
  };

  const handleGenerate = () => {
    setLocalError(null);
    if (!selectedType) {
      setLocalError(isAr ? 'اختر نوع رمز QR أولاً.' : 'Please select a QR code type first.');
      return;
    }
    if (!computedPayload) {
      setLocalError(
        isAr ? 'أكمل البيانات المطلوبة لإنشاء الرمز.' : 'Fill in the required fields to generate the code.'
      );
      return;
    }
    if (computedPayload.length > 1000) {
      setLocalError(isAr ? 'المحتوى طويل جداً (الحد الأقصى 1000 حرف).' : 'Payload exceeds 1000 characters.');
      return;
    }
    setGenerated(true);
  };

  const handleDownloadPng = async () => {
    if (!computedPayload) return;
    if (selectedType === 'barcode') {
      const svg = buildCode128SvgMarkup(computedPayload);
      triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'mrf-barcode.svg');
      return;
    }
    if (!qrDataUrl) return;
    const res = await fetch(qrDataUrl);
    triggerBlobDownload(await res.blob(), `mrf-qr-${selectedType || 'code'}.png`);
  };

  const handleDownloadSvg = async () => {
    if (!computedPayload) return;
    if (selectedType === 'barcode') {
      const svg = buildCode128SvgMarkup(computedPayload);
      triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), 'mrf-barcode.svg');
      return;
    }
    const svg = await QRCode.toString(computedPayload, { type: 'svg', margin: 2, width: 360 });
    triggerBlobDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `mrf-qr-${selectedType || 'code'}.svg`);
  };

  const handleCopyPayload = async () => {
    if (!computedPayload) return;
    try {
      await navigator.clipboard.writeText(stripBarcodePrefix(computedPayload));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleSaveToBio = async () => {
    setLocalError(null);
    if (!computedPayload) {
      setLocalError(isAr ? 'أنشئ الرمز أولاً قبل إضافته للصفحة.' : 'Generate the code before adding it.');
      return;
    }
    const fallbackTitle = activeMeta ? (isAr ? activeMeta.labelAr : activeMeta.labelEn) : isAr ? 'رمز QR' : 'QR Code';
    const ok = await onAddToBio({
      title: cardTitle.trim() || fallbackTitle,
      subtitle: cardSubtitle.trim(),
      payload: computedPayload,
      iconKey: activeMeta?.iconKey || 'auto',
      isHighlighted: highlight,
    });
    if (ok) {
      setGenerated(false);
      setCardTitle('');
      setCardSubtitle('');
      setHighlight(false);
      setSelectedType(null);
    }
  };

  const handleScanImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError(null);
    setScanResult('');
    const Detector = (window as unknown as {
      BarcodeDetector?: new () => {
        detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
      };
    }).BarcodeDetector;
    if (!Detector) {
      setScanError(
        isAr
          ? 'المتصفح الحالي لا يدعم المسح المباشر للصور. استخدم Google Chrome.'
          : 'This browser does not support native image QR scanning. Please try Chrome.'
      );
      return;
    }
    try {
      const bitmap = await createImageBitmap(file);
      const found = await new Detector().detect(bitmap);
      if (found[0]?.rawValue) setScanResult(found[0].rawValue);
      else setScanError(isAr ? 'لم يتم العثور على رمز QR واضح في الصورة.' : 'No QR or barcode detected.');
    } catch {
      setScanError(isAr ? 'تعذر قراءة الصورة.' : 'Could not scan that image.');
    }
  };

  const handleStartCamera = async () => {
    setScanError(null);
    setScanResult('');
    const Detector = (window as unknown as {
      BarcodeDetector?: new () => {
        detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
      };
    }).BarcodeDetector;
    if (!navigator.mediaDevices?.getUserMedia || !Detector) {
      setScanError(
        isAr
          ? 'المسح بالكاميرا غير متاح هنا. يمكنك رفع صورة بدلاً من ذلك.'
          : 'Camera scanning is not available here. Try uploading an image.'
      );
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      setScanningCam(true);
      const detector = new Detector();
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);

      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          if (videoRef.current.readyState >= 2) {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              setScanResult(codes[0].rawValue);
              stopCamera();
              return;
            }
          }
        } catch {
          // keep scanning
        }
        if (streamRef.current) window.setTimeout(() => void tick(), 260);
      };
      window.setTimeout(() => void tick(), 400);
    } catch {
      setScanError(isAr ? 'تم رفض صلاحية الكاميرا.' : 'Camera permission was denied.');
      stopCamera();
    }
  };

  const handleUseScannedForBio = () => {
    if (!scanResult) return;
    setMode('create');
    if (/^https?:\/\//i.test(scanResult)) {
      setSelectedType('url');
      setUrlVal(scanResult);
      setCardTitle(isAr ? 'رابط QR' : 'QR Link');
    } else {
      setSelectedType('text');
      setTextVal(scanResult);
      setCardTitle(isAr ? 'رمز QR' : 'QR Code');
    }
    setGenerated(true);
  };

  return (
    <div className="space-y-3.5 pt-1">
      {/* Mode switcher styled in MRF-QR Obsidian & Gold */}
      <div className="flex items-center p-1 rounded-xl bg-[#F8F7F4] border border-[#E2DFD7] max-w-[260px] mx-auto">
        <button
          type="button"
          onClick={() => {
            setMode('scan');
            setLocalError(null);
          }}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            mode === 'scan'
              ? 'bg-[#0B1221] text-[#F5F2EB]'
              : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          <ScanLine className={`w-3.5 h-3.5 ${mode === 'scan' ? 'text-[#D9AE57]' : ''}`} />
          <span>{isAr ? 'مسح' : 'Scan'}</span>
        </button>
        <button
          type="button"
          onClick={() => {
            stopCamera();
            setMode('create');
          }}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
            mode === 'create'
              ? 'bg-[#0B1221] text-[#F5F2EB]'
              : 'text-slate-600 hover:text-[#0F172A]'
          }`}
        >
          <QrCode className={`w-3.5 h-3.5 ${mode === 'create' ? 'text-[#D9AE57]' : ''}`} />
          <span>{isAr ? 'إنشاء' : 'Create'}</span>
        </button>
      </div>

      {mode === 'scan' ? (
        <div className="bg-[#F8F7F4] border border-[#E2DFD7] rounded-xl p-4 space-y-3.5">
          <h3 className="text-center text-sm font-bold text-[#0F172A]">
            {isAr ? 'مسح رمز QR أو باركود' : 'Scan QR or Barcode'}
          </h3>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <input
              ref={scanFileRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleScanImage(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => scanFileRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-[#D4D0C5] text-xs font-bold text-[#0F172A] hover:bg-[#ECEAE3] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#966B1D]" />
              <span>{isAr ? 'رفع صورة' : 'Upload Image'}</span>
            </button>
            <button
              type="button"
              onClick={() => (scanningCam ? stopCamera() : void handleStartCamera())}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1221] text-[#F5F2EB] text-xs font-bold hover:bg-[#192642] cursor-pointer"
            >
              {scanningCam ? <X className="w-3.5 h-3.5 text-[#D9AE57]" /> : <Camera className="w-3.5 h-3.5 text-[#D9AE57]" />}
              <span>
                {scanningCam
                  ? isAr ? 'إيقاف الكاميرا' : 'Stop Camera'
                  : isAr ? 'تشغيل الكاميرا' : 'Open Camera'}
              </span>
            </button>
          </div>

          {scanningCam && (
            <div className="rounded-xl overflow-hidden bg-black aspect-video max-w-sm mx-auto relative border border-[#0B1221]">
              <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <ScanLine className="w-20 h-20 text-[#D9AE57] opacity-80" />
              </div>
            </div>
          )}

          {scanError && (
            <div className="text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-center">
              {scanError}
            </div>
          )}

          {scanResult && (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-3.5 space-y-2.5">
              <div className="text-xs font-bold text-emerald-700">
                {isAr ? 'تمت قراءة الرمز بنجاح:' : 'Code detected:'}
              </div>
              <div dir="ltr" className="text-xs font-mono text-[#0F172A] bg-[#F8F7F4] border border-[#E2DFD7] rounded-lg p-2.5 break-all">
                {scanResult}
              </div>
              <button
                type="button"
                onClick={handleUseScannedForBio}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {standalone
                    ? isAr
                      ? 'استخدام في إنشاء رمز QR'
                      : 'Use in QR Generator'
                    : isAr
                      ? 'استخدام في إنشاء QR لصفحتي'
                      : 'Use for my Bio QR'}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="bg-[#F8F7F4] border border-[#E2DFD7] rounded-xl p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2DFD7]">
            <h3 className="text-sm font-bold text-[#0F172A]">
              {isAr ? 'اختر نوع رمز QR' : 'Choose QR Code Type'}
            </h3>
            {selectedType && (
              <button
                type="button"
                onClick={() => {
                  setSelectedType(null);
                  setGenerated(false);
                  setLocalError(null);
                }}
                className="text-xs font-bold text-[#1E40AF] hover:underline cursor-pointer"
              >
                {isAr ? 'تغيير النوع' : 'Change type'}
              </button>
            )}
          </div>

          {!selectedType ? (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {QR_TYPE_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleSelectCard(card.id)}
                    className="flex flex-col items-center justify-center gap-2 py-3.5 px-2 rounded-xl bg-white border border-[#E2DFD7] hover:border-[#0B1221] hover:bg-[#FBF6EB] transition-colors cursor-pointer group"
                  >
                    <span className="w-10 h-10 rounded-xl bg-[#0B1221] border border-[#1E2C47] flex items-center justify-center transition-transform group-hover:scale-105">
                      <Icon
                        className="w-5 h-5 text-[#D9AE57]"
                        strokeWidth={2}
                      />
                    </span>
                    <span className="text-xs font-bold text-[#0F172A] text-center leading-tight">
                      {isAr ? card.labelAr : card.labelEn}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[#0B1221] text-[#F5F2EB]">
                {activeMeta && <activeMeta.icon className="w-4 h-4 text-[#D9AE57]" strokeWidth={2} />}
                <span className="text-xs font-bold">
                  {activeMeta ? (isAr ? activeMeta.labelAr : activeMeta.labelEn) : ''}
                </span>
              </div>

              {(!standalone || showBioAttach) && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>
                      {isAr ? 'عنوان البطاقة' : 'Card Title'}
                    </label>
                    <input
                      type="text"
                      value={cardTitle}
                      onChange={(e) => setCardTitle(e.target.value)}
                      placeholder={activeMeta ? (isAr ? activeMeta.labelAr : activeMeta.labelEn) : ''}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>
                      {isAr ? 'وصف مختصر (اختياري)' : 'Subtitle (Optional)'}
                    </label>
                    <input
                      type="text"
                      value={cardSubtitle}
                      onChange={(e) => setCardSubtitle(e.target.value)}
                      placeholder={isAr ? 'مثال: اضغط لعرض الرمز والتفاصيل' : 'e.g. Tap to scan & view'}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              {selectedType === 'text' && (
                <div>
                  <label className={STUDIO_LABEL_CLASS}>{isAr ? 'النص' : 'Text Content'}</label>
                  <textarea
                    rows={3}
                    value={textVal}
                    onChange={(e) => {
                      setTextVal(e.target.value);
                      setGenerated(false);
                    }}
                    placeholder={isAr ? 'اكتب النص الذي يظهر عند المسح...' : 'Enter text to encode...'}
                    className={STUDIO_INPUT_CLASS}
                  />
                </div>
              )}

              {selectedType === 'url' && (
                <div>
                  <label className={STUDIO_LABEL_CLASS}>{isAr ? 'رابط URL' : 'Website URL'}</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={urlVal}
                    onChange={(e) => {
                      setUrlVal(e.target.value);
                      setGenerated(false);
                    }}
                    placeholder="https://example.com"
                    className={STUDIO_MONO_INPUT_CLASS}
                  />
                </div>
              )}

              {selectedType === 'wifi' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'اسم الشبكة (SSID)' : 'Network Name (SSID)'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={wifiSsid}
                      onChange={(e) => {
                        setWifiSsid(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="MyCafe-WiFi"
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'كلمة المرور' : 'Password'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={wifiPass}
                      onChange={(e) => {
                        setWifiPass(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="••••••••"
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'نوع التشفير' : 'Security'}</label>
                    <select
                      value={wifiEnc}
                      onChange={(e) => {
                        setWifiEnc(e.target.value as 'WPA' | 'WEP' | 'nopass');
                        setGenerated(false);
                      }}
                      className={STUDIO_INPUT_CLASS}
                    >
                      <option value="WPA">WPA / WPA2 / WPA3</option>
                      <option value="WEP">WEP</option>
                      <option value="nopass">{isAr ? 'بدون كلمة مرور' : 'Open (None)'}</option>
                    </select>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wifiHidden}
                      onChange={(e) => {
                        setWifiHidden(e.target.checked);
                        setGenerated(false);
                      }}
                    />
                    <span>{isAr ? 'شبكة مخفية' : 'Hidden Network'}</span>
                  </label>
                </div>
              )}

              {selectedType === 'contact' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'الاسم الكامل' : 'Full Name'}</label>
                    <input
                      type="text"
                      value={cName}
                      onChange={(e) => {
                        setCName(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'رقم الهاتف' : 'Phone Number'}</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={cPhone}
                      onChange={(e) => {
                        setCPhone(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="+964 770 000 0000"
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'البريد الإلكتروني' : 'Email'}</label>
                    <input
                      type="email"
                      dir="ltr"
                      value={cEmail}
                      onChange={(e) => {
                        setCEmail(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'الشركة / الجهة' : 'Organization'}</label>
                    <input
                      type="text"
                      value={cOrg}
                      onChange={(e) => {
                        setCOrg(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              {selectedType === 'location' && (
                <LocationMapPicker
                  locale={locale}
                  lat={geoLat}
                  lng={geoLng}
                  onChange={(nextLat, nextLng, placeName) => {
                    setGeoLat(nextLat);
                    setGeoLng(nextLng);
                    if (placeName && !cardSubtitle.trim()) {
                      setCardSubtitle(placeName);
                    }
                    setGenerated(false);
                  }}
                />
              )}

              {selectedType === 'sms' && (
                <div className="space-y-3">
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'رقم المستلم' : 'Recipient Phone'}</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={smsPhone}
                      onChange={(e) => {
                        setSmsPhone(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="+964 770 000 0000"
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'نص الرسالة' : 'Message Body'}</label>
                    <textarea
                      rows={2}
                      value={smsBody}
                      onChange={(e) => {
                        setSmsBody(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              {selectedType === 'email' && (
                <div className="space-y-3">
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div>
                      <label className={STUDIO_LABEL_CLASS}>{isAr ? 'إلى (البريد الإلكتروني)' : 'To Email'}</label>
                      <input
                        type="email"
                        dir="ltr"
                        value={emailTo}
                        onChange={(e) => {
                          setEmailTo(e.target.value);
                          setGenerated(false);
                        }}
                        placeholder="hello@example.com"
                        className={STUDIO_MONO_INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={STUDIO_LABEL_CLASS}>{isAr ? 'الموضوع' : 'Subject'}</label>
                      <input
                        type="text"
                        value={emailSubj}
                        onChange={(e) => {
                          setEmailSubj(e.target.value);
                          setGenerated(false);
                        }}
                        className={STUDIO_INPUT_CLASS}
                      />
                    </div>
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'محتوى الرسالة' : 'Message'}</label>
                    <textarea
                      rows={2}
                      value={emailBody}
                      onChange={(e) => {
                        setEmailBody(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              {selectedType === 'app' && (
                <div>
                  <label className={STUDIO_LABEL_CLASS}>
                    {isAr ? 'رابط التطبيق (Google Play / App Store)' : 'App Store / Google Play URL'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={appUrl}
                    onChange={(e) => {
                      setAppUrl(e.target.value);
                      setGenerated(false);
                    }}
                    placeholder="https://play.google.com/store/apps/details?id=..."
                    className={STUDIO_MONO_INPUT_CLASS}
                  />
                </div>
              )}

              {selectedType === 'barcode' && (
                <div>
                  <label className={STUDIO_LABEL_CLASS}>
                    {isAr ? 'قيمة الباركود (Code-128: أرقام أو أحرف إنجليزية)' : 'Barcode Value (Code-128 ASCII)'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={barcodeVal}
                    onChange={(e) => {
                      setBarcodeVal(e.target.value);
                      setGenerated(false);
                    }}
                    placeholder="MRF-2026-001"
                    className={STUDIO_MONO_INPUT_CLASS}
                  />
                </div>
              )}

              {selectedType === 'invoice' && (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'اسم البائع / الشركة' : 'Seller Name'}</label>
                    <input
                      type="text"
                      value={invSeller}
                      onChange={(e) => {
                        setInvSeller(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'الرقم الضريبي' : 'VAT Number'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={invVat}
                      onChange={(e) => {
                        setInvVat(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="300000000000003"
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'إجمالي الفاتورة' : 'Invoice Total'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={invTotal}
                      onChange={(e) => {
                        setInvTotal(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="115.00"
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'قيمة الضريبة' : 'VAT Amount'}</label>
                    <input
                      type="text"
                      dir="ltr"
                      value={invTax}
                      onChange={(e) => {
                        setInvTax(e.target.value);
                        setGenerated(false);
                      }}
                      placeholder="15.00"
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={STUDIO_LABEL_CLASS}>{isAr ? 'تاريخ ووقت الفاتورة' : 'Timestamp'}</label>
                    <input
                      type="datetime-local"
                      dir="ltr"
                      value={invDate}
                      onChange={(e) => {
                        setInvDate(e.target.value);
                        setGenerated(false);
                      }}
                      className={STUDIO_MONO_INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              {(!standalone || showBioAttach) && (
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F172A] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={highlight}
                    onChange={(e) => setHighlight(e.target.checked)}
                  />
                  <span>{isAr ? 'تمييز البطاقة بلون رئيسي في صفحتي' : 'Highlight card on my Bio page'}</span>
                </label>
              )}

              {generated && computedPayload && (
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <div className="mrf-qr-plate bg-white border border-[#E2DFD7] rounded-xl p-2 shrink-0">
                      {selectedType === 'barcode' ? (
                        <Code128BarcodeSvg value={computedPayload} className="mrf-qr-plate w-56 h-auto" />
                      ) : qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt="Generated QR"
                          className="w-36 h-36 object-contain rounded-lg block"
                        />
                      ) : null}
                    </div>
                    {parsedPreview && (
                      <div className="flex-1 min-w-0 w-full space-y-1.5">
                        <div className="text-xs font-bold text-[#0F172A]">{cardTitle || parsedPreview.kindLabel}</div>
                        {parsedPreview.fields.map((f, idx) => (
                          <div key={idx} className="text-xs text-slate-600 flex flex-wrap gap-1.5">
                            <span className="font-bold text-[#0F172A]">{f.label}:</span>
                            <span dir={f.mono ? 'ltr' : 'auto'} className={f.mono ? 'font-mono break-all' : 'break-all'}>
                              {f.value}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-[#ECEAE3]">
                    <button
                      type="button"
                      onClick={() => void handleDownloadPng()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F8F7F4] border border-[#D4D0C5] text-[#0F172A] hover:bg-[#ECEAE3] cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{selectedType === 'barcode' ? 'SVG' : 'PNG'}</span>
                    </button>
                    {selectedType !== 'barcode' && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadSvg()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F8F7F4] border border-[#D4D0C5] text-[#0F172A] hover:bg-[#ECEAE3] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>SVG</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyPayload()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#F8F7F4] border border-[#D4D0C5] text-[#0F172A] hover:bg-[#ECEAE3] cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ' : 'Copy'}</span>
                    </button>
                  </div>
                </div>
              )}

              {localError && (
                <div className="text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                  {localError}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {!generated ? (
                  <button
                    type="button"
                    onClick={handleGenerate}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0B1221] hover:bg-[#192642] text-[#F5F2EB] text-xs font-bold cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-[#D9AE57]" />
                    <span>{isAr ? 'إنشاء ومعاينة الرمز' : 'Generate Preview'}</span>
                  </button>
                ) : standalone && !showBioAttach ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setShowBioAttach(true)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white border border-[#D4D0C5] hover:bg-[#ECEAE3] text-[#0F172A] text-xs font-bold cursor-pointer"
                    >
                      <Plus className="w-4 h-4 text-[#966B1D]" />
                      <span>{isAr ? 'حفظ في صفحة الروابط (اختياري)' : 'Save to Bio Page (Optional)'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDownloadPng()}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-xs font-bold cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>{selectedType === 'barcode' ? (isAr ? 'تنزيل الباركود SVG' : 'Download Barcode') : isAr ? 'تنزيل رمز QR' : 'Download QR Code'}</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveToBio()}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-xs font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{saving ? '...' : isAr ? 'إضافة إلى صفحة الروابط' : 'Add to Bio Stack'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
