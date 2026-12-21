import { useEffect, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import {
  AlertTriangle,
  ArrowUpLeft,
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Globe,
  Headphones,
  MapPin,
  MessageCircle,
  MessageSquare,
  MoreVertical,
  Play,
  Send,
} from 'lucide-react';
import type { BioButtonDesign, BioPublicPayload, LocaleCode } from '../types';
import { apiRequest } from '../lib/api';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import {
  BIO_THEMES,
  getButtonRadiusClass,
  getCardShadowValue,
  isSafeDisplayUrl,
  resolveEffectiveBioTheme,
} from '../lib/bioThemes';
import { BioSocialIcon } from './BioSocialIcon';
import { BioLinkBadge } from './BioLinkBadge';
import { BioLiveBackground } from './BioLiveBackground';
import { QrCodePayloadCard } from './QrCodeBlockCreator';

interface PublicBioPageProps {
  handle: string;
  locale: LocaleCode;
  whatsappNumber?: string;
  onToggleLocale?: () => void;
  onBackHome?: () => void;
  previewData?: BioPublicPayload;
  compactPreview?: boolean;
}

interface BioStoppedPayload {
  stopped: true;
  reason?: 'suspended' | 'trial_ended';
  handle?: string;
  displayName?: string;
  whatsappNumber?: string;
}

function isDirectVideoPlaybackUrl(
  url: string,
  embedProvider?: 'youtube' | 'vimeo' | 'spotify' | 'direct_video' | null
): boolean {
  if (embedProvider === 'direct_video') return true;
  const trimmed = (url || '').trim();
  if (/^\/api\/public\/bio\/video\//i.test(trimmed)) return true;
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(trimmed);
}

interface BioInquiryFormCardProps {
  handle: string;
  linkId: number;
  title: string;
  subtitle: string;
  fallbackUrl: string;
  locale: LocaleCode;
  isPreview: boolean;
  radiusClass: string;
  cardShadowCss: string;
  theme: (typeof BIO_THEMES)[keyof typeof BIO_THEMES];
}

function BioInquiryFormCard({
  handle,
  linkId,
  title,
  subtitle,
  fallbackUrl,
  locale,
  isPreview,
  radiusClass,
  cardShadowCss,
  theme,
}: BioInquiryFormCardProps) {
  const isAr = locale === 'ar';
  const [senderName, setSenderName] = useState('');
  const [senderContact, setSenderContact] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPreview) {
      setErrorMsg(
        isAr
          ? 'الإرسال معطّل داخل المعاينة. جرّبه من صفحتك المنشورة.'
          : 'Form submission is disabled in preview mode. Test on your live page.'
      );
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await apiRequest(`/api/public/bio/${encodeURIComponent(handle)}/inquire`, {
        method: 'POST',
        body: {
          bioLinkId: linkId,
          senderName,
          senderContact,
          message,
          website,
        },
      });
      setSubmitted(true);
      setSenderName('');
      setSenderContact('');
      setMessage('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : isAr
            ? 'تعذر إرسال الرسالة، حاول مجدداً.'
            : 'Unable to send inquiry. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`border p-4 backdrop-blur-md transition-shadow ${radiusClass}`}
      style={{
        backgroundColor: theme.isDark ? 'rgba(255, 255, 255, 0.055)' : 'rgba(255, 255, 255, 0.88)',
        borderColor: theme.isDark ? 'rgba(255, 255, 255, 0.11)' : theme.cardBorder,
        color: theme.textPrimary,
        boxShadow: cardShadowCss,
      }}
    >
      <div className="flex items-start gap-2.5 mb-3">
        <span
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: theme.accentBg, color: theme.accentText }}
        >
          <MessageSquare className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold leading-snug">{title}</div>
          {subtitle ? (
            <p className="text-xs mt-0.5 opacity-80" style={{ color: theme.textSecondary }}>
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>

      {submitted ? (
        <div className="py-4 text-center space-y-2">
          <div
            className="w-9 h-9 mx-auto rounded-full flex items-center justify-center"
            style={{ backgroundColor: theme.accentBg, color: theme.accentText }}
          >
            <Check className="w-4 h-4" />
          </div>
          <p className="text-xs font-semibold">
            {isAr ? 'تم إرسال رسالتك بنجاح! سنتواصل معك قريباً.' : 'Inquiry sent! We will get back to you soon.'}
          </p>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="text-xs underline opacity-80 hover:opacity-100 cursor-pointer"
            style={{ color: theme.textSecondary }}
          >
            {isAr ? 'إرسال رسالة أخرى' : 'Send another message'}
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-2.5">
          {/* Hidden honeypot against spam bots */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
            aria-hidden="true"
          />
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              type="text"
              required
              maxLength={120}
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder={isAr ? 'الاسم الكامل' : 'Your name'}
              className="w-full px-3 py-2 text-xs rounded-lg border focus:outline-none"
              style={{
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                borderColor: theme.cardBorder,
                color: theme.textPrimary,
              }}
            />
            <input
              type="text"
              required
              maxLength={160}
              dir="ltr"
              value={senderContact}
              onChange={(e) => setSenderContact(e.target.value)}
              placeholder={isAr ? 'الهاتف أو البريد الإلكتروني' : 'Phone or email'}
              className="w-full px-3 py-2 text-xs rounded-lg border focus:outline-none"
              style={{
                backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
                borderColor: theme.cardBorder,
                color: theme.textPrimary,
              }}
            />
          </div>
          <textarea
            required
            rows={2}
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={isAr ? 'اكتب رسالتك أو استفسارك...' : 'Write your message or booking request...'}
            className="w-full px-3 py-2 text-xs rounded-lg border focus:outline-none resize-none"
            style={{
              backgroundColor: theme.isDark ? 'rgba(255,255,255,0.06)' : '#FFFFFF',
              borderColor: theme.cardBorder,
              color: theme.textPrimary,
            }}
          />
          {errorMsg ? (
            <p className="text-[11px] text-rose-500 font-medium">{errorMsg}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="submit"
              disabled={submitting}
              className={`flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold cursor-pointer transition hover:opacity-95 ${radiusClass}`}
              style={{ backgroundColor: theme.accentBg, color: theme.accentText }}
            >
              <Send className="w-3.5 h-3.5" />
              <span>
                {submitting
                  ? isAr
                    ? 'جاري الإرسال...'
                    : 'Sending...'
                  : isAr
                    ? 'إرسال الرسالة'
                    : 'Send Inquiry'}
              </span>
            </button>
            {fallbackUrl && isSafeDisplayUrl(fallbackUrl) ? (
              <a
                href={fallbackUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`px-3 py-2 text-xs font-semibold border transition hover:opacity-85 ${radiusClass}`}
                style={{ borderColor: theme.cardBorder, color: theme.textPrimary }}
              >
                {isAr ? 'محادثة مباشرة' : 'Direct chat'}
              </a>
            ) : null}
          </div>
        </form>
      )}
    </div>
  );
}

export function PublicBioPage({
  handle,
  locale,
  whatsappNumber,
  onToggleLocale,
  onBackHome,
  previewData,
  compactPreview = false,
}: PublicBioPageProps) {
  const [payload, setPayload] = useState<BioPublicPayload | null>(previewData ?? null);
  const [stoppedInfo, setStoppedInfo] = useState<BioStoppedPayload | null>(null);
  const [loading, setLoading] = useState(!previewData);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [copiedLinkId, setCopiedLinkId] = useState<number | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    setAvatarFailed(false);
  }, [previewData?.profile.avatarUrl, payload?.profile.avatarUrl]);

  useEffect(() => {
    if (compactPreview) return;
    const onScroll = () => {
      const el = document.documentElement;
      const max = el.scrollHeight - el.clientHeight;
      if (max <= 8) {
        setScrollProgress(0);
        return;
      }
      setScrollProgress(Math.min(1, Math.max(0, window.scrollY / max)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [compactPreview]);

  const handleCardPointerMove = (e: PointerEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  };

  useEffect(() => {
    if (previewData) {
      setPayload(previewData);
      setStoppedInfo(null);
      setLoading(false);
      setErrorCode(null);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorCode(null);
    setStoppedInfo(null);

    const search = window.location.search;
    const params = new URLSearchParams(search);
    const srcQuery = params.get('src') === 'qr' ? '?src=qr' : '';

    apiRequest<BioPublicPayload | BioStoppedPayload>(
      `/api/public/bio/${encodeURIComponent(handle)}${srcQuery}`
    )
      .then((res) => {
        if (!cancelled) {
          if ('stopped' in res && res.stopped) {
            setPayload(null);
            setStoppedInfo(res);
          } else {
            setStoppedInfo(null);
            setPayload(res as BioPublicPayload);
          }
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const code =
            err && typeof err === 'object' && 'code' in err
              ? String((err as { code?: string }).code || 'BIO_NOT_FOUND')
              : 'BIO_NOT_FOUND';
          setErrorCode(code);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [handle, previewData]);

  const handleTrackClick = (linkId: number) => {
    if (previewData) return;
    try {
      const endpoint = `/api/public/bio/click/${linkId}`;
      if (navigator.sendBeacon) {
        const blob = new Blob([JSON.stringify({})], { type: 'application/json' });
        navigator.sendBeacon(endpoint, blob);
      } else {
        fetch(endpoint, { method: 'POST', keepalive: true }).catch(() => {});
      }
    } catch {
      // Non-blocking analytics
    }
  };

  const handleCopyIndividualLink = async (
    e: MouseEvent<HTMLButtonElement>,
    linkId: number,
    rawUrl: string
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const absoluteUrl = rawUrl.startsWith('/')
      ? `${window.location.origin}${rawUrl}`
      : rawUrl;
    try {
      await navigator.clipboard.writeText(absoluteUrl);
      setCopiedLinkId(linkId);
      window.setTimeout(() => {
        setCopiedLinkId((prev) => (prev === linkId ? null : prev));
      }, 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#070B13] flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-[460px] space-y-5">
          <div className="flex flex-col items-center space-y-3">
            <div className="h-24 w-24 rounded-full bg-white/10 animate-pulse" />
            <div className="h-6 w-48 rounded-lg bg-white/10 animate-pulse" />
            <div className="h-4 w-32 rounded-md bg-white/5 animate-pulse" />
          </div>
          <div className="flex gap-2.5">
            <div className="h-12 flex-1 rounded-2xl bg-white/10 animate-pulse" />
            <div className="h-12 w-12 rounded-2xl bg-white/10 animate-pulse" />
          </div>
          <div className="space-y-3 pt-2">
            <div className="h-16 w-full rounded-2xl bg-white/8 animate-pulse" />
            <div className="h-16 w-full rounded-2xl bg-white/8 animate-pulse" />
            <div className="h-16 w-full rounded-2xl bg-white/8 animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (stoppedInfo || errorCode === 'BIO_UNPUBLISHED') {
    const activeHandle = stoppedInfo?.handle || handle;
    const isTrialEnded = stoppedInfo?.reason === 'trial_ended';
    const managerWhatsapp = stoppedInfo?.whatsappNumber || whatsappNumber || '07729298910';
    const prefilledMsg =
      locale === 'ar'
        ? `مرحباً مدير النظام، صفحتي @${activeHandle} معلّقة أو انتهت الفترة التجريبية. أرغب في التواصل لإعادة التفعيل.`
        : `Hello manager, my @${activeHandle} page is suspended or the free trial has ended. I would like to reactivate my account.`;
    const waHref = buildWhatsAppUrl(managerWhatsapp, prefilledMsg);

    return (
      <div
        dir={locale === 'ar' ? 'rtl' : 'ltr'}
        className="min-h-screen bg-[#070b13] text-[#F5F2EB] flex flex-col items-center justify-center px-4 py-10 relative overflow-hidden"
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              'radial-gradient(circle at 50% 15%, rgba(217, 174, 87, 0.18), transparent 55%)',
          }}
        />
        <div className="relative w-full max-w-md bg-[#0d1524] border border-[#24324a] rounded-2xl p-7 sm:p-8 text-center shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <span className="font-mono text-xs font-semibold tracking-wider text-[#D9AE57]" dir="ltr">
              @{activeHandle}
            </span>
            {onToggleLocale && (
              <button
                type="button"
                onClick={onToggleLocale}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-300 border border-[#24324a] rounded-lg hover:bg-white/5 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#D9AE57]" />
                <span>{locale === 'ar' ? 'EN' : 'العربية'}</span>
              </button>
            )}
          </div>

          <div className="mx-auto mb-5 w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-400/30 flex items-center justify-center text-amber-400">
            <AlertTriangle className="w-7 h-7" />
          </div>

          <h1 className="text-xl sm:text-2xl font-bold text-white leading-snug mb-3">
            {locale === 'ar'
              ? 'حسابك معلّق أو انتهت الفترة التجريبية'
              : 'Account Suspended or Free Trial Ended'}
          </h1>

          <p className="text-sm text-slate-300 leading-relaxed mb-2">
            {locale === 'ar'
              ? isTrialEnded
                ? 'انتهت الفترة التجريبية أو الاشتراك الخاص بهذه الصفحة. يرجى التواصل مع المدير عبر واتساب لتجديد وتفعيل صفحتك.'
                : 'تم إيقاف هذه الصفحة أو تعليق الحساب مؤقتاً. يرجى التواصل مع المدير عبر واتساب لإعادة التفعيل.'
              : isTrialEnded
                ? 'Your free trial or subscription for this page has ended. Please contact the manager on WhatsApp to renew and reactivate your page.'
                : 'This @handle page is currently suspended. Please contact the manager on WhatsApp to reactivate your account.'}
          </p>

          <p className="text-xs text-slate-400 mb-6" dir="ltr">
            {locale === 'ar' ? 'واتساب الإدارة:' : 'Manager WhatsApp:'}{' '}
            <span className="font-mono font-semibold text-[#D9AE57]">{managerWhatsapp}</span>
          </p>

          <div className="space-y-3">
            {waHref && (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-bold rounded-xl bg-[#25D366] hover:bg-[#20bd5a] text-[#07110b] transition-colors shadow-lg"
              >
                <MessageCircle className="w-4 h-4 shrink-0" />
                <span>
                  {locale === 'ar'
                    ? 'تواصل مع المدير عبر واتساب'
                    : 'Contact Manager on WhatsApp'}
                </span>
              </a>
            )}

            {onBackHome && (
              <button
                type="button"
                onClick={onBackHome}
                className="w-full inline-flex items-center justify-center px-5 py-2.5 text-xs font-semibold text-slate-300 border border-[#24324a] rounded-xl hover:bg-white/5 transition-colors cursor-pointer"
              >
                {locale === 'ar' ? 'العودة إلى الرئيسية' : 'Go to Homepage'}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (errorCode || !payload) {
    return (
      <div className="min-h-screen bg-[#F8F7F4] text-[#0F172A] flex items-center justify-center px-4">
        <div className="max-w-md w-full bg-white border border-[#E2DFD7] rounded-xl p-8 text-center">
          <p className="font-mono text-xs uppercase tracking-widest text-[#966B1D] mb-2">
            @{handle}
          </p>
          <h1 className="text-xl font-bold text-[#0F172A] mb-2">
            {locale === 'ar' ? 'الصفحة غير موجودة' : 'Profile not found'}
          </h1>
          <p className="text-sm text-slate-600 mb-6">
            {locale === 'ar'
              ? 'تحقق من صحة الرابط أو امسح رمز QR مرة أخرى.'
              : 'Verify the handle URL or rescan the QR code.'}
          </p>
          {onBackHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center justify-center px-5 py-2.5 text-sm font-semibold bg-[#0B1221] text-[#F5F2EB] rounded-lg hover:bg-[#131E35] transition-colors cursor-pointer"
            >
              {locale === 'ar' ? 'العودة إلى الرئيسية' : 'Go to Homepage'}
            </button>
          )}
        </div>
      </div>
    );
  }

  const { profile, links } = payload;
  const theme = resolveEffectiveBioTheme(profile.themePreset, profile.customAccentHex);
  const cardShadowCss = getCardShadowValue(profile.cardShadow, theme.isDark, theme.accentBg);
  const radiusClass = getButtonRadiusClass(profile.buttonStyle);
  const initials = (profile.displayName || profile.handle)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'QR';

  const vcardDownloadHref = previewData
    ? `/api/public/bio/${encodeURIComponent(profile.handle)}/vcard?preview=1`
    : `/api/public/bio/${encodeURIComponent(profile.handle)}/vcard`;

  const outerClass = compactPreview
    ? 'relative overflow-hidden w-full min-h-full px-3.5 py-5 transition-colors'
    : 'relative overflow-hidden min-h-screen w-full px-4 py-8 sm:py-10 transition-colors flex flex-col justify-between';

  const LinkArrow = locale === 'ar' ? ArrowUpLeft : ArrowUpRight;
  const LinkChevron = locale === 'ar' ? ChevronLeft : ChevronRight;
  const buttonDesign: BioButtonDesign = profile.buttonDesign || 'glass';
  const badgeVariant: 'live' | 'vibrant' = buttonDesign === 'vibrant' ? 'vibrant' : 'live';
  const medallionRadiusClass =
    profile.buttonStyle === 'sharp'
      ? 'rounded-none'
      : profile.buttonStyle === 'pill'
        ? 'rounded-full'
        : 'rounded-[12px]';

  const backgroundImage =
    theme.pageGradient ||
    (theme.isDark
      ? 'radial-gradient(circle at 50% 0%, rgba(217, 174, 87, 0.12), transparent 55%)'
      : 'radial-gradient(circle at 50% 0%, rgba(30, 64, 175, 0.06), transparent 55%)');

  const avatarShape = profile.avatarShape || 'circle';
  const rawAvatarSize = Number(profile.avatarSize);
  const avatarSize = Number.isFinite(rawAvatarSize)
    ? Math.min(180, Math.max(64, Math.round(rawAvatarSize)))
    : 96;
  const effectiveAvatarSize = compactPreview ? Math.round(avatarSize * 0.85) : avatarSize;
  const bannerHeight = Math.round(avatarSize * (compactPreview ? 1.15 : 1.45));
  const isBannerAvatar = avatarShape === 'banner';
  const avatarRadiusClass = avatarShape === 'circle' ? 'rounded-full' : 'rounded-2xl';
  const avatarBoxStyle = isBannerAvatar
    ? { height: `${bannerHeight}px` }
    : {
        width: `${effectiveAvatarSize}px`,
        height: `${effectiveAvatarSize}px`,
        maxWidth: '100%',
      };

  const glassSurface = theme.isDark
    ? 'rgba(255, 255, 255, 0.06)'
    : 'rgba(255, 255, 255, 0.86)';
  const glassBorder = theme.isDark
    ? 'rgba(255, 255, 255, 0.13)'
    : 'rgba(15, 23, 42, 0.09)';
  const innerHighlight = theme.isDark
    ? 'inset 0 1px 0 rgba(255, 255, 255, 0.14)'
    : 'inset 0 1px 0 rgba(255, 255, 255, 0.9)';
  const cardSurface = profile.cardShadow === 'none' ? theme.surfaceBg : glassSurface;
  const stageBg = theme.isDark
    ? 'rgba(10, 14, 24, 0.42)'
    : 'rgba(255, 255, 255, 0.56)';
  const stageBorder = theme.isDark
    ? 'rgba(255, 255, 255, 0.08)'
    : 'rgba(15, 23, 42, 0.07)';
  const pointerGlow = theme.isDark
    ? `${theme.accentBg}28`
    : `${theme.accentBg}1A`;

  return (
    <div
      className={outerClass}
      style={{
        backgroundColor: theme.pageBg,
        color: theme.textPrimary,
        backgroundImage,
      }}
    >
      {/* Ultra-thin scroll progress hairline */}
      {!compactPreview && (
        <div
          aria-hidden="true"
          className="fixed top-0 inset-x-0 h-[2px] z-30 pointer-events-none origin-left transition-transform duration-150"
          style={{
            backgroundColor: theme.accentBg,
            transform: `scaleX(${scrollProgress})`,
            opacity: scrollProgress > 0.01 ? 0.9 : 0,
            boxShadow: `0 0 10px ${theme.accentBg}`,
          }}
        />
      )}

      <BioLiveBackground
        effect={profile.backgroundEffect}
        theme={theme}
        compact={compactPreview}
        ambientFallback
      />

      <div
        className={
          compactPreview
            ? 'relative z-10 w-full max-w-[480px] mx-auto'
            : 'relative z-10 w-full max-w-[496px] mx-auto sm:rounded-[32px] sm:border sm:backdrop-blur-xl sm:px-7 sm:py-10 sm:shadow-2xl'
        }
        style={
          compactPreview
            ? undefined
            : {
                backgroundColor: stageBg,
                borderColor: stageBorder,
                boxShadow: theme.isDark
                  ? `0 28px 80px -24px rgba(0,0,0,0.72), ${innerHighlight}`
                  : `0 28px 70px -28px rgba(15,23,42,0.18), ${innerHighlight}`,
              }
        }
      >
        {/* Executive Profile Identity Header */}
        <header className="text-center mb-8">
          <div className={`bio-avatar-pop ${isBannerAvatar ? 'w-full relative' : 'relative inline-block'}`}>
            {/* Ambient breathing accent halo behind avatar */}
            {!isBannerAvatar && (
              <div
                aria-hidden="true"
                className="bio-avatar-halo pointer-events-none absolute -inset-4 rounded-full blur-2xl"
                style={{ backgroundColor: theme.accentBg }}
              />
            )}
            {/* Luminous slow-rotating ring bezel around non-banner avatar */}
            <div
              className={
                isBannerAvatar
                  ? 'relative w-full'
                  : `relative p-[2.5px] ${avatarRadiusClass} overflow-hidden`
              }
              style={
                isBannerAvatar
                  ? undefined
                  : {
                      boxShadow: theme.isDark
                        ? '0 20px 44px -14px rgba(0,0,0,0.75)'
                        : '0 18px 38px -14px rgba(15,23,42,0.2)',
                    }
              }
            >
              {!isBannerAvatar && (
                <div
                  aria-hidden="true"
                  className="bio-avatar-ring pointer-events-none absolute -inset-[40%]"
                  style={{
                    background: `conic-gradient(from 0deg, ${theme.accentBg} 0deg, transparent 110deg, ${
                      theme.isDark ? 'rgba(255,255,255,0.45)' : 'rgba(15,23,42,0.2)'
                    } 195deg, transparent 280deg, ${theme.accentBg} 360deg)`,
                  }}
                />
              )}
              {profile.avatarUrl && !avatarFailed && isSafeDisplayUrl(profile.avatarUrl) ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName || profile.handle}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className={`relative ${isBannerAvatar ? 'w-full border' : 'block mx-auto border-[2px]'} ${avatarRadiusClass} object-cover transition-transform duration-500 hover:scale-[1.02]`}
                  style={{
                    ...avatarBoxStyle,
                    borderColor: theme.pageBg,
                  }}
                />
              ) : (
                <div
                  className={`relative ${isBannerAvatar ? 'w-full border' : 'mx-auto border-[2px]'} ${avatarRadiusClass} flex items-center justify-center font-extrabold tracking-tight ${
                    effectiveAvatarSize >= 128 || isBannerAvatar ? 'text-3xl' : 'text-2xl'
                  }`}
                  style={{
                    ...avatarBoxStyle,
                    backgroundColor: theme.accentBg,
                    color: theme.accentText,
                    borderColor: theme.pageBg,
                  }}
                >
                  {initials}
                </div>
              )}
            </div>
          </div>

          {/* Primary Name First, Clean Unboxed Metadata Below */}
          <h1
            className="bio-reveal mt-5 text-[26px] sm:text-[29px] font-extrabold tracking-[-0.02em] leading-[1.15]"
            style={{ color: theme.textPrimary, textWrap: 'balance', animationDelay: '70ms' }}
          >
            {profile.displayName || `@${profile.handle}`}
          </h1>

          <div
            className="bio-reveal mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-[12px] font-medium"
            style={{ color: theme.textSecondary, animationDelay: '120ms' }}
          >
            <span className="font-mono font-semibold tracking-tight opacity-90" dir="ltr">
              @{profile.handle}
            </span>
            {profile.vcardSummary?.company && (
              <>
                <span aria-hidden="true" className="opacity-40">·</span>
                <span className="opacity-90">{profile.vcardSummary.company}</span>
              </>
            )}
            {profile.vcardSummary?.location && (
              <>
                <span aria-hidden="true" className="opacity-40">·</span>
                <span className="inline-flex items-center gap-1 opacity-90">
                  <MapPin className="w-3 h-3 opacity-80" />
                  <span>{profile.vcardSummary.location}</span>
                </span>
              </>
            )}
          </div>

          {profile.headline && (
            <p
              className="bio-reveal mt-2.5 text-[14.5px] font-semibold tracking-[-0.01em]"
              style={{ color: theme.textPrimary, opacity: 0.92, animationDelay: '160ms' }}
            >
              {profile.headline}
            </p>
          )}

          {profile.bioText && (
            <p
              className="bio-reveal mt-3 text-[13.5px] leading-[1.68] max-w-[390px] mx-auto whitespace-pre-line"
              style={{ color: theme.textSecondary, animationDelay: '200ms' }}
            >
              {profile.bioText}
            </p>
          )}

          {/* Crisp High-DPI Social Icon Strip */}
          {Array.isArray(profile.socialLinks) && profile.socialLinks.length > 0 && (
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
              {profile.socialLinks.map((social, idx) =>
                isSafeDisplayUrl(social.url) ? (
                  <a
                    key={`${social.platform}-${idx}`}
                    href={social.url}
                    target={social.url.startsWith('mailto:') ? undefined : '_blank'}
                    rel="noopener noreferrer"
                    title={social.label || social.platform}
                    aria-label={social.label || social.platform}
                    className="bio-reveal w-11 h-11 rounded-full border backdrop-blur-md flex items-center justify-center transition-all duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1 hover:scale-110 active:scale-95"
                    style={{
                      backgroundColor: glassSurface,
                      color: theme.socialText,
                      borderColor: glassBorder,
                      boxShadow: `${cardShadowCss}, ${innerHighlight}`,
                      animationDelay: `${220 + idx * 45}ms`,
                    }}
                  >
                    <BioSocialIcon platform={social.platform} className="w-[18px] h-[18px]" />
                  </a>
                ) : null
              )}
            </div>
          )}

          {/* Executive Primary Action Bar (Save Contact) */}
          {profile.vcardAvailable && (
            <div
              className="bio-reveal mt-6 flex items-center justify-center max-w-[300px] mx-auto"
              style={{ animationDelay: '280ms' }}
            >
              <a
                href={vcardDownloadHref}
                download={`${profile.handle}.vcf`}
                className={`bio-cta-shimmer w-full h-[52px] inline-flex items-center justify-center gap-2.5 px-7 text-[14px] font-semibold tracking-[0.01em] hover:-translate-y-0.5 active:scale-[0.985] ${radiusClass}`}
                style={{
                  backgroundColor: theme.accentBg,
                  color: theme.accentText,
                  boxShadow: theme.isDark
                    ? '0 16px 36px -10px rgba(0,0,0,0.82), 0 6px 14px -6px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.28), inset 0 -1px 0 rgba(0,0,0,0.18)'
                    : '0 16px 34px -10px rgba(15,23,42,0.34), 0 6px 14px -6px rgba(15,23,42,0.2), inset 0 1px 0 rgba(255,255,255,0.26), inset 0 -1px 0 rgba(0,0,0,0.12)',
                }}
              >
                <Download className="w-4 h-4 shrink-0" strokeWidth={2.2} />
                <span>
                  {locale === 'ar' ? 'حفظ جهة الاتصال' : 'Save Contact'}
                </span>
              </a>
            </div>
          )}
        </header>

        {/* Ordered Link & Video Stack */}
        {links.length > 0 && (
          <section className="space-y-3">
            {links.map((item, idx) => {
              const revealDelay = `${Math.min(idx, 12) * 55 + 300}ms`;
              if (item.blockType === 'header') {
                return (
                  <div
                    key={item.id}
                    className="bio-reveal pt-5 pb-1.5 px-2"
                    style={{ animationDelay: revealDelay }}
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className="h-px flex-1 opacity-40"
                        style={{ backgroundColor: glassBorder }}
                      />
                      <h2
                        className="text-[11px] font-bold uppercase tracking-[0.14em] shrink-0"
                        style={{ color: theme.textSecondary }}
                      >
                        {item.title}
                      </h2>
                      <span
                        className="h-px flex-1 opacity-40"
                        style={{ backgroundColor: glassBorder }}
                      />
                    </div>
                    {item.subtitle && (
                      <p
                        className="text-xs mt-1 text-center opacity-80"
                        style={{ color: theme.textSecondary }}
                      >
                        {item.subtitle}
                      </p>
                    )}
                  </div>
                );
              }

              // Inline Video or Audio Block (Supports Uploaded MP4/WebM/MOV + YouTube/Vimeo/Spotify)
              if (
                (item.blockType === 'video_embed' || item.blockType === 'audio_embed') &&
                (item.embedUrl || isDirectVideoPlaybackUrl(item.url, item.embedProvider))
              ) {
                const isDirectVideo =
                  item.blockType === 'video_embed' &&
                  isDirectVideoPlaybackUrl(item.url, item.embedProvider);
                const isSpotify = item.embedProvider === 'spotify';

                if (isDirectVideo && !isSafeDisplayUrl(item.url)) return null;

                return (
                  <div
                    key={item.id}
                    className={`bio-reveal bio-motion-card border overflow-hidden backdrop-blur-md ${radiusClass}`}
                    style={
                      {
                        backgroundColor: cardSurface,
                        borderColor: glassBorder,
                        boxShadow: `${cardShadowCss}, ${innerHighlight}`,
                        animationDelay: revealDelay,
                        '--card-glow': pointerGlow,
                      } as CSSProperties
                    }
                  >
                    <div
                      dir="ltr"
                      className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b"
                      style={{ borderColor: glassBorder }}
                    >
                      <BioLinkBadge
                        url={item.url}
                        blockType={item.blockType}
                        iconKey={item.iconKey}
                        sizeClass="w-10 h-10"
                        variant={badgeVariant}
                        isDark={theme.isDark}
                        accentText={theme.accentText}
                        radiusClass={medallionRadiusClass}
                      />

                      <div className="flex-1 min-w-0 text-center px-1" dir="auto">
                        <div
                          className="text-sm font-semibold truncate"
                          style={{ color: theme.textPrimary }}
                        >
                          {item.title}
                        </div>
                        {item.subtitle && (
                          <div
                            className="text-xs truncate opacity-75"
                            style={{ color: theme.textSecondary }}
                          >
                            {item.subtitle}
                          </div>
                        )}
                      </div>

                      <div className="w-10 h-10 flex items-center justify-center shrink-0">
                        {isDirectVideo ? (
                          <button
                            type="button"
                            onClick={(e) => handleCopyIndividualLink(e, item.id, item.url)}
                            aria-label={locale === 'ar' ? 'نسخ رابط الفيديو' : 'Copy video link'}
                            className="w-10 h-10 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer"
                            style={{ color: theme.textSecondary }}
                          >
                            {copiedLinkId === item.id ? (
                              <Check className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <MoreVertical className="w-4 h-4" />
                            )}
                          </button>
                        ) : isSafeDisplayUrl(item.url) ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={() => handleTrackClick(item.id)}
                            aria-label={locale === 'ar' ? 'فتح' : 'Open'}
                            className="w-10 h-10 rounded-full flex items-center justify-center opacity-70 hover:opacity-100"
                            style={{ color: theme.textSecondary }}
                          >
                            {item.blockType === 'video_embed' ? (
                              <LinkArrow className="w-4 h-4" />
                            ) : (
                              <Headphones className="w-4 h-4" />
                            )}
                          </a>
                        ) : (
                          <Play className="w-4 h-4 opacity-50" />
                        )}
                      </div>
                    </div>

                    {isDirectVideo ? (
                      <div className="bg-black">
                        <video
                          controls
                          playsInline
                          preload="metadata"
                          src={item.url}
                          onPlay={() => handleTrackClick(item.id)}
                          className="w-full max-h-[420px] block bg-black"
                        />
                      </div>
                    ) : (
                      <div className={isSpotify ? 'h-[152px]' : 'aspect-video bg-black'}>
                        <iframe
                          src={item.embedUrl || ''}
                          title={item.title}
                          className="w-full h-full border-0"
                          loading="lazy"
                          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
                          allowFullScreen={!isSpotify}
                        />
                      </div>
                    )}
                  </div>
                );
              }

              if (item.blockType === 'inquiry_form') {
                return (
                  <div
                    key={item.id}
                    className="bio-reveal"
                    style={{ animationDelay: revealDelay }}
                  >
                    <BioInquiryFormCard
                      handle={profile.handle}
                      linkId={item.id}
                      title={item.title}
                      subtitle={item.subtitle}
                      fallbackUrl={item.url}
                      locale={locale}
                      isPreview={Boolean(previewData)}
                      radiusClass={radiusClass}
                      cardShadowCss={cardShadowCss}
                      theme={theme}
                    />
                  </div>
                );
              }

              if (item.blockType === 'qr_code') {
                return (
                  <div
                    key={item.id}
                    className="bio-reveal"
                    style={{ animationDelay: revealDelay }}
                  >
                    <QrCodePayloadCard
                      title={item.title}
                      subtitle={item.subtitle}
                      payload={item.url}
                      locale={locale}
                      isHighlighted={item.isHighlighted}
                      buttonDesign={buttonDesign}
                      radiusClass={radiusClass}
                      cardShadowCss={cardShadowCss}
                      theme={theme}
                      onTrackClick={() => handleTrackClick(item.id)}
                    />
                  </div>
                );
              }

              if (!isSafeDisplayUrl(item.url)) return null;

              const isPdf = item.blockType === 'pdf_document';
              const customSubtitle = (item.subtitle || '').trim();
              const isOutlineBtn = buttonDesign === 'outline';
              const isSolidBtn = buttonDesign === 'solid';

              const cardBg = item.isHighlighted
                ? theme.accentBg
                : isOutlineBtn
                  ? 'transparent'
                  : isSolidBtn
                    ? theme.surfaceBg
                    : theme.isDark
                      ? 'rgba(255, 255, 255, 0.048)'
                      : 'rgba(255, 255, 255, 0.9)';
              const cardText = item.isHighlighted ? theme.accentText : theme.textPrimary;
              const subText = item.isHighlighted ? theme.accentText : theme.textSecondary;
              const borderCol = item.isHighlighted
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
              const cardGradient = item.isHighlighted
                ? 'linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(0,0,0,0.06) 100%)'
                : isOutlineBtn || isSolidBtn
                  ? 'none'
                  : theme.isDark
                    ? 'linear-gradient(180deg, rgba(255,255,255,0.06) 0%, rgba(255,255,255,0.01) 100%)'
                    : 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(248,250,252,0.75) 100%)';
              const cardShadowVal = item.isHighlighted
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
                <a
                  key={item.id}
                  href={item.url}
                  target={item.url.startsWith('tel:') || item.url.startsWith('mailto:') ? undefined : '_blank'}
                  rel="noopener noreferrer"
                  dir="ltr"
                  onClick={() => handleTrackClick(item.id)}
                  onPointerMove={handleCardPointerMove}
                  className={`bio-reveal bio-motion-card group min-h-[64px] flex items-center gap-3 px-3.5 py-3 border ${
                    isOutlineBtn || isSolidBtn ? '' : 'backdrop-blur-md'
                  } hover:-translate-y-[2px] active:scale-[0.985] ${radiusClass}`}
                  style={
                    {
                      backgroundColor: cardBg,
                      backgroundImage: cardGradient,
                      borderColor: borderCol,
                      color: cardText,
                      animationDelay: revealDelay,
                      '--card-glow': item.isHighlighted
                        ? 'rgba(255,255,255,0.2)'
                        : theme.isDark
                          ? 'rgba(255,255,255,0.09)'
                          : `${theme.accentBg}16`,
                      boxShadow: cardShadowVal,
                    } as CSSProperties
                  }
                >
                  <BioLinkBadge
                    url={item.url}
                    blockType={item.blockType}
                    iconKey={item.iconKey}
                    sizeClass="w-11 h-11"
                    variant={badgeVariant}
                    isDark={theme.isDark}
                    isHighlighted={item.isHighlighted}
                    accentText={theme.accentText}
                    radiusClass={medallionRadiusClass}
                  />

                  <div className="flex-1 min-w-0 text-center px-1" dir="auto">
                    <div
                      className="text-[15px] font-semibold tracking-[-0.01em] leading-snug truncate"
                      style={{
                        textShadow:
                          theme.isDark && !item.isHighlighted
                            ? '0 1px 4px rgba(0,0,0,0.45)'
                            : undefined,
                      }}
                    >
                      {item.title}
                    </div>
                    {(customSubtitle || isPdf) && (
                      <div
                        className="text-[12px] truncate mt-0.5 opacity-65 font-normal"
                        style={{ color: subText }}
                      >
                        {customSubtitle || (locale === 'ar' ? 'مستند PDF' : 'PDF Document')}
                      </div>
                    )}
                  </div>

                  {/* Symmetric w-11 trailing slot so button text sits mathematically dead-center */}
                  <div className="relative w-11 h-11 flex items-center justify-center shrink-0">
                    <span
                      aria-hidden="true"
                      className="w-8 h-8 rounded-full flex items-center justify-center transition-all duration-200 group-hover:opacity-0 group-hover:scale-90"
                      style={{
                        color: item.isHighlighted ? theme.accentText : theme.textSecondary,
                        backgroundColor: item.isHighlighted
                          ? 'rgba(0,0,0,0.12)'
                          : theme.isDark
                            ? 'rgba(255,255,255,0.06)'
                            : 'rgba(15,23,42,0.05)',
                      }}
                    >
                      <LinkChevron className="w-4 h-4 opacity-85" strokeWidth={2.2} />
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleCopyIndividualLink(e, item.id, item.url)}
                      aria-label={locale === 'ar' ? 'نسخ الرابط' : 'Copy link'}
                      title={locale === 'ar' ? 'نسخ الرابط' : 'Copy link'}
                      className="absolute inset-0 m-auto w-8 h-8 rounded-full flex items-center justify-center opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 focus:opacity-100 focus:scale-100 transition-all duration-200 cursor-pointer"
                      style={{
                        color: item.isHighlighted ? theme.accentText : theme.textPrimary,
                        backgroundColor: item.isHighlighted
                          ? 'rgba(0,0,0,0.16)'
                          : theme.isDark
                            ? 'rgba(255,255,255,0.12)'
                            : 'rgba(15,23,42,0.09)',
                      }}
                    >
                      {copiedLinkId === item.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" strokeWidth={2} />
                      )}
                    </button>
                  </div>
                </a>
              );
            })}
          </section>
        )}
      </div>

      {/* Subtle Unboxed Brand Attribution */}
      {!compactPreview && (
        <footer className="relative z-10 mt-10 text-center">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide opacity-60 hover:opacity-100 transition-opacity cursor-pointer"
            style={{ color: theme.textSecondary }}
          >
            <span>{locale === 'ar' ? 'مدعوم بواسطة' : 'Powered by'}</span>
            <span className="font-semibold tracking-wider" style={{ color: theme.textPrimary }}>
              MRF-QR
            </span>
          </button>
        </footer>
      )}
    </div>
  );
}

