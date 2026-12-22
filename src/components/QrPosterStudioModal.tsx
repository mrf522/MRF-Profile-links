import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import {
  Check,
  Download,
  Frame,
  Image as ImageIcon,
  LayoutTemplate,
  Printer,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import type { LocaleCode } from '../types';

export type PosterTemplateId = 'minimal' | 'table_tent' | 'business_card' | 'editorial_dark';
export type PosterRatioId = 'square' | 'card' | 'a4';
export type QrFrameBorderStyle = 'none' | 'solid' | 'double' | 'dashed' | 'corners';
export type QrCtaPosition = 'bottom' | 'top' | 'none';
export type QrCtaStyle = 'filled' | 'outline';
type StudioControlTab = 'template' | 'frame' | 'content';

interface QrPosterStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  locale: LocaleCode;
  targetUrl: string;
  defaultTitle: string;
  defaultSubtitle: string;
  defaultFooter?: string;
  defaultLogoUrl?: string | null;
  defaultFgHex?: string;
  defaultBgHex?: string;
  fileSlug: string;
}

const TEMPLATES: Array<{
  id: PosterTemplateId;
  labelAr: string;
  labelEn: string;
  defaultBg: string;
  defaultAccent: string;
  isDark: boolean;
}> = [
  {
    id: 'minimal',
    labelAr: 'بسيط أنيق',
    labelEn: 'Minimal',
    defaultBg: '#FFFFFF',
    defaultAccent: '#0F172A',
    isDark: false,
  },
  {
    id: 'table_tent',
    labelAr: 'بطاقة طاولة',
    labelEn: 'Table Tent',
    defaultBg: '#F8F7F4',
    defaultAccent: '#966B1D',
    isDark: false,
  },
  {
    id: 'business_card',
    labelAr: 'بطاقة أعمال',
    labelEn: 'Business Card',
    defaultBg: '#FFFFFF',
    defaultAccent: '#1E40AF',
    isDark: false,
  },
  {
    id: 'editorial_dark',
    labelAr: 'داكن فاخر',
    labelEn: 'Dark Gold',
    defaultBg: '#0B1221',
    defaultAccent: '#D9AE57',
    isDark: true,
  },
];

const RATIOS: Array<{
  id: PosterRatioId;
  labelAr: string;
  labelEn: string;
  width: number;
  height: number;
}> = [
  { id: 'square', labelAr: 'مربع 1:1', labelEn: 'Square 1:1', width: 1200, height: 1200 },
  { id: 'card', labelAr: 'بطاقة 4:5', labelEn: 'Card 4:5', width: 1200, height: 1500 },
  { id: 'a4', labelAr: 'ملصق A4', labelEn: 'A4 Poster', width: 1240, height: 1754 },
];

const FRAME_STYLES: Array<{
  id: QrFrameBorderStyle;
  labelAr: string;
  labelEn: string;
}> = [
  { id: 'solid', labelAr: 'إطار متصل', labelEn: 'Solid' },
  { id: 'double', labelAr: 'إطار مزدوج', labelEn: 'Double' },
  { id: 'dashed', labelAr: 'إطار متقطع', labelEn: 'Dashed' },
  { id: 'corners', labelAr: 'زوايا مسح', labelEn: 'Corners' },
  { id: 'none', labelAr: 'بدون إطار', labelEn: 'None' },
];

const CTA_PRESETS_EN = ['SCAN ME', 'VIEW MENU', 'OPEN PDF', 'SAVE CONTACT', 'FOLLOW US'];
const CTA_PRESETS_AR = ['امسح الرمز', 'تصفح القائمة', 'افتح الملف', 'احفظ الرقم', 'تابعنا'];

function getContrastTextColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0F172A' : '#FFFFFF';
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawTopRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

function drawBottomRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h));
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.closePath();
}

function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  lineWidth: number,
  color: string
) {
  const arm = Math.max(28, Math.round(Math.min(w, h) * 0.14));
  const cr = Math.max(0, Math.min(r, arm * 0.65));

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Top-left
  ctx.beginPath();
  ctx.moveTo(x, y + arm);
  ctx.lineTo(x, y + cr);
  ctx.arcTo(x, y, x + cr, y, cr);
  ctx.lineTo(x + arm, y);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(x + w - arm, y);
  ctx.lineTo(x + w - cr, y);
  ctx.arcTo(x + w, y, x + w, y + cr, cr);
  ctx.lineTo(x + w, y + arm);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(x + w, y + h - arm);
  ctx.lineTo(x + w, y + h - cr);
  ctx.arcTo(x + w, y + h, x + w - cr, y + h, cr);
  ctx.lineTo(x + w - arm, y + h);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(x + arm, y + h);
  ctx.lineTo(x + cr, y + h);
  ctx.arcTo(x, y + h, x, y + h - cr, cr);
  ctx.lineTo(x, y + h - arm);
  ctx.stroke();

  ctx.restore();
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) break;
    }
  }
  lines.push(current);
  return lines.slice(0, maxLines);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (/^https?:\/\//i.test(src) && !src.startsWith(window.location.origin)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image load failed'));
    img.src = src;
  });
}

function buildFramedQrSvg(opts: {
  targetUrl: string;
  ecc: 'M' | 'H';
  qrFgHex: string;
  qrBgHex: string;
  frameStyle: QrFrameBorderStyle;
  frameColorHex: string;
  frameWidth: number;
  frameRadius: number;
  ctaPosition: QrCtaPosition;
  ctaStyle: QrCtaStyle;
  ctaText: string;
}): string {
  const qrData = QRCode.create(opts.targetUrl, { errorCorrectionLevel: opts.ecc });
  const moduleCount = qrData.modules.size;
  const qrSize = 512;
  const quiet = 2;
  const cellSize = qrSize / (moduleCount + quiet * 2);
  const pad = 28;
  const trimmedCta = opts.ctaText.trim();
  const showCta = opts.ctaPosition !== 'none' && trimmedCta.length > 0;
  const ctaHeight = showCta ? 74 : 0;

  const boxW = qrSize + pad * 2;
  const boxH = qrSize + pad * 2 + ctaHeight;
  const outerPad = Math.max(16, opts.frameWidth + 10);
  const svgW = boxW + outerPad * 2;
  const svgH = boxH + outerPad * 2;
  const fx = outerPad;
  const fy = outerPad;
  const rx = Math.max(0, Math.min(opts.frameRadius, 48));
  const sw = Math.max(2, opts.frameWidth);

  const qrOffsetY = fy + (showCta && opts.ctaPosition === 'top' ? ctaHeight : 0) + pad;
  const qrOffsetX = fx + pad;

  const pathParts: string[] = [];
  for (let r = 0; r < moduleCount; r += 1) {
    for (let c = 0; c < moduleCount; c += 1) {
      if (qrData.modules.get(r, c)) {
        const px = (qrOffsetX + (c + quiet) * cellSize).toFixed(2);
        const py = (qrOffsetY + (r + quiet) * cellSize).toFixed(2);
        const cs = cellSize.toFixed(2);
        pathParts.push(`M${px},${py}h${cs}v${cs}h-${cs}z`);
      }
    }
  }

  let borderSvg = '';
  if (opts.frameStyle === 'solid') {
    borderSvg = `<rect x="${fx}" y="${fy}" width="${boxW}" height="${boxH}" rx="${rx}" ry="${rx}" fill="none" stroke="${escapeXml(opts.frameColorHex)}" stroke-width="${sw}" />`;
  } else if (opts.frameStyle === 'dashed') {
    borderSvg = `<rect x="${fx}" y="${fy}" width="${boxW}" height="${boxH}" rx="${rx}" ry="${rx}" fill="none" stroke="${escapeXml(opts.frameColorHex)}" stroke-width="${sw}" stroke-dasharray="${sw * 2.6} ${sw * 1.6}" stroke-linecap="round" />`;
  } else if (opts.frameStyle === 'double') {
    const gap = sw + 8;
    const innerRx = Math.max(0, rx - gap);
    borderSvg = `<rect x="${fx}" y="${fy}" width="${boxW}" height="${boxH}" rx="${rx}" ry="${rx}" fill="none" stroke="${escapeXml(opts.frameColorHex)}" stroke-width="${Math.max(2, Math.round(sw * 0.7))}" />
      <rect x="${fx + gap}" y="${fy + gap}" width="${boxW - gap * 2}" height="${boxH - gap * 2}" rx="${innerRx}" ry="${innerRx}" fill="none" stroke="${escapeXml(opts.frameColorHex)}" stroke-width="${Math.max(2, Math.round(sw * 0.45))}" opacity="0.85" />`;
  } else if (opts.frameStyle === 'corners') {
    const arm = 72;
    const cr = Math.max(0, Math.min(rx, 36));
    const c = escapeXml(opts.frameColorHex);
    const x2 = fx + boxW;
    const y2 = fy + boxH;
    borderSvg = `<g fill="none" stroke="${c}" stroke-width="${sw + 2}" stroke-linecap="round" stroke-linejoin="round">
      <path d="M${fx},${fy + arm} L${fx},${fy + cr} Q${fx},${fy} ${fx + cr},${fy} L${fx + arm},${fy}" />
      <path d="M${x2 - arm},${fy} L${x2 - cr},${fy} Q${x2},${fy} ${x2},${fy + cr} L${x2},${fy + arm}" />
      <path d="M${x2},${y2 - arm} L${x2},${y2 - cr} Q${x2},${y2} ${x2 - cr},${y2} L${x2 - arm},${y2}" />
      <path d="M${fx + arm},${y2} L${fx + cr},${y2} Q${fx},${y2} ${fx},${y2 - cr} L${fx},${y2 - arm}" />
    </g>`;
  }

  let ctaSvg = '';
  if (showCta) {
    const isTop = opts.ctaPosition === 'top';
    const bandY = isTop ? fy : fy + boxH - ctaHeight;
    const isFilled = opts.ctaStyle === 'filled';
    const textColor = isFilled ? getContrastTextColor(opts.frameColorHex) : opts.frameColorHex;
    const dir = /[\u0600-\u06FF]/.test(trimmedCta) ? 'rtl' : 'ltr';

    const bgRect = isFilled
      ? `<path d="${
          isTop
            ? `M${fx + rx},${bandY} L${fx + boxW - rx},${bandY} Q${fx + boxW},${bandY} ${fx + boxW},${bandY + rx} L${fx + boxW},${bandY + ctaHeight} L${fx},${bandY + ctaHeight} L${fx},${bandY + rx} Q${fx},${bandY} ${fx + rx},${bandY} Z`
            : `M${fx},${bandY} L${fx + boxW},${bandY} L${fx + boxW},${bandY + ctaHeight - rx} Q${fx + boxW},${bandY + ctaHeight} ${fx + boxW - rx},${bandY + ctaHeight} L${fx + rx},${bandY + ctaHeight} Q${fx},${bandY + ctaHeight} ${fx},${bandY + ctaHeight - rx} Z`
        }" fill="${escapeXml(opts.frameColorHex)}" />`
      : `<line x1="${fx + 20}" y1="${isTop ? bandY + ctaHeight : bandY}" x2="${fx + boxW - 20}" y2="${isTop ? bandY + ctaHeight : bandY}" stroke="${escapeXml(opts.frameColorHex)}" stroke-width="2" opacity="0.45" />`;

    ctaSvg = `${bgRect}
      <text x="${fx + boxW / 2}" y="${bandY + ctaHeight / 2 + 10}" text-anchor="middle" direction="${dir}" font-family="Cairo, Plus Jakarta Sans, DM Sans, sans-serif" font-size="30" font-weight="700" letter-spacing="${dir === 'ltr' ? '1.8' : '0'}" fill="${escapeXml(textColor)}">${escapeXml(trimmedCta)}</text>`;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${svgW} ${svgH}" width="${svgW}" height="${svgH}">
  <rect x="${fx}" y="${fy}" width="${boxW}" height="${boxH}" rx="${rx}" ry="${rx}" fill="${escapeXml(opts.qrBgHex)}" />
  <path d="${pathParts.join('')}" fill="${escapeXml(opts.qrFgHex)}" />
  ${ctaSvg}
  ${borderSvg}
</svg>`;
}

export const QrPosterStudioModal: React.FC<QrPosterStudioModalProps> = ({
  isOpen,
  onClose,
  locale,
  targetUrl,
  defaultTitle,
  defaultSubtitle,
  defaultFooter,
  defaultLogoUrl = null,
  defaultFgHex = '#0F172A',
  defaultBgHex = '#FFFFFF',
  fileSlug,
}) => {
  const isAr = locale === 'ar';
  const prefersReducedMotion = useReducedMotion();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [activeTab, setActiveTab] = useState<StudioControlTab>('frame');
  const [template, setTemplate] = useState<PosterTemplateId>('table_tent');
  const [ratio, setRatio] = useState<PosterRatioId>('card');
  const [headline, setHeadline] = useState(defaultTitle);
  const [subCaption, setSubCaption] = useState(defaultSubtitle);
  const [footerText, setFooterText] = useState(
    defaultFooter || (isAr ? 'امسح الرمز بالكاميرا' : 'Scan with your camera')
  );
  const [qrFgHex, setQrFgHex] = useState(defaultFgHex);
  const [qrBgHex, setQrBgHex] = useState(defaultBgHex);
  const [accentHex, setAccentHex] = useState('#966B1D');

  // Custom Frame Border & CTA Label state
  const [frameStyle, setFrameStyle] = useState<QrFrameBorderStyle>('solid');
  const [frameColorHex, setFrameColorHex] = useState('#966B1D');
  const [frameWidth, setFrameWidth] = useState(6);
  const [frameRadius, setFrameRadius] = useState(26);
  const [ctaText, setCtaText] = useState(isAr ? 'امسح الرمز' : 'SCAN ME');
  const [ctaPosition, setCtaPosition] = useState<QrCtaPosition>('bottom');
  const [ctaStyle, setCtaStyle] = useState<QrCtaStyle>('filled');

  const [showLogo, setShowLogo] = useState(Boolean(defaultLogoUrl));
  const [customLogoDataUrl, setCustomLogoDataUrl] = useState<string | null>(defaultLogoUrl);
  const [exportStatus, setExportStatus] = useState<string | null>(null);
  const [logoError, setLogoError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setHeadline(defaultTitle);
    setSubCaption(defaultSubtitle);
    setFooterText(defaultFooter || (isAr ? 'امسح الرمز بالكاميرا' : 'Scan with your camera'));
    setQrFgHex(defaultFgHex || '#0F172A');
    setQrBgHex(defaultBgHex || '#FFFFFF');
    setCustomLogoDataUrl(defaultLogoUrl || null);
    setShowLogo(Boolean(defaultLogoUrl));
    setCtaText(isAr ? 'امسح الرمز' : 'SCAN ME');
    setExportStatus(null);
    setLogoError(null);
  }, [
    isOpen,
    defaultTitle,
    defaultSubtitle,
    defaultFooter,
    defaultFgHex,
    defaultBgHex,
    defaultLogoUrl,
    isAr,
  ]);

  const activeTemplate = useMemo(
    () => TEMPLATES.find((t) => t.id === template) || TEMPLATES[0],
    [template]
  );
  const activeRatio = useMemo(
    () => RATIOS.find((r) => r.id === ratio) || RATIOS[1],
    [ratio]
  );

  // Auto-lock error correction to H when a center logo overlays the QR code
  const effectiveEcc: 'M' | 'H' = showLogo && customLogoDataUrl ? 'H' : 'M';

  const handleSelectTemplate = (id: PosterTemplateId) => {
    setTemplate(id);
    const tpl = TEMPLATES.find((t) => t.id === id);
    if (tpl) {
      setAccentHex(tpl.defaultAccent);
      setFrameColorHex(tpl.defaultAccent);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const renderPoster = async () => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      try {
        if ('fonts' in document) {
          await document.fonts.ready;
        }
      } catch {
        // Proceed with system fonts if FontFaceSet isn't ready
      }

      if (cancelled) return;

      const W = activeRatio.width;
      const H = activeRatio.height;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const isDark = activeTemplate.isDark;
      const outerBg = activeTemplate.defaultBg;
      const primaryText = isDark ? '#F8F7F4' : '#0F172A';
      const mutedText = isDark ? '#CBD5E1' : '#475569';
      const borderCol = isDark ? 'rgba(217, 174, 87, 0.35)' : '#DFDCD2';

      // Canvas background
      ctx.fillStyle = outerBg;
      ctx.fillRect(0, 0, W, H);

      const pad = Math.round(W * 0.065);
      const cardX = pad;
      const cardY = pad;
      const cardW = W - pad * 2;
      const cardH = H - pad * 2;

      if (template === 'table_tent') {
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = borderCol;
        ctx.stroke();

        ctx.fillStyle = accentHex;
        drawRoundedRect(ctx, cardX + cardW * 0.25, cardY + 38, cardW * 0.5, 10, 5);
        ctx.fill();
      } else if (template === 'editorial_dark') {
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
        ctx.fillStyle = '#0F192E';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accentHex;
        ctx.stroke();
      } else if (template === 'business_card') {
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#E2DFD7';
        ctx.stroke();

        ctx.save();
        drawRoundedRect(ctx, cardX, cardY, cardW, 24, 12);
        ctx.fillStyle = accentHex;
        ctx.fill();
        ctx.restore();
      } else {
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#EAE7DF';
        ctx.stroke();
      }

      const centerX = W / 2;
      const headlineSize = Math.round(W * (ratio === 'a4' ? 0.056 : 0.05));
      const subSize = Math.round(W * 0.025);
      const footerSize = Math.round(W * 0.022);
      const fontFamily = '"Cairo", "Plus Jakarta Sans", "DM Sans", sans-serif';

      // Headline
      ctx.direction = /[\u0600-\u06FF]/.test(headline) ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = primaryText;
      ctx.font = `700 ${headlineSize}px ${fontFamily}`;

      const headLines = wrapCanvasText(ctx, headline || 'MRF-QR', cardW - 110, 2);
      let cursorY = cardY + (ratio === 'square' ? 76 : 112);
      for (const line of headLines) {
        ctx.fillText(line, centerX, cursorY);
        cursorY += Math.round(headlineSize * 1.24);
      }

      // Sub-caption
      if (subCaption.trim()) {
        ctx.direction = /[\u0600-\u06FF]/.test(subCaption) ? 'rtl' : 'ltr';
        ctx.fillStyle = mutedText;
        ctx.font = `500 ${subSize}px ${fontFamily}`;
        const subLines = wrapCanvasText(ctx, subCaption, cardW - 140, 2);
        cursorY += 8;
        for (const line of subLines) {
          ctx.fillText(line, centerX, cursorY);
          cursorY += Math.round(subSize * 1.35);
        }
      }

      // Framed QR box dimensions (accounting for optional CTA label band)
      const trimmedCta = ctaText.trim();
      const showCta = ctaPosition !== 'none' && trimmedCta.length > 0;
      const availableBottom = cardY + cardH - 125;
      const availableH = Math.max(300, availableBottom - cursorY - 32);

      const ctaHeight = showCta ? Math.round(W * 0.068) : 0;
      const maxQrW = Math.round(cardW * (ratio === 'square' ? 0.52 : 0.58));
      const maxQrH = Math.round(availableH - ctaHeight - 72);
      const qrSize = Math.max(240, Math.min(maxQrW, maxQrH));
      const qrPad = Math.round(qrSize * 0.065);
      const qrFrameW = qrSize + qrPad * 2;
      const qrFrameH = qrSize + qrPad * 2 + ctaHeight;
      const qrFrameX = Math.round(centerX - qrFrameW / 2);
      const qrFrameY = Math.round(cursorY + (availableBottom - cursorY - qrFrameH) / 2);
      const radius = Math.max(0, Math.min(frameRadius, 48));

      // Frame container fill
      drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameW, qrFrameH, radius);
      ctx.fillStyle = qrBgHex;
      ctx.fill();

      // Draw actual high-resolution QR code inside the frame
      const qrOffsetY =
        qrFrameY + (showCta && ctaPosition === 'top' ? ctaHeight : 0) + qrPad;
      const qrOffsetX = qrFrameX + qrPad;

      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, targetUrl, {
        width: qrSize,
        margin: 1,
        errorCorrectionLevel: effectiveEcc,
        color: {
          dark: qrFgHex,
          light: qrBgHex,
        },
      });
      if (cancelled) return;
      ctx.drawImage(qrCanvas, qrOffsetX, qrOffsetY, qrSize, qrSize);

      // Optional center logo overlay
      if (showLogo && customLogoDataUrl) {
        try {
          const logoImg = await loadHtmlImage(customLogoDataUrl);
          if (!cancelled) {
            const logoBoxSize = Math.round(qrSize * 0.22);
            const lx = Math.round(centerX - logoBoxSize / 2);
            const ly = Math.round(qrOffsetY + qrSize / 2 - logoBoxSize / 2);
            const platePad = 10;
            drawRoundedRect(
              ctx,
              lx - platePad,
              ly - platePad,
              logoBoxSize + platePad * 2,
              logoBoxSize + platePad * 2,
              18
            );
            ctx.fillStyle = qrBgHex;
            ctx.fill();
            ctx.save();
            drawRoundedRect(ctx, lx, ly, logoBoxSize, logoBoxSize, 12);
            ctx.clip();
            const scale = Math.max(logoBoxSize / logoImg.width, logoBoxSize / logoImg.height);
            const dw = logoImg.width * scale;
            const dh = logoImg.height * scale;
            ctx.drawImage(logoImg, lx + (logoBoxSize - dw) / 2, ly + (logoBoxSize - dh) / 2, dw, dh);
            ctx.restore();
            setLogoError(null);
          }
        } catch {
          if (!cancelled) {
            setLogoError(
              isAr
                ? 'تعذر تضمين الشعار الخارجي في المعاينة. جرّب رفع صورة من جهازك.'
                : 'Could not embed remote logo. Try uploading a local image.'
            );
          }
        }
      }

      // Call-to-Action Banner Label (top or bottom of QR frame)
      if (showCta) {
        const isTop = ctaPosition === 'top';
        const bandY = isTop ? qrFrameY : qrFrameY + qrFrameH - ctaHeight;
        const isFilled = ctaStyle === 'filled';

        if (isFilled) {
          ctx.save();
          if (isTop) {
            drawTopRoundedRect(ctx, qrFrameX, bandY, qrFrameW, ctaHeight, radius);
          } else {
            drawBottomRoundedRect(ctx, qrFrameX, bandY, qrFrameW, ctaHeight, radius);
          }
          ctx.fillStyle = frameColorHex;
          ctx.fill();
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = frameColorHex;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2;
          const ruleY = isTop ? bandY + ctaHeight : bandY;
          ctx.beginPath();
          ctx.moveTo(qrFrameX + 26, ruleY);
          ctx.lineTo(qrFrameX + qrFrameW - 26, ruleY);
          ctx.stroke();
          ctx.restore();
        }

        const isArabicCta = /[\u0600-\u06FF]/.test(trimmedCta);
        const ctaFontSize = Math.round(W * 0.028);
        ctx.save();
        ctx.direction = isArabicCta ? 'rtl' : 'ltr';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = isFilled ? getContrastTextColor(frameColorHex) : frameColorHex;
        ctx.font = `700 ${ctaFontSize}px ${fontFamily}`;
        ctx.fillText(trimmedCta, centerX, bandY + ctaHeight / 2 + 1, qrFrameW - 44);
        ctx.restore();
      }

      // Custom Frame Border Stroke
      if (frameStyle === 'solid') {
        ctx.save();
        drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameW, qrFrameH, radius);
        ctx.lineWidth = frameWidth;
        ctx.strokeStyle = frameColorHex;
        ctx.stroke();
        ctx.restore();
      } else if (frameStyle === 'dashed') {
        ctx.save();
        drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameW, qrFrameH, radius);
        ctx.lineWidth = frameWidth;
        ctx.strokeStyle = frameColorHex;
        ctx.setLineDash([frameWidth * 2.6, frameWidth * 1.6]);
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.restore();
      } else if (frameStyle === 'double') {
        const gap = Math.max(10, frameWidth + 8);
        ctx.save();
        drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameW, qrFrameH, radius);
        ctx.lineWidth = Math.max(2.5, Math.round(frameWidth * 0.72));
        ctx.strokeStyle = frameColorHex;
        ctx.stroke();

        drawRoundedRect(
          ctx,
          qrFrameX + gap,
          qrFrameY + gap,
          qrFrameW - gap * 2,
          qrFrameH - gap * 2,
          Math.max(0, radius - gap)
        );
        ctx.lineWidth = Math.max(1.5, Math.round(frameWidth * 0.4));
        ctx.globalAlpha = 0.8;
        ctx.stroke();
        ctx.restore();
      } else if (frameStyle === 'corners') {
        drawCornerBrackets(
          ctx,
          qrFrameX,
          qrFrameY,
          qrFrameW,
          qrFrameH,
          radius,
          Math.max(4, frameWidth + 2),
          frameColorHex
        );
      }

      // Footer instruction + clean URL readout
      ctx.direction = /[\u0600-\u06FF]/.test(footerText) ? 'rtl' : 'ltr';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = accentHex;
      ctx.font = `700 ${footerSize}px ${fontFamily}`;
      const footerY = qrFrameY + qrFrameH + (ratio === 'square' ? 24 : 34);
      if (footerText.trim()) {
        ctx.fillText(footerText.trim(), centerX, footerY);
      }

      const cleanUrlLabel = targetUrl.replace(/^https?:\/\//i, '').replace(/\?src=qr$/i, '');
      ctx.direction = 'ltr';
      ctx.fillStyle = mutedText;
      ctx.font = `500 ${Math.round(W * 0.017)}px "IBM Plex Mono", monospace`;
      ctx.fillText(cleanUrlLabel.slice(0, 56), centerX, footerY + footerSize + 12);
    };

    renderPoster().catch((err) => {
      console.error('Poster render error:', err);
    });

    return () => {
      cancelled = true;
    };
  }, [
    isOpen,
    template,
    ratio,
    headline,
    subCaption,
    footerText,
    qrFgHex,
    qrBgHex,
    accentHex,
    frameStyle,
    frameColorHex,
    frameWidth,
    frameRadius,
    ctaText,
    ctaPosition,
    ctaStyle,
    showLogo,
    customLogoDataUrl,
    targetUrl,
    effectiveEcc,
    activeRatio,
    activeTemplate,
    isAr,
  ]);

  if (!isOpen) return null;

  const handleUploadLogo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) {
      setLogoError(isAr ? 'الحد الأقصى للشعار 3 ميجابايت.' : 'Logo must be under 3 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCustomLogoDataUrl(reader.result);
        setShowLogo(true);
        setLogoError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `mrfqr-poster-${fileSlug}-${template}-${frameStyle}-${ratio}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setExportStatus(isAr ? 'تم تنزيل الملصق بدقة عالية (PNG).' : 'High-DPI PNG poster downloaded.');
      setTimeout(() => setExportStatus(null), 2600);
    } catch {
      setLogoError(
        isAr
          ? 'تعذر تصدير PNG بسبب قيود CORS على الشعار الخارجي. ارفع الشعار من جهازك أو أخفه.'
          : 'PNG export blocked by remote logo CORS. Upload the logo file directly or toggle it off.'
      );
    }
  };

  const handleDownloadSvg = () => {
    const svg = buildFramedQrSvg({
      targetUrl,
      ecc: effectiveEcc,
      qrFgHex,
      qrBgHex,
      frameStyle,
      frameColorHex,
      frameWidth,
      frameRadius,
      ctaPosition,
      ctaStyle,
      ctaText,
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mrfqr-qr-${fileSlug}-${frameStyle}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus(
      isAr ? 'تم تنزيل QR المتجه (SVG) مع الإطار واللافتة.' : 'Framed vector SVG downloaded.'
    );
    setTimeout(() => setExportStatus(null), 2600);
  };

  const handlePrint = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let dataUrl = '';
    try {
      dataUrl = canvas.toDataURL('image/png');
    } catch {
      setLogoError(
        isAr
          ? 'تعذر الطباعة بسبب شعار خارجي. ارفع الشعار من جهازك أو أخفه.'
          : 'Cannot print with remote CORS logo. Upload a local logo or toggle it off.'
      );
      return;
    }

    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (doc) {
      doc.open();
      doc.write(`<!doctype html><html><head><title>MRF-QR Poster</title>
        <style>@page{margin:10mm}body{margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#fff}img{max-width:100%;max-height:95vh;object-fit:contain}</style>
        </head><body><img src="${dataUrl}" onload="window.print();setTimeout(()=>window.parent.document.body.removeChild(window.frameElement),600);" /></body></html>`);
      doc.close();
    }
  };

  const ctaPresets = isAr ? CTA_PRESETS_AR : CTA_PRESETS_EN;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className="fixed inset-0 z-50 bg-[#0B1221]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'استوديو ملصقات وبطاقات QR' : 'QR Poster & Card Studio'}
    >
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        className="bg-[#191C24] text-[#E6EBF2] border border-[#2C2E33] rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#2C2E33] bg-[#0F1015]">
          <div>
            <h3 className="text-base font-bold text-[#F1F5F9]">
              {isAr ? 'استوديو ملصقات وبطاقات QR' : 'QR Poster & Card Studio'}
            </h3>
            <p className="text-xs text-[#9EA6B8] mt-0.5 tabular-nums">
              {isAr
                ? `صمّم ملصقاً جاهزاً للطباعة · مستوى التصحيح: ${effectiveEcc}`
                : `Design a print-ready poster or card · Error correction: ${effectiveEcc}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg border border-[#2C2E33] bg-[#191C24] hover:bg-[#2A3038] flex items-center justify-center text-[#9EA6B8] hover:text-white cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Controls */}
          <div className="lg:col-span-5 p-5 space-y-5 border-b lg:border-b-0 lg:border-e border-[#2C2E33]">
            {/* Segmented Control Tabs */}
            <div
              className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#0F1015] border border-[#2C2E33]"
              role="tablist"
            >
              {(
                [
                  {
                    id: 'frame' as StudioControlTab,
                    label: isAr ? 'الإطار واللافتة' : 'Frame & CTA',
                    icon: Frame,
                  },
                  {
                    id: 'template' as StudioControlTab,
                    label: isAr ? 'القالب والألوان' : 'Template',
                    icon: LayoutTemplate,
                  },
                  {
                    id: 'content' as StudioControlTab,
                    label: isAr ? 'النصوص والشعار' : 'Text & Logo',
                    icon: Type,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveTab(tab.id)}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-[11px] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      active
                        ? 'bg-[#D9AE57] text-[#0B1221]'
                        : 'text-[#9EA6B8] hover:text-white'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: FRAME BORDER & CALL-TO-ACTION */}
            {activeTab === 'frame' && (
              <div className="space-y-5">
                {/* Frame Border Style */}
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#E6EBF2]">
                    {isAr ? 'نمط إطار رمز QR' : 'QR Frame Border Style'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {FRAME_STYLES.map((styleOpt) => {
                      const active = frameStyle === styleOpt.id;
                      return (
                        <button
                          key={styleOpt.id}
                          type="button"
                          onClick={() => setFrameStyle(styleOpt.id)}
                          className={`px-2 py-2.5 rounded-lg border text-[11px] font-semibold flex flex-col items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'border-[#D9AE57] bg-[#0B1221] text-white'
                              : 'border-[#2C2E33] bg-[#0F1015] text-[#9EA6B8] hover:bg-[#222631] hover:text-white'
                          }`}
                        >
                          {styleOpt.id === 'corners' ? (
                            <svg
                              className="w-7 h-5 block"
                              viewBox="0 0 28 20"
                              fill="none"
                              stroke={active ? '#D9AE57' : '#9EA6B8'}
                              strokeWidth={2.2}
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              aria-hidden="true"
                            >
                              <path d="M2 7V4a2 2 0 0 1 2-2h3" />
                              <path d="M21 2h3a2 2 0 0 1 2 2v3" />
                              <path d="M26 13v3a2 2 0 0 1-2 2h-3" />
                              <path d="M7 18H4a2 2 0 0 1-2-2v-3" />
                            </svg>
                          ) : (
                            <span
                              className="w-7 h-5 block"
                              aria-hidden="true"
                              style={
                                styleOpt.id === 'solid'
                                  ? {
                                      border: `2px solid ${active ? '#D9AE57' : '#9EA6B8'}`,
                                      borderRadius: '4px',
                                    }
                                  : styleOpt.id === 'double'
                                    ? {
                                        border: `3px double ${active ? '#D9AE57' : '#9EA6B8'}`,
                                        borderRadius: '4px',
                                      }
                                    : styleOpt.id === 'dashed'
                                      ? {
                                          border: `2px dashed ${active ? '#D9AE57' : '#9EA6B8'}`,
                                          borderRadius: '4px',
                                        }
                                      : {
                                          border: `1px solid ${active ? 'rgba(255,255,255,0.28)' : '#3D424D'}`,
                                          borderRadius: '4px',
                                        }
                              }
                            />
                          )}
                          <span>{isAr ? styleOpt.labelAr : styleOpt.labelEn}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Border Width, Radius & Color */}
                <div className="space-y-3 pt-4 border-t border-[#2C2E33]">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EA6B8] mb-1.5">
                        <label htmlFor="qr-frame-width">
                          {isAr ? 'سُمك الإطار' : 'Border Width'}
                        </label>
                        <span className="font-mono tabular-nums text-[#F1F5F9]">{frameWidth}px</span>
                      </div>
                      <input
                        id="qr-frame-width"
                        type="range"
                        min={2}
                        max={14}
                        step={1}
                        value={frameWidth}
                        disabled={frameStyle === 'none'}
                        onChange={(e) => setFrameWidth(Number(e.target.value))}
                        className="w-full accent-[#D9AE57] cursor-pointer disabled:opacity-40"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-[11px] font-semibold text-[#9EA6B8] mb-1.5">
                        <label htmlFor="qr-frame-radius">
                          {isAr ? 'استدارة الزوايا' : 'Corner Radius'}
                        </label>
                        <span className="font-mono tabular-nums text-[#F1F5F9]">{frameRadius}px</span>
                      </div>
                      <input
                        id="qr-frame-radius"
                        type="range"
                        min={0}
                        max={48}
                        step={2}
                        value={frameRadius}
                        onChange={(e) => setFrameRadius(Number(e.target.value))}
                        className="w-full accent-[#D9AE57] cursor-pointer"
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <label
                      htmlFor="qr-frame-color"
                      className="text-xs font-semibold text-[#E6EBF2]"
                    >
                      {isAr ? 'لون الإطار واللافتة' : 'Frame & Label Color'}
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono tabular-nums text-[#9EA6B8]" dir="ltr">
                        {frameColorHex.toUpperCase()}
                      </span>
                      <input
                        id="qr-frame-color"
                        type="color"
                        value={frameColorHex}
                        onChange={(e) => setFrameColorHex(e.target.value)}
                        className="w-10 h-8 rounded-lg border border-[#2C2E33] cursor-pointer p-0.5 bg-[#0F1015]"
                      />
                    </div>
                  </div>
                </div>

                {/* Call-to-Action Text Label */}
                <div className="space-y-3 pt-4 border-t border-[#2C2E33]">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="qr-cta-text" className="text-xs font-bold text-[#E6EBF2]">
                      {isAr ? 'نص لافتة الإجراء (CTA)' : 'Call-to-Action Label'}
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-[#9EA6B8]">
                      {ctaText.length}/36
                    </span>
                  </div>

                  <input
                    id="qr-cta-text"
                    type="text"
                    maxLength={36}
                    value={ctaText}
                    onChange={(e) => setCtaText(e.target.value)}
                    placeholder={isAr ? 'مثال: امسح الرمز' : 'e.g. SCAN ME'}
                    className="w-full px-3 py-2 text-xs font-semibold rounded-lg border border-[#363C46] bg-[#2A3038] text-[#F1F5F9] focus:outline-none focus:border-[#0090E7]"
                  />

                  {/* Quick CTA Preset Buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    {ctaPresets.map((preset) => {
                      const isActive = ctaText.trim().toUpperCase() === preset.toUpperCase();
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setCtaText(preset);
                            if (ctaPosition === 'none') setCtaPosition('bottom');
                          }}
                          className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                            isActive
                              ? 'border-[#D9AE57] bg-[#D9AE57]/15 text-[#D9AE57]'
                              : 'border-[#2C2E33] bg-[#0F1015] text-[#9EA6B8] hover:text-white'
                          }`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>

                  {/* Position & Style */}
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <span className="block text-[11px] font-semibold text-[#9EA6B8] mb-1.5">
                        {isAr ? 'موضع اللافتة' : 'Label Position'}
                      </span>
                      <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[#0F1015] border border-[#2C2E33]">
                        {(
                          [
                            { id: 'bottom' as QrCtaPosition, ar: 'أسفل', en: 'Bottom' },
                            { id: 'top' as QrCtaPosition, ar: 'أعلى', en: 'Top' },
                            { id: 'none' as QrCtaPosition, ar: 'إخفاء', en: 'Off' },
                          ] as const
                        ).map((pos) => (
                          <button
                            key={pos.id}
                            type="button"
                            onClick={() => setCtaPosition(pos.id)}
                            className={`py-1.5 text-[11px] font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap ${
                              ctaPosition === pos.id
                                ? 'bg-[#D9AE57] text-[#0B1221]'
                                : 'text-[#9EA6B8] hover:text-white'
                            }`}
                          >
                            {isAr ? pos.ar : pos.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-[#9EA6B8] mb-1.5">
                        {isAr ? 'مظهر اللافتة' : 'Label Style'}
                      </span>
                      <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-[#0F1015] border border-[#2C2E33]">
                        {(
                          [
                            { id: 'filled' as QrCtaStyle, ar: 'معبأ', en: 'Filled' },
                            { id: 'outline' as QrCtaStyle, ar: 'نصي', en: 'Clean' },
                          ] as const
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            disabled={ctaPosition === 'none'}
                            onClick={() => setCtaStyle(st.id)}
                            className={`py-1.5 text-[11px] font-semibold rounded-md cursor-pointer transition-colors whitespace-nowrap disabled:opacity-40 ${
                              ctaStyle === st.id
                                ? 'bg-[#D9AE57] text-[#0B1221]'
                                : 'text-[#9EA6B8] hover:text-white'
                            }`}
                          >
                            {isAr ? st.ar : st.en}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: TEMPLATE, RATIO & COLORS */}
            {activeTab === 'template' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <label className="block text-xs font-bold text-[#E6EBF2]">
                    {isAr ? 'القالب' : 'Template'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {TEMPLATES.map((tpl) => {
                      const active = tpl.id === template;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => handleSelectTemplate(tpl.id)}
                          className={`px-3 py-2.5 rounded-lg border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                            active
                              ? 'border-[#D9AE57] bg-[#0B1221] text-white'
                              : 'border-[#2C2E33] bg-[#0F1015] text-[#9EA6B8] hover:bg-[#222631] hover:text-white'
                          }`}
                        >
                          <span>{isAr ? tpl.labelAr : tpl.labelEn}</span>
                          <span
                            className="w-3 h-3 rounded-full border border-white/40 shrink-0"
                            style={{ backgroundColor: tpl.defaultAccent }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-2 pt-4 border-t border-[#2C2E33]">
                  <label className="block text-xs font-bold text-[#E6EBF2]">
                    {isAr ? 'المقاس' : 'Paper Ratio'}
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {RATIOS.map((r) => {
                      const active = r.id === ratio;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setRatio(r.id)}
                          className={`px-2 py-2 rounded-lg border text-[11px] font-semibold cursor-pointer transition whitespace-nowrap ${
                            active
                              ? 'border-[#D9AE57] bg-[#D9AE57]/15 text-[#D9AE57]'
                              : 'border-[#2C2E33] bg-[#0F1015] text-[#9EA6B8] hover:bg-[#222631] hover:text-white'
                          }`}
                        >
                          {isAr ? r.labelAr : r.labelEn}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#2C2E33]">
                  <div>
                    <label className="block text-[11px] font-semibold text-[#9EA6B8] mb-1">
                      {isAr ? 'لون QR' : 'QR Color'}
                    </label>
                    <input
                      type="color"
                      value={qrFgHex}
                      onChange={(e) => setQrFgHex(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2C2E33] cursor-pointer p-0.5 bg-[#0F1015]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#9EA6B8] mb-1">
                      {isAr ? 'خلفية QR' : 'QR Surface'}
                    </label>
                    <input
                      type="color"
                      value={qrBgHex}
                      onChange={(e) => setQrBgHex(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2C2E33] cursor-pointer p-0.5 bg-[#0F1015]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[#9EA6B8] mb-1">
                      {isAr ? 'لون التمييز' : 'Accent'}
                    </label>
                    <input
                      type="color"
                      value={accentHex}
                      onChange={(e) => setAccentHex(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#2C2E33] cursor-pointer p-0.5 bg-[#0F1015]"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: TEXT COPY & CENTER LOGO */}
            {activeTab === 'content' && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#E6EBF2] mb-1">
                    {isAr ? 'العنوان الرئيسي' : 'Headline'}
                  </label>
                  <input
                    type="text"
                    value={headline}
                    maxLength={80}
                    onChange={(e) => setHeadline(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#363C46] bg-[#2A3038] text-[#F1F5F9] focus:outline-none focus:border-[#0090E7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#E6EBF2] mb-1">
                    {isAr ? 'النص الفرعي' : 'Sub-caption'}
                  </label>
                  <input
                    type="text"
                    value={subCaption}
                    maxLength={120}
                    onChange={(e) => setSubCaption(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#363C46] bg-[#2A3038] text-[#F1F5F9] focus:outline-none focus:border-[#0090E7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#E6EBF2] mb-1">
                    {isAr ? 'تذييل المسح' : 'Footer Callout'}
                  </label>
                  <input
                    type="text"
                    value={footerText}
                    maxLength={70}
                    onChange={(e) => setFooterText(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[#363C46] bg-[#2A3038] text-[#F1F5F9] focus:outline-none focus:border-[#0090E7]"
                  />
                </div>

                {/* Center Logo */}
                <div className="pt-4 border-t border-[#2C2E33] space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#E6EBF2] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={showLogo}
                        onChange={(e) => setShowLogo(e.target.checked)}
                        className="rounded accent-[#D9AE57]"
                      />
                      {isAr ? 'إظهار شعار بالمنتصف' : 'Center Logo Overlay'}
                    </label>
                    <span className="text-[11px] font-mono tabular-nums text-[#9EA6B8]">
                      {effectiveEcc === 'H' ? 'ECC H' : 'ECC M'}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleUploadLogo}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#2C2E33] bg-[#0F1015] hover:bg-[#222631] text-xs font-semibold text-[#F1F5F9] cursor-pointer whitespace-nowrap"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#D9AE57]" />
                      {isAr ? 'رفع شعار' : 'Upload Logo'}
                    </button>
                    {customLogoDataUrl ? (
                      <button
                        type="button"
                        onClick={() => {
                          setCustomLogoDataUrl(null);
                          setShowLogo(false);
                          setLogoError(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FC424A]/40 bg-[#FC424A]/15 text-xs font-semibold text-[#FF6B72] cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {isAr ? 'إزالة' : 'Remove'}
                      </button>
                    ) : null}
                  </div>
                  {logoError ? <p className="text-[11px] text-[#FF6B72]">{logoError}</p> : null}
                </div>
              </div>
            )}
          </div>

          {/* Live Canvas Preview */}
          <div className="lg:col-span-7 bg-[#0F1015] p-5 sm:p-7 flex flex-col items-center justify-center gap-4">
            <motion.div
              key={`${template}-${ratio}`}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
              className="w-full flex items-center justify-center"
            >
              <motion.div
                whileHover={prefersReducedMotion ? undefined : { y: -5, scale: 1.018 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.992 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="group relative rounded-xl overflow-hidden border border-[#2C2E33] bg-[#0B1221] shadow-[0_14px_34px_rgba(0,0,0,0.55)] hover:shadow-[0_24px_48px_rgba(0,0,0,0.72)] hover:border-[#D9AE57]/75 transition-[box-shadow,border-color] duration-300"
              >
                <canvas
                  ref={canvasRef}
                  className="block max-h-[470px] w-auto max-w-full"
                />
                {!prefersReducedMotion && (
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-[150%] transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent -skew-x-12"
                  />
                )}
              </motion.div>
            </motion.div>

            {exportStatus ? (
              <motion.div
                initial={prefersReducedMotion ? false : { opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2EE57D]"
              >
                <Check className="w-3.5 h-3.5" />
                {exportStatus}
              </motion.div>
            ) : null}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0"
              >
                <Download className="w-3.5 h-3.5" />
                {isAr ? 'تنزيل PNG عالي الدقة' : 'Download PNG'}
              </button>
              <button
                type="button"
                onClick={handleDownloadSvg}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2C2E33] bg-[#191C24] hover:bg-[#222631] hover:border-[#D9AE57]/70 text-[#F1F5F9] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0"
              >
                <Download className="w-3.5 h-3.5 text-[#D9AE57]" />
                {isAr ? 'ملف QR SVG' : 'Framed QR SVG'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#2C2E33] bg-[#191C24] hover:bg-[#222631] hover:border-[#D9AE57]/70 text-[#F1F5F9] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-all duration-200 hover:-translate-y-0.5 hover:shadow-sm active:translate-y-0"
              >
                <Printer className="w-3.5 h-3.5 text-[#D9AE57]" />
                {isAr ? 'طباعة' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
};
