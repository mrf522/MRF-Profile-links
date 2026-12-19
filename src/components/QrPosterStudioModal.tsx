import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Download,
  Image as ImageIcon,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import type { LocaleCode } from '../types';

export type PosterTemplateId = 'minimal' | 'table_tent' | 'business_card' | 'editorial_dark';
export type PosterRatioId = 'square' | 'card' | 'a4';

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

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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
    setExportStatus(null);
    setLogoError(null);
  }, [isOpen, defaultTitle, defaultSubtitle, defaultFooter, defaultFgHex, defaultBgHex, defaultLogoUrl, isAr]);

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
        // Framed editorial table-tent card with accent top rule
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = borderCol;
        ctx.stroke();

        // Subtle fold header bar
        ctx.fillStyle = accentHex;
        drawRoundedRect(ctx, cardX + cardW * 0.25, cardY + 38, cardW * 0.5, 10, 5);
        ctx.fill();
      } else if (template === 'editorial_dark') {
        // Fine metallic hairline border on obsidian canvas
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
        ctx.fillStyle = '#0F192E';
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = accentHex;
        ctx.stroke();
      } else if (template === 'business_card') {
        // Crisp card with inner vertical geometry
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 28);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#E2DFD7';
        ctx.stroke();

        // Top cobalt/accent band
        ctx.save();
        drawRoundedRect(ctx, cardX, cardY, cardW, 24, 12);
        ctx.fillStyle = accentHex;
        ctx.fill();
        ctx.restore();
      } else {
        // Minimal hairline frame
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 24);
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#EAE7DF';
        ctx.stroke();
      }

      // Compute responsive layout zones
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
      let cursorY = cardY + (ratio === 'square' ? 86 : 120);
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
        cursorY += 10;
        for (const line of subLines) {
          ctx.fillText(line, centerX, cursorY);
          cursorY += Math.round(subSize * 1.35);
        }
      }

      // QR matrix size
      const qrBoxMaxW = Math.round(cardW * (ratio === 'square' ? 0.56 : 0.62));
      const qrBoxMaxH = Math.round(cardH * 0.5);
      const qrSize = Math.min(qrBoxMaxW, qrBoxMaxH);
      const qrPad = Math.round(qrSize * 0.06);
      const qrFrameSize = qrSize + qrPad * 2;
      const qrFrameX = Math.round(centerX - qrFrameSize / 2);
      const availableBottom = cardY + cardH - 135;
      const qrFrameY = Math.round(cursorY + (availableBottom - cursorY - qrFrameSize) / 2);

      // QR white/custom surface card
      drawRoundedRect(ctx, qrFrameX, qrFrameY, qrFrameSize, qrFrameSize, 28);
      ctx.fillStyle = qrBgHex;
      ctx.fill();
      ctx.lineWidth = template === 'editorial_dark' ? 4 : 2;
      ctx.strokeStyle = template === 'editorial_dark' ? accentHex : borderCol;
      ctx.stroke();

      // Draw actual high-resolution QR code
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
      ctx.drawImage(qrCanvas, qrFrameX + qrPad, qrFrameY + qrPad, qrSize, qrSize);

      // Optional center logo overlay
      if (showLogo && customLogoDataUrl) {
        try {
          const logoImg = await loadHtmlImage(customLogoDataUrl);
          if (!cancelled) {
            const logoBoxSize = Math.round(qrSize * 0.22);
            const lx = Math.round(centerX - logoBoxSize / 2);
            const ly = Math.round(qrFrameY + qrPad + qrSize / 2 - logoBoxSize / 2);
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

      // Footer instruction + clean URL readout
      ctx.direction = /[\u0600-\u06FF]/.test(footerText) ? 'rtl' : 'ltr';
      ctx.fillStyle = template === 'editorial_dark' ? accentHex : accentHex;
      ctx.font = `700 ${footerSize}px ${fontFamily}`;
      const footerY = qrFrameY + qrFrameSize + (ratio === 'square' ? 30 : 42);
      if (footerText.trim()) {
        ctx.fillText(footerText.trim(), centerX, footerY);
      }

      // Clean short URL footer
      const cleanUrlLabel = targetUrl.replace(/^https?:\/\//i, '').replace(/\?src=qr$/i, '');
      ctx.direction = 'ltr';
      ctx.fillStyle = mutedText;
      ctx.font = `500 ${Math.round(W * 0.017)}px "IBM Plex Mono", monospace`;
      ctx.fillText(cleanUrlLabel.slice(0, 56), centerX, footerY + footerSize + 14);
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
      a.download = `mrfqr-poster-${fileSlug}-${template}-${ratio}.png`;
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

  const handleDownloadSvg = async () => {
    const svg = await QRCode.toString(targetUrl, {
      type: 'svg',
      width: 1024,
      margin: 2,
      errorCorrectionLevel: effectiveEcc,
      color: {
        dark: qrFgHex,
        light: qrBgHex,
      },
    });
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mrfqr-qr-${fileSlug}.svg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setExportStatus(isAr ? 'تم تنزيل ملف SVG المتجه.' : 'Vector SVG downloaded.');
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

    // Print via hidden iframe (avoids window.open popup blocking in iframes)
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

  return (
    <div
      className="fixed inset-0 z-50 bg-[#0B1221]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={isAr ? 'استوديو ملصقات وبطاقات QR' : 'QR Poster & Card Studio'}
    >
      <div className="bg-white border border-[#DFDCD2] rounded-2xl w-full max-w-5xl shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-[#E2DFD7] bg-[#F8F7F4]">
          <div>
            <h3 className="text-base font-bold text-[#0F172A]">
              {isAr ? 'استوديو ملصقات وبطاقات QR' : 'QR Poster & Card Studio'}
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              {isAr
                ? `صمّم ملصقاً جاهزاً للطباعة · مستوى التصحيح: ${effectiveEcc}`
                : `Design a print-ready poster or card · Error correction: ${effectiveEcc}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-[#DFDCD2] bg-white hover:bg-[#F1EFE9] flex items-center justify-center text-[#334155] cursor-pointer"
            aria-label={isAr ? 'إغلاق' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* Controls */}
          <div className="lg:col-span-5 p-5 space-y-5 border-b lg:border-b-0 lg:border-e border-[#E2DFD7]">
            {/* Template */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#334155]">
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
                      className={`px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-between cursor-pointer transition ${
                        active
                          ? 'border-[#0F172A] bg-[#0F172A] text-white'
                          : 'border-[#DFDCD2] bg-white text-[#334155] hover:bg-[#F8F7F4]'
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

            {/* Ratio */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#334155]">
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
                          ? 'border-[#966B1D] bg-[#FBF6EB] text-[#7A5412]'
                          : 'border-[#DFDCD2] bg-white text-[#475569] hover:bg-[#F8F7F4]'
                      }`}
                    >
                      {isAr ? r.labelAr : r.labelEn}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Copy */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isAr ? 'العنوان الرئيسي' : 'Headline'}
                </label>
                <input
                  type="text"
                  value={headline}
                  maxLength={80}
                  onChange={(e) => setHeadline(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DFDCD2] bg-white text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isAr ? 'النص الفرعي' : 'Sub-caption'}
                </label>
                <input
                  type="text"
                  value={subCaption}
                  maxLength={120}
                  onChange={(e) => setSubCaption(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DFDCD2] bg-white text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  {isAr ? 'تذييل المسح' : 'Scan Callout'}
                </label>
                <input
                  type="text"
                  value={footerText}
                  maxLength={70}
                  onChange={(e) => setFooterText(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-[#DFDCD2] bg-white text-[#0F172A] focus:outline-none focus:border-[#0F172A]"
                />
              </div>
            </div>

            {/* Colors */}
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  {isAr ? 'لون QR' : 'QR Color'}
                </label>
                <input
                  type="color"
                  value={qrFgHex}
                  onChange={(e) => setQrFgHex(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#DFDCD2] cursor-pointer p-0.5 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  {isAr ? 'خلفية QR' : 'QR Surface'}
                </label>
                <input
                  type="color"
                  value={qrBgHex}
                  onChange={(e) => setQrBgHex(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#DFDCD2] cursor-pointer p-0.5 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  {isAr ? 'لون التمييز' : 'Accent'}
                </label>
                <input
                  type="color"
                  value={accentHex}
                  onChange={(e) => setAccentHex(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#DFDCD2] cursor-pointer p-0.5 bg-white"
                />
              </div>
            </div>

            {/* Center Logo */}
            <div className="pt-3 border-t border-[#EAE7DF] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#334155] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showLogo}
                    onChange={(e) => setShowLogo(e.target.checked)}
                    className="rounded border-[#CBD5E1]"
                  />
                  {isAr ? 'إظهار شعار بالمنتصف' : 'Center Logo Overlay'}
                </label>
                <span className="text-[11px] font-mono text-[#64748B]">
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
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFDCD2] bg-white hover:bg-[#F8F7F4] text-xs font-semibold text-[#0F172A] cursor-pointer"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] text-xs font-semibold text-[#991B1B] cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isAr ? 'إزالة' : 'Remove'}
                  </button>
                ) : null}
              </div>
              {logoError ? <p className="text-[11px] text-[#B91C1C]">{logoError}</p> : null}
            </div>
          </div>

          {/* Live Canvas Preview */}
          <div className="lg:col-span-7 bg-[#F3F1EB] p-5 flex flex-col items-center justify-center gap-4">
            <div className="w-full flex items-center justify-center">
              <canvas
                ref={canvasRef}
                className="max-h-[470px] w-auto max-w-full rounded-xl shadow-md border border-[#DFDCD2] bg-white"
              />
            </div>

            {exportStatus ? (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#166534]">
                <Check className="w-3.5 h-3.5" />
                {exportStatus}
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadPng}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                {isAr ? 'تنزيل PNG عالي الدقة' : 'Download PNG'}
              </button>
              <button
                type="button"
                onClick={() => void handleDownloadSvg()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DFDCD2] bg-white hover:bg-[#F8F7F4] text-[#0F172A] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                <Download className="w-3.5 h-3.5" />
                {isAr ? 'ملف QR SVG' : 'QR Vector SVG'}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DFDCD2] bg-white hover:bg-[#F8F7F4] text-[#0F172A] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition"
              >
                <Printer className="w-3.5 h-3.5" />
                {isAr ? 'طباعة' : 'Print'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
