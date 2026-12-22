import { useEffect, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Contact,
  FileText,
  Fingerprint,
  Globe,
  Info,
  Instagram,
  Link2,
  Mail,
  MapPin,
  MessageSquare,
  Package,
  Phone,
  Play,
  QrCode,
  RefreshCw,
  ShieldCheck,
  UtensilsCrossed,
} from 'lucide-react';
import type {
  CreditPackage,
  LandingTheme,
  LocaleCode,
  OtpPublicConfig,
  SubscriptionPlan,
  UserSummary,
} from '../types';
import { apiRequest } from '../lib/api';
import { formatPrice } from '../lib/currency';
import { normalizePhonePreview } from '../lib/otp';
import { formatPasskeyError, isPasskeySupported, loginWithPasskey } from '../lib/passkey';
import { formatOtpError, usePhoneOtpFlow } from '../hooks/usePhoneOtpFlow';
import { ClassicLandingView } from './ClassicLandingView';
import { LandingAmbientBackground } from './LandingAmbientBackground';

interface LandingAuthViewProps {
  locale: LocaleCode;
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  onAuthenticated: (token: string, summary: UserSummary) => void;
  onOpenDemo?: () => void;
  landingTheme?: LandingTheme;
  colorMode?: 'dark' | 'light';
  otpConfig?: OtpPublicConfig | null;
}

export function LandingAuthView(props: LandingAuthViewProps) {
  const effectiveMode = props.colorMode ?? (props.landingTheme === 'classic_light' ? 'light' : 'dark');
  if (props.landingTheme === 'classic_light' && !props.colorMode) {
    return (
      <ClassicLandingView
        locale={props.locale}
        plans={props.plans}
        packages={props.packages}
        otpConfig={props.otpConfig}
        onAuthenticated={props.onAuthenticated}
        onOpenDemo={props.onOpenDemo}
      />
    );
  }

  return (
    <ObsidianLandingView
      locale={props.locale}
      plans={props.plans}
      packages={props.packages}
      otpConfig={props.otpConfig}
      isLight={effectiveMode === 'light'}
      onAuthenticated={props.onAuthenticated}
      onOpenDemo={props.onOpenDemo}
    />
  );
}

function ObsidianLandingView({
  locale,
  plans = [],
  packages = [],
  otpConfig: initialOtpConfig,
  isLight = false,
  onAuthenticated,
  onOpenDemo,
}: Omit<LandingAuthViewProps, 'landingTheme' | 'colorMode'> & { isLight?: boolean }) {
  const safePlans = Array.isArray(plans) ? plans : [];
  const safePackages = Array.isArray(packages) ? packages : [];
  const isAr = locale === 'ar';
  const otp = usePhoneOtpFlow(locale, initialOtpConfig);
  const prefersReducedMotion = useReducedMotion();
  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  // Real scannable QR previews for the showcase gallery
  const [demoQrLight, setDemoQrLight] = useState<string>('');
  const [demoQrDark, setDemoQrDark] = useState<string>('');

  // Dynamic PDF swap preview toggle
  const [pdfVersion, setPdfVersion] = useState<'v1' | 'v2'>('v2');

  // FAQ Accordion state
  const [openFaq, setOpenFaq] = useState<number>(0);

  // Auth state
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const passkeySupported = isPasskeySupported();

  const handlePasskeyLogin = async () => {
    setError(null);
    setPasskeyLoading(true);
    try {
      const res = await loginWithPasskey(email);
      onAuthenticated(res.token, res);
    } catch (err) {
      setError(formatPasskeyError(err, locale));
    } finally {
      setPasskeyLoading(false);
    }
  };

  // Image fallback state
  const [badgeImgError, setBadgeImgError] = useState(false);
  const [phoneImgError, setPhoneImgError] = useState(false);

  // Generate real scannable QR codes for the interactive showcase
  useEffect(() => {
    let active = true;
    const url = 'https://mrf-qr.shop/@mrfcorb';
    Promise.all([
      QRCode.toDataURL(url, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#0B1221', light: '#FFFFFF' },
      }),
      QRCode.toDataURL(url, {
        width: 240,
        margin: 1,
        errorCorrectionLevel: 'M',
        color: { dark: '#F5E4B2', light: '#101A2B' },
      }),
    ])
      .then(([lightUrl, darkUrl]) => {
        if (!active) return;
        setDemoQrLight(lightUrl);
        setDemoQrDark(darkUrl);
      })
      .catch(() => {
        // Fallback icon rendered if canvas QR generation fails
      });
    return () => {
      active = false;
    };
  }, []);

  const scrollToAuth = (targetMode: 'register' | 'login') => {
    setMode(targetMode);
    setError(null);
    const el = document.getElementById('auth-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  useEffect(() => {
    const handleOpenAuthMode = (event: Event) => {
      const detail = (event as CustomEvent<'login' | 'register'>).detail;
      if (detail === 'login' || detail === 'register') {
        setMode(detail);
        setError(null);
      }
    };
    window.addEventListener('mrfqr:open-auth-mode', handleOpenAuthMode);
    return () => {
      window.removeEventListener('mrfqr:open-auth-mode', handleOpenAuthMode);
    };
  }, []);

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleOpenDemo = () => {
    if (onOpenDemo) {
      onOpenDemo();
    } else {
      window.location.href = '/@mrfcorb';
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (
      mode === 'register' &&
      otp.otpConfig.configured &&
      otp.otpConfig.requiredOnRegister &&
      !otp.verifiedPhoneToken
    ) {
      setError(
        isAr
          ? 'يرجى إرسال وتأكيد رمز التحقق على رقم هاتفك أولاً قبل إنشاء الحساب.'
          : 'Please send and verify your phone OTP code first before creating an account.'
      );
      return;
    }
    setLoading(true);
    try {
      if (mode === 'register') {
        const res = await apiRequest<{ token: string } & UserSummary>('/api/auth/register', {
          method: 'POST',
          body: {
            email,
            password,
            fullName,
            phoneNumber,
            phoneVerificationToken: otp.verifiedPhoneToken || undefined,
            companyName,
            preferredLocale: locale,
          },
        });
        onAuthenticated(res.token, res);
      } else {
        const res = await apiRequest<{ token: string } & UserSummary>('/api/auth/login', {
          method: 'POST',
          body: { email, password },
        });
        onAuthenticated(res.token, res);
      }
    } catch (err) {
      setError(formatOtpError(err, locale));
    } finally {
      setLoading(false);
    }
  };

  const revealProps = (delay = 0) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 18 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.05 },
          transition: { duration: 0.48, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  const faqItems = isAr
    ? [
        {
          q: 'هل يحتاج الزائر إلى تحميل تطبيق لمسح رمز QR؟',
          a: 'لا أبداً. تعمل جميع رموز QR مباشرة عبر كاميرا أي هاتف ذكي (iPhone أو Android) وتفتح صفحتك أو ملف PDF فوراً داخل المتصفح.',
        },
        {
          q: 'ماذا يحدث لرمز QR المطبوع عندما أستبدل ملف PDF؟',
          a: 'يبقى الرمز المطبوع كما هو تماماً. بمجرد رفع النسخة الجديدة في لوحة التحكم، سيفتح كل من يمسح الرمز السابق الملف المحدّث تلقائياً دون أي إعادة طباعة.',
        },
        {
          q: 'هل عمليات المسح والنقرات مجانية فعلاً؟',
          a: 'نعم. جميع عمليات مسح QR وزيارات صفحة الروابط والنقرات على روابطك مجانية دائماً وبلا حدود. تُستخدم الأرصدة فقط لرفع وتحديث ملفات PDF (1 رصيد = 1 ميجابايت).',
        },
        {
          q: 'كيف أقوم بتفعيل باقة أو شحن رصيد إضافي؟',
          a: 'بمجرد شراء رقم تسلسلي من الإدارة أو فريق المبيعات، أدخله في لوحة التحكم ليتم تفعيل الباقة أو إضافة الرصيد إلى محفظتك فوراً.',
        },
      ]
    : [
        {
          q: 'Do visitors need an app to scan my QR code?',
          a: 'No. Every MRF-QR code opens instantly in any smartphone camera (iPhone or Android) straight in the browser — no downloads required.',
        },
        {
          q: 'What happens to my printed QR when I replace a PDF?',
          a: 'Your printed code never changes. Upload a new PDF version inside your dashboard and every existing printed menu, card, or brochure automatically serves the new file.',
        },
        {
          q: 'Are scans and link clicks really free forever?',
          a: 'Yes. Bio page visits, QR scans, and link clicks are always free and unlimited. Credits are only used when uploading or replacing PDF files (1 credit = 1 MB).',
        },
        {
          q: 'How do plan upgrades and credit packs activate?',
          a: 'Enter your purchased serial number right inside your dashboard wallet to instantly activate a subscription plan or add credit packs to your balance.',
        },
      ];

  const renderQrThumb = (dark = false, sizeClass = 'w-16 h-16') => {
    const src = dark ? demoQrDark : demoQrLight;
    if (!src) {
      return (
        <div
          className={`${sizeClass} rounded-lg flex items-center justify-center ${
            dark ? 'bg-[#101A2B] text-[#F5E4B2]' : 'bg-white text-[#0B1221]'
          }`}
        >
          <QrCode className="w-8 h-8" />
        </div>
      );
    }
    return (
      <img
        src={src}
        alt="MRF-QR code preview"
        className={`${sizeClass} rounded-md object-contain block`}
      />
    );
  };

  return (
    <div className={`mrf-landing ${isLight ? 'mrf-landing-light' : ''} relative overflow-x-clip`}>
      {/* Animated Aurora Waves, Soft Silk Weave Texture & Floating Motes */}
      <LandingAmbientBackground isLight={isLight} />

      {/* ================================================================
          BAND 1: DENSE BALANCED HERO + INTERACTIVE LIVE SHOWCASE
      ================================================================ */}
      <section className="relative z-10 isolate max-w-7xl mx-auto px-4 sm:px-6 pt-7 sm:pt-9 pb-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* LEFT COLUMN: Crest Lockup + Headline + CTAs + Capability Trio */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              {/* Integrated Lamassu Crest + Eyebrow Lockup (eliminates dead top space) */}
              <div className="flex items-center gap-4">
                {!badgeImgError && (
                  <div className="relative isolate w-24 sm:w-28 shrink-0 select-none">
                    <img
                      src="/assets/aistudio/smart-badge-trim_e4aebe46.png"
                      alt="MRF digital emblem"
                      referrerPolicy="no-referrer"
                      onError={() => setBadgeImgError(true)}
                      className="relative z-10 w-full h-auto object-contain block"
                      style={{
                        filter: isLight
                          ? 'drop-shadow(0 8px 14px rgba(11,18,33,0.18))'
                          : 'drop-shadow(0 8px 16px rgba(0,0,0,0.42))',
                      }}
                    />
                    <img
                      src="/assets/aistudio/smart-badge-eyes_8d41c332.png"
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      className="mrf-lamassu-eyes pointer-events-none absolute inset-0 z-20 w-full h-full object-contain"
                    />
                    <div
                      aria-hidden="true"
                      className="mrf-lamassu-mrf-mask pointer-events-none absolute inset-0 z-30 overflow-hidden"
                    >
                      <span className="mrf-lamassu-mrf-beam" />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5 min-w-0">
                  <div
                    className={`text-xs font-bold tracking-wide ${
                      isLight ? 'text-[#8A5D12]' : 'text-[#F0DCA0]'
                    }`}
                  >
                    {isAr ? 'منصة الأعمال · MRF-QR' : 'A smarter digital identity · MRF-QR'}
                  </div>
                  <p
                    className={`text-xs sm:text-[13px] leading-relaxed ${
                      isLight ? 'text-slate-600' : 'text-[#9EB0CA]'
                    }`}
                  >
                    {isAr
                      ? 'صفحة روابط حيوية، بطاقة عمل vCard، ورموز QR ديناميكية لملفات PDF في منصة واحدة.'
                      : 'Link-in-bio hub, digital vCard, and dynamic PDF QR codes unified in one platform.'}
                  </p>
                </div>
              </div>

              <div className={isAr ? 'space-y-3 text-center lg:text-start' : ''}>
                <h1
                  className={`${
                    isLight ? 'text-[#0B1221]' : 'text-[#F5F7FB]'
                  } ${
                    isAr
                      ? 'text-[32px] sm:text-[46px] xl:text-[54px] font-extrabold leading-[1.1]'
                      : 'text-4xl sm:text-5xl xl:text-[56px] font-extrabold tracking-tight leading-[1.12] [text-wrap:balance]'
                  }`}
                >
                  {isAr ? (
                    <span dir="ltr" className="relative inline-block text-center lg:text-right">
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none select-none absolute inset-0 py-[0.08em] -my-[0.08em] translate-y-[2.5px] font-extrabold tracking-[-0.03em] leading-[1.08] ${
                          isLight ? 'text-[#0B1221]/18' : 'text-black/55'
                        }`}
                        style={{ fontFamily: "'Outfit', 'Plus Jakarta Sans', system-ui, sans-serif" }}
                      >
                        Smart Digital Identity
                      </span>
                      <span className="mrf-hero-headline-en relative z-10 inline-block">
                        Smart Digital Identity
                      </span>
                    </span>
                  ) : (
                    <>
                      One link. One QR.{' '}
                      <span className="mrf-gold-text">Always up to date.</span>
                    </>
                  )}
                </h1>

                {isAr && (
                  <div
                    aria-hidden="true"
                    className={`mrf-light-line h-[2.5px] w-32 sm:w-44 mx-auto lg:mx-0 rounded-full ${
                      isLight
                        ? 'bg-gradient-to-l from-[#966B1D]/70 via-[#C69749]/40 to-transparent'
                        : 'bg-gradient-to-l from-[#D7B46A]/80 via-[#78D5FF]/35 to-transparent'
                    }`}
                  />
                )}
              </div>

              <p
                className={`text-[15px] sm:text-base leading-[1.8] max-w-xl ${
                  isLight ? 'text-slate-600' : 'text-[#C5CFDE]'
                }`}
              >
                {isAr
                  ? 'اطبع رمز QR مرة واحدة لبطاقات العمل أو القوائم أو الكتالوجات — وحدّث محتواه وملفات PDF في أي وقت مع تحليلات مسح ونقرات حقيقية دون إعادة طباعة.'
                  : 'Print your QR once for business cards, menus, or brochures — and update links or PDF files anytime with real scan and click analytics and zero reprinting.'}
              </p>

              {/* Primary CTAs */}
              <div className="relative z-10 flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToAuth('register')}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white bg-[#3B6FF5] bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 shadow-[0_12px_28px_rgba(59,111,245,0.34)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{isAr ? 'أنشئ صفحتك — مجاناً' : "Create your page — it's free"}</span>
                  <DirArrow className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={handleOpenDemo}
                  className={`inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isLight
                      ? 'text-[#0B1221] bg-white border-[#D6D2C6] hover:border-[#966B1D] hover:bg-[#FAF6EC] shadow-xs'
                      : 'text-[#F5F7FB] border-white/20 hover:border-[#D7B46A]/50 hover:bg-white/[0.05]'
                  }`}
                >
                  <Play
                    className={`w-4 h-4 ${
                      isLight ? 'text-[#966B1D] fill-[#966B1D]' : 'text-[#D7B46A] fill-[#D7B46A]'
                    }`}
                  />
                  <span>{isAr ? 'شاهد عرضاً حياً' : 'View a live demo'}</span>
                </button>
              </div>
            </div>

            {/* Bottom-anchored Capability Bento Strip (fills left column symmetrically!) */}
            <div className="space-y-3.5 pt-2">
              <div className="grid grid-cols-3 gap-3">
                {[
                  {
                    mono: '/@handle',
                    title: isAr ? 'صفحة روابط' : 'Bio Hub',
                    sub: isAr ? 'تخصيص كامل' : 'Custom styled',
                    target: 'capabilities-section',
                  },
                  {
                    mono: '.vcf',
                    title: isAr ? 'بطاقة اتصال' : 'vCard Save',
                    sub: isAr ? 'بلمسة واحدة' : 'One-tap add',
                    target: 'capabilities-section',
                  },
                  {
                    mono: 'PDF→QR',
                    title: isAr ? 'تحديث فوري' : 'Instant Swap',
                    sub: isAr ? 'بلا إعادة طباعة' : 'No reprinting',
                    target: 'pdf-swap-section',
                  },
                ].map((item) => (
                  <button
                    key={item.mono}
                    type="button"
                    onClick={() => scrollToSection(item.target)}
                    className={`text-start rounded-xl p-3.5 border transition-colors cursor-pointer ${
                      isLight
                        ? 'border-[#E2DFD5] bg-white/95 hover:border-[#C69749] shadow-[0_6px_18px_-8px_rgba(11,18,33,0.08)]'
                        : 'border-white/[0.09] bg-[#121D33]/80 hover:border-[#D7B46A]/45'
                    }`}
                  >
                    <div
                      className={`text-xs font-mono font-semibold mb-1 truncate ${
                        isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                      }`}
                      dir="ltr"
                    >
                      {item.mono}
                    </div>
                    <div
                      className={`text-xs sm:text-[13px] font-bold truncate ${
                        isLight ? 'text-[#0B1221]' : 'text-white'
                      }`}
                    >
                      {item.title}
                    </div>
                    <div
                      className={`text-[11px] truncate mt-0.5 ${
                        isLight ? 'text-slate-500' : 'text-[#9EB0CA]'
                      }`}
                    >
                      {item.sub}
                    </div>
                  </button>
                ))}
              </div>

              <div
                className={`flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs font-medium ${
                  isLight ? 'text-slate-700' : 'text-[#B8C5D9]'
                }`}
              >
                {[
                  isAr ? 'لا يحتاج تطبيق للمسح' : 'No app needed to scan',
                  isAr ? 'المسح مجاني دائماً' : 'Free scanning, always',
                  isAr ? 'ملصقات QR جاهزة للطباعة' : 'Print-ready QR frames',
                ].map((benefit) => (
                  <span key={benefit} className="inline-flex items-center gap-1.5">
                    <Check
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isLight ? 'text-emerald-600' : 'text-[#6EE7A8]'
                      }`}
                      strokeWidth={2.5}
                    />
                    <span>{benefit}</span>
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* RIGHT COLUMN: Real iPhone @mrfcorb Preview */}
          <div className="lg:col-span-5 relative flex items-center justify-center">
            <div className="relative z-10 w-full flex items-center justify-center">
              <div
                className="relative w-full max-w-[300px] min-h-[500px] rounded-[42px] p-2.5 flex flex-col"
                style={{
                  background:
                    'linear-gradient(180deg, #6B7280 0%, #3A3F48 6%, #1B1F27 45%, #2A2F39 100%)',
                  boxShadow: isLight
                    ? '0 28px 60px -12px rgba(11,18,33,0.28), 0 0 0 1px rgba(11,18,33,0.12), inset 0 0 0 1px rgba(255,255,255,0.15)'
                    : '0 28px 70px rgba(0,0,0,0.52), 0 0 0 1px rgba(255,255,255,0.16), inset 0 0 0 1px rgba(255,255,255,0.1)',
                }}
              >
                <div
                  className="relative flex-1 rounded-[34px] overflow-hidden bg-[#0E1525]"
                  dir="ltr"
                >
                  <div
                    aria-hidden="true"
                    className="absolute top-2.5 left-1/2 -translate-x-1/2 w-[78px] h-[22px] rounded-full bg-[#050608] z-20"
                  />
                  <div
                    aria-hidden="true"
                    className="absolute top-3 left-5 right-5 flex items-center justify-between text-[10px] font-bold text-white/90 z-10 font-mono"
                  >
                    <span>9:41</span>
                    <span>5G</span>
                  </div>
                  {!phoneImgError ? (
                    <img
                      src="/assets/aistudio/mrfcorb-phone_b4a82227_f19d160d.png"
                      alt={
                        isAr
                          ? 'معاينة حية لصفحة mrf-qr.shop/@mrfcorb'
                          : 'Live preview of mrf-qr.shop/@mrfcorb bio page'
                      }
                      referrerPolicy="no-referrer"
                      onError={() => setPhoneImgError(true)}
                      className="absolute inset-0 w-full h-full object-cover object-top pt-7 bg-[#0E1525]"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[#CBD5E1] gap-2">
                      <Link2 className="w-8 h-8 text-[#D7B46A]" />
                      <span className="text-sm font-bold text-white">@mrfcorb</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 2: "ONE QR, EVERY SURFACE" CREATIVE SHOWCASE GALLERY
      ================================================================ */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div
          className={`rounded-2xl border p-5 sm:p-6 ${
            isLight
              ? 'border-[#E2DFD5] bg-white/95 shadow-[0_14px_38px_-18px_rgba(11,18,33,0.1)]'
              : 'border-white/[0.08] bg-[#0D1628]/80'
          }`}
        >
          <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
            <div>
              <div
                className={`text-xs font-bold ${isLight ? 'text-[#8A5D12]' : 'text-[#D7B46A]'}`}
              >
                {isAr ? 'رمز واحد، لكل الاستخدامات' : 'One QR, every surface'}
              </div>
              <h2
                className={`text-xl sm:text-2xl font-extrabold mt-0.5 ${
                  isLight ? 'text-[#0B1221]' : 'text-white'
                }`}
              >
                {isAr
                  ? 'مصمم للطباعة اليومية والمشاركة الرقمية.'
                  : 'Designed for real-world print and digital sharing.'}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => scrollToAuth('register')}
              className={`text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                isLight ? 'text-[#8A5D12] hover:text-[#0B1221]' : 'text-[#F0D58A] hover:text-white'
              }`}
            >
              <span>{isAr ? 'افتح استوديو الملصقات' : 'Open QR poster studio'}</span>
              <DirArrow className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Mockup 1: Restaurant Table Tent */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.015 }}
              transition={{ duration: 0.36, delay: 0, ease: [0.22, 1, 0.36, 1] }}
              className={`group rounded-xl p-4 text-[#0F172A] flex flex-col justify-between gap-3 border transition-[border-color,box-shadow] duration-300 ${
                isLight
                  ? 'bg-[#F7F4EC] border-[#DFDCD2] hover:border-[#966B1D]/70 hover:shadow-[0_14px_28px_-12px_rgba(11,18,33,0.14)]'
                  : 'bg-[#F8F7F4] border-[#DFDCD2]/40 hover:border-[#966B1D]/70 hover:shadow-[0_14px_30px_rgba(0,0,0,0.28)]'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-[#966B1D]">
                <span className="inline-flex items-center gap-1.5">
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  {isAr ? 'بطاقة طاولة' : 'Table Tent'}
                </span>
                <span className="font-mono">A5</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-1.5 rounded-lg border-2 border-[#966B1D] bg-white shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 group-hover:shadow-md">
                  {renderQrThumb(false, 'w-14 h-14')}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    {isAr ? 'قائمة الطعام' : 'Digital Menu'}
                  </div>
                  <div className="text-[11px] text-slate-600 leading-snug mt-0.5">
                    {isAr
                      ? 'بدّل الأسعار دون تغيير البطاقة'
                      : 'Update prices without reprinting'}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Mockup 2: Executive Business Card */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.015 }}
              transition={{ duration: 0.36, delay: 0.07, ease: [0.22, 1, 0.36, 1] }}
              className="group rounded-xl p-4 text-white flex flex-col justify-between gap-3 border border-[#D7B46A]/45 hover:border-[#F0D58A]/85 hover:shadow-[0_14px_30px_rgba(215,180,106,0.18)] transition-[border-color,box-shadow] duration-300"
              style={{
                background: 'linear-gradient(135deg, #0B1221 0%, #192642 100%)',
              }}
            >
              <div className="flex items-center justify-between text-[11px] font-bold text-[#F0D58A]">
                <span className="inline-flex items-center gap-1.5">
                  <Contact className="w-3.5 h-3.5" />
                  {isAr ? 'بطاقة أعمال' : 'Business Card'}
                </span>
                <span className="font-mono">vCard</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="p-1 rounded-lg border border-[#D7B46A]/50 bg-[#101A2B] shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 group-hover:shadow-md">
                  {renderQrThumb(true, 'w-14 h-14')}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold text-[#F5E4B2] truncate">
                    {isAr ? 'محمد رمزي' : 'MRF Studio'}
                  </div>
                  <div className="text-[11px] text-[#B8C5D9] font-mono truncate mt-0.5" dir="ltr">
                    /@mrfcorb
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Mockup 3: Email Signature */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.015 }}
              transition={{ duration: 0.36, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className={`group rounded-xl p-4 flex flex-col justify-between gap-3 border transition-[border-color,box-shadow] duration-300 ${
                isLight
                  ? 'bg-[#F0F4FF] text-[#0B1221] border-[#C9D8FF] hover:border-[#3B6FF5]/70 hover:shadow-[0_14px_28px_-12px_rgba(37,84,217,0.16)]'
                  : 'bg-[#142038] text-white border-white/[0.1] hover:border-[#93B4FF]/60 hover:shadow-[0_14px_30px_rgba(0,0,0,0.3)]'
              }`}
            >
              <div
                className={`flex items-center justify-between text-[11px] font-bold ${
                  isLight ? 'text-[#2554D9]' : 'text-[#93B4FF]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5" />
                  {isAr ? 'توقيع البريد' : 'Email Signature'}
                </span>
                <span className="font-mono">HTML</span>
              </div>
              <div className="flex items-center gap-3">
                <div
                  className={`p-1 rounded-lg bg-white shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 group-hover:shadow-md ${
                    isLight ? 'border border-[#C9D8FF]' : ''
                  }`}
                >
                  {renderQrThumb(false, 'w-14 h-14')}
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div
                    className={`text-xs font-bold truncate ${
                      isLight ? 'text-[#0B1221]' : 'text-white'
                    }`}
                  >
                    {isAr ? 'نسخ بضغطة واحدة' : 'Copy-ready block'}
                  </div>
                  <div
                    className={`text-[11px] leading-snug ${
                      isLight ? 'text-slate-600' : 'text-[#9EB0CA]'
                    }`}
                  >
                    {isAr
                      ? 'متوافق مع Gmail و Outlook'
                      : 'Works in Gmail & Outlook'}
                  </div>
                </div>
              </div>
            </motion.div>

            {/* Mockup 4: Packaging / Brochure */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18, scale: 0.97 }}
              whileInView={{ opacity: 1, y: 0, scale: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              whileHover={prefersReducedMotion ? undefined : { y: -4, scale: 1.015 }}
              transition={{ duration: 0.36, delay: 0.21, ease: [0.22, 1, 0.36, 1] }}
              className={`group rounded-xl p-4 flex flex-col justify-between gap-3 border transition-[border-color,box-shadow] duration-300 ${
                isLight
                  ? 'bg-[#EEFBF4] text-[#0B1221] border-[#B6EBD0] hover:border-emerald-500/70 hover:shadow-[0_14px_28px_-12px_rgba(5,150,105,0.16)]'
                  : 'bg-[#1A263D] text-white border-[#6EE7A8]/25 hover:border-[#6EE7A8]/70 hover:shadow-[0_14px_30px_rgba(0,0,0,0.3)]'
              }`}
            >
              <div
                className={`flex items-center justify-between text-[11px] font-bold ${
                  isLight ? 'text-emerald-700' : 'text-[#6EE7A8]'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5" />
                  {isAr ? 'تغليف وكتالوجات' : 'Packaging & PDF'}
                </span>
                <span className="font-mono">SVG</span>
              </div>
              <div className="flex items-center gap-3">
                <div
                  className={`p-1 rounded-lg border border-dashed bg-white shrink-0 transition-transform duration-300 ease-out group-hover:scale-105 group-hover:shadow-md ${
                    isLight ? 'border-emerald-400' : 'border-[#6EE7A8]/60'
                  }`}
                >
                  {renderQrThumb(false, 'w-14 h-14')}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-extrabold truncate">
                    {isAr ? 'دليل الاستخدام' : 'Product Guide'}
                  </div>
                  <div
                    className={`text-[11px] leading-snug mt-0.5 ${
                      isLight ? 'text-slate-600' : 'text-[#B8C5D9]'
                    }`}
                  >
                    {isAr
                      ? 'تصدير متجه بدقة طباعة'
                      : 'Crisp vector SVG export'}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ================================================================
          BAND 3: BENTO FEATURES + INTERACTIVE PDF-TO-QR SWAP DEMO
      ================================================================ */}
      <section
        id="capabilities-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-5"
      >
        {/* Row 1: Asymmetric Bento Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Wide Card: Link-in-Bio Hub with Mini Link Stack */}
          <motion.div
            {...revealProps(0)}
            className={`lg:col-span-7 rounded-2xl p-6 border grid grid-cols-1 sm:grid-cols-12 gap-6 items-center ${
              isLight
                ? 'bg-white border-[#E2DFD5] shadow-[0_14px_34px_-18px_rgba(11,18,33,0.1)]'
                : 'border-white/[0.08]'
            }`}
            style={
              isLight
                ? undefined
                : {
                    background: 'linear-gradient(180deg, rgba(24,36,59,0.9), rgba(16,25,42,0.94))',
                  }
            }
          >
            <div className="sm:col-span-7 space-y-3">
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center ${
                  isLight
                    ? 'bg-[#FBF6EB] border-[#E6D5A9] text-[#8A5D12]'
                    : 'bg-[#D7B46A]/[0.12] border-[#D7B46A]/25 text-[#F0D58A]'
                }`}
              >
                <Link2 className="w-5 h-5" />
              </div>
              <h3 className={`text-xl font-bold ${isLight ? 'text-[#0B1221]' : 'text-white'}`}>
                {isAr ? 'صفحة رابط حيوي متكاملة' : 'Link-in-Bio Hub'}
              </h3>
              <p
                className={`text-sm leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-[#B7C4D8]'
                }`}
              >
                {isAr
                  ? 'صفحة عامة أنيقة على /@yourname لكل روابطك وحساباتك، ملفات PDF، ونموذج تواصل مباشر مع جدولة وتخصيص كامل للألوان والخطوط.'
                  : 'A polished public hub at /@yourname for your social links, PDFs, media embeds, and inquiry inbox — with full theme control and link scheduling.'}
              </p>
              <button
                type="button"
                onClick={handleOpenDemo}
                className={`inline-flex items-center gap-1.5 text-xs font-bold transition-colors cursor-pointer ${
                  isLight ? 'text-[#8A5D12] hover:text-[#0B1221]' : 'text-[#F0D58A] hover:text-white'
                }`}
              >
                <span>{isAr ? 'استعرض صفحة حية (@mrfcorb)' : 'Inspect live page (@mrfcorb)'}</span>
                <DirArrow className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Realistic Mini Link Preview Stack */}
            <div className="sm:col-span-5 space-y-2">
              {[
                {
                  Icon: Instagram,
                  label: 'Instagram',
                  accent: isLight ? 'text-pink-600' : 'text-pink-400',
                },
                {
                  Icon: Phone,
                  label: isAr ? 'اتصال مباشر' : 'Call Now',
                  accent: isLight ? 'text-violet-600' : 'text-violet-400',
                },
                {
                  Icon: MapPin,
                  label: isAr ? 'موقعنا على الخريطة' : 'Google Maps',
                  accent: isLight ? 'text-sky-600' : 'text-sky-400',
                },
                {
                  Icon: FileText,
                  label: isAr ? 'كتالوج PDF التفاعلي' : 'Interactive PDF',
                  accent: isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]',
                },
              ].map((link) => {
                const Icon = link.Icon;
                return (
                  <div
                    key={link.label}
                    className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl border text-xs font-semibold ${
                      isLight
                        ? 'bg-[#F8F7F4] border-[#E5E2D9] text-[#0B1221]'
                        : 'bg-[#0D1628] border-white/[0.08] text-[#E8EDF5]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${link.accent}`} />
                    <span className="truncate">{link.label}</span>
                  </div>
                );
              })}
            </div>
          </motion.div>

          {/* Compact Card: Digital Business Card */}
          <motion.div
            {...revealProps(0.08)}
            className={`lg:col-span-5 rounded-2xl p-6 border flex flex-col justify-between gap-4 ${
              isLight
                ? 'bg-white border-[#E2DFD5] shadow-[0_14px_34px_-18px_rgba(11,18,33,0.1)]'
                : 'border-white/[0.08]'
            }`}
            style={
              isLight
                ? undefined
                : {
                    background: 'linear-gradient(180deg, rgba(24,36,59,0.9), rgba(16,25,42,0.94))',
                  }
            }
          >
            <div className="space-y-3">
              <div
                className={`w-11 h-11 rounded-xl border flex items-center justify-center ${
                  isLight
                    ? 'bg-[#EFF4FF] border-[#C7D7FE] text-[#2554D9]'
                    : 'bg-[#5B8CFF]/15 border-[#5B8CFF]/30 text-[#93B4FF]'
                }`}
              >
                <Contact className="w-5 h-5" />
              </div>
              <h3 className={`text-xl font-bold ${isLight ? 'text-[#0B1221]' : 'text-white'}`}>
                {isAr ? 'بطاقة عمل رقمية وتوقيع بريد' : 'Digital Business Card'}
              </h3>
              <p
                className={`text-sm leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-[#B7C4D8]'
                }`}
              >
                {isAr
                  ? 'يحفظ عملاؤك رقمك وبريدك وموقعك مباشرة في جهات الاتصال (vCard) بلمسة واحدة، مع توقيع HTML جاهز للنسخ في بريدك.'
                  : 'Visitors save your phone, email, and company straight to their contacts (.vcf) in one tap — plus a ready-to-paste HTML email signature.'}
              </p>
            </div>
            <div
              className={`rounded-xl p-3.5 border flex items-center justify-between gap-3 ${
                isLight
                  ? 'bg-[#F8F7F4] border-[#E5E2D9]'
                  : 'bg-[#0D1628] border-white/[0.08]'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Globe
                  className={`w-4 h-4 shrink-0 ${isLight ? 'text-[#8A5D12]' : 'text-[#D7B46A]'}`}
                />
                <div className="min-w-0">
                  <div
                    className={`text-xs font-bold truncate ${
                      isLight ? 'text-[#0B1221]' : 'text-white'
                    }`}
                  >
                    {isAr ? 'حفظ جهة الاتصال' : 'Save Contact Card'}
                  </div>
                  <div
                    className={`text-[11px] font-mono ${
                      isLight ? 'text-slate-500' : 'text-[#9EB0CA]'
                    }`}
                    dir="ltr"
                  >
                    contact.vcf · One Tap
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-[#D7B46A] text-[#09111D] text-[11px] font-bold whitespace-nowrap shrink-0">
                vCard
              </span>
            </div>
          </motion.div>
        </div>

        {/* Row 2: Interactive Dynamic PDF-to-QR Swap Visualizer */}
        <motion.div
          id="pdf-swap-section"
          {...revealProps(0.1)}
          className={`rounded-2xl p-6 border ${
            isLight
              ? 'border-[#DEC995] shadow-[0_14px_34px_-16px_rgba(150,107,29,0.14)]'
              : 'border-[#D7B46A]/30'
          }`}
          style={{
            background: isLight
              ? 'linear-gradient(120deg, #FFFDF7 0%, #F7F4EC 58%)'
              : 'linear-gradient(120deg, rgba(215, 180, 106, 0.08) 0%, rgba(16, 25, 42, 0.96) 55%)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
            <div>
              <div
                className={`text-xs font-bold ${isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'}`}
              >
                {isAr ? 'سحر رمز QR الديناميكي' : 'Dynamic PDF-to-QR routing'}
              </div>
              <h3
                className={`text-xl font-bold mt-0.5 ${isLight ? 'text-[#0B1221]' : 'text-white'}`}
              >
                {isAr
                  ? 'اطبع الرمز مرة واحدة — وبدّل ملف PDF في أي وقت.'
                  : 'Print once — swap the PDF behind it anytime.'}
              </h3>
            </div>

            {/* Interactive Version Toggle */}
            <div
              className={`inline-flex items-center gap-1 p-1 rounded-lg border ${
                isLight ? 'bg-[#EFECE3] border-[#DFDCD2]' : 'bg-black/30 border-white/[0.1]'
              }`}
            >
              <button
                type="button"
                onClick={() => setPdfVersion('v1')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  pdfVersion === 'v1'
                    ? 'bg-white text-[#09111D] shadow-xs'
                    : isLight
                      ? 'text-slate-600 hover:text-[#0B1221]'
                      : 'text-[#A8B3C7] hover:text-white'
                }`}
              >
                {isAr ? 'النسخة 1 (القديمة)' : 'Version 1 (Old)'}
              </button>
              <button
                type="button"
                onClick={() => setPdfVersion('v2')}
                className={`px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  pdfVersion === 'v2'
                    ? 'bg-[#D7B46A] text-[#09111D] shadow-xs'
                    : isLight
                      ? 'text-slate-600 hover:text-[#0B1221]'
                      : 'text-[#A8B3C7] hover:text-white'
                }`}
              >
                {isAr ? 'النسخة 2 (المحدّثة)' : 'Version 2 (Live)'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-11 gap-4 items-center">
            {/* Step A: Same Printed QR */}
            <div
              className={`md:col-span-4 rounded-xl p-4 border flex items-center gap-4 ${
                isLight ? 'bg-white border-[#E2DFD5]' : 'bg-[#0D1628] border-white/[0.1]'
              }`}
            >
              <div
                className={`p-1.5 rounded-lg bg-white shrink-0 ${
                  isLight ? 'border border-[#E5E2D9]' : ''
                }`}
              >
                {renderQrThumb(false, 'w-16 h-16')}
              </div>
              <div className="min-w-0">
                <div
                  className={`text-[11px] font-bold ${
                    isLight ? 'text-emerald-700' : 'text-[#6EE7A8]'
                  }`}
                >
                  {isAr ? 'لا يتغير أبداً' : 'NEVER CHANGES'}
                </div>
                <div
                  className={`text-sm font-bold mt-0.5 ${
                    isLight ? 'text-[#0B1221]' : 'text-white'
                  }`}
                >
                  {isAr ? 'رمز QR المطبوع' : 'Same Printed QR'}
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    isLight ? 'text-slate-600' : 'text-[#9EB0CA]'
                  }`}
                >
                  {isAr ? 'على الطاولات والبطاقات والبروشورات' : 'On tables, cards & packaging'}
                </div>
              </div>
            </div>

            {/* Connector */}
            <div
              className={`md:col-span-1 flex items-center justify-center ${
                isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
              }`}
            >
              <RefreshCw className="w-5 h-5" />
            </div>

            {/* Step B: Dynamically Served PDF File */}
            <div
              className={`md:col-span-6 rounded-xl p-4 border transition-all flex items-center justify-between gap-4 ${
                pdfVersion === 'v2'
                  ? isLight
                    ? 'bg-[#FFF9EB] border-[#D7B46A]'
                    : 'bg-[#13233D] border-[#D7B46A]/55'
                  : isLight
                    ? 'bg-white border-[#E2DFD5]'
                    : 'bg-[#0D1628] border-white/[0.1]'
              }`}
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div
                  className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                    pdfVersion === 'v2'
                      ? isLight
                        ? 'bg-[#D7B46A]/25 text-[#8A5D12]'
                        : 'bg-[#D7B46A]/20 text-[#F0D58A]'
                      : isLight
                        ? 'bg-[#F4F1EA] text-slate-600'
                        : 'bg-white/[0.06] text-[#9EB0CA]'
                  }`}
                >
                  <FileText className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <div
                    className={`text-sm font-bold truncate ${
                      isLight ? 'text-[#0B1221]' : 'text-white'
                    }`}
                    dir="ltr"
                  >
                    {pdfVersion === 'v2' ? 'menu-winter-2026.pdf' : 'menu-spring-2025.pdf'}
                  </div>
                  <div
                    className={`text-xs mt-0.5 ${isLight ? 'text-slate-600' : 'text-[#A8B3C7]'}`}
                  >
                    {pdfVersion === 'v2'
                      ? isAr
                        ? 'محدّث الآن · الأسعار الجديدة تظهر فوراً لكل من يمسح'
                        : 'Serving live · New prices appear instantly on every scan'
                      : isAr
                        ? 'الإصدار السابق · محفوظ في سجل الإصدارات'
                        : 'Previous edition · Kept safely in your version history'}
                  </div>
                </div>
              </div>
              <span
                className={`text-xs font-mono font-bold whitespace-nowrap shrink-0 ${
                  pdfVersion === 'v2'
                    ? isLight
                      ? 'text-emerald-700'
                      : 'text-[#6EE7A8]'
                    : isLight
                      ? 'text-slate-500'
                      : 'text-[#9EB0CA]'
                }`}
              >
                {pdfVersion === 'v2' ? (isAr ? 'مباشر' : 'LIVE') : isAr ? 'مؤرشف' : 'V1'}
              </span>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ================================================================
          BAND 4: COMPACT 4-STEP HOW IT WORKS STRIP
      ================================================================ */}
      <section
        id="how-it-works-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              num: '01',
              title: isAr ? 'أنشئ صفحتك' : 'Create your page',
              desc: isAr
                ? 'احجز اسمك /@handle خلال ثوانٍ مجاناً.'
                : 'Claim your personal /@handle in seconds.',
            },
            {
              num: '02',
              title: isAr ? 'أضف الروابط والملفات' : 'Add links & files',
              desc: isAr
                ? 'ارفع ملفات PDF وأضف حساباتك وبياناتك.'
                : 'Upload PDFs and add your links & contact info.',
            },
            {
              num: '03',
              title: isAr ? 'صمّم واطبع QR' : 'Style & print QR',
              desc: isAr
                ? 'اختر إطاراً ولافتة CTA وصدّر PNG أو SVG.'
                : 'Pick a frame & CTA label, export PNG or SVG.',
            },
            {
              num: '04',
              title: isAr ? 'تابع وحدّث دائماً' : 'Track & update',
              desc: isAr
                ? 'تحليلات مباشرة وتبديل فوري بلا إعادة طباعة.'
                : 'Live analytics and instant file swaps anytime.',
            },
          ].map((step) => (
            <div
              key={step.num}
              className={`rounded-xl p-5 border flex flex-col gap-2 ${
                isLight
                  ? 'border-[#E2DFD5] bg-white shadow-[0_8px_22px_-14px_rgba(11,18,33,0.08)]'
                  : 'border-white/[0.08] bg-[#101A2C]/85'
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`font-mono tabular-nums text-xs font-bold ${
                    isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                  }`}
                >
                  {step.num}
                </span>
                <span
                  className={`h-px flex-1 mx-3 ${
                    isLight ? 'bg-[#E5E2D9]' : 'bg-white/[0.08]'
                  }`}
                  aria-hidden="true"
                />
              </div>
              <h3 className={`text-base font-bold ${isLight ? 'text-[#0B1221]' : 'text-white'}`}>
                {step.title}
              </h3>
              <p
                className={`text-xs sm:text-[13px] leading-relaxed ${
                  isLight ? 'text-slate-600' : 'text-[#A8B3C7]'
                }`}
              >
                {step.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* ================================================================
          BAND 5: LIVE PRICING PLANS & CREDIT PACKS
      ================================================================ */}
      <section
        id="pricing-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-12"
      >
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
          <div>
            <div
              className={`text-xs font-bold mb-1 ${
                isLight ? 'text-[#8A5D12]' : 'text-[#D7B46A]'
              }`}
            >
              {isAr ? 'أسعار بسيطة' : 'Simple pricing'}
            </div>
            <h2
              className={`text-2xl sm:text-4xl font-extrabold tracking-tight ${
                isLight ? 'text-[#0B1221]' : 'text-white'
              }`}
            >
              {isAr ? 'خطط تنمو معك.' : 'Plans that grow with you.'}
            </h2>
          </div>
          <span className={`text-xs ${isLight ? 'text-slate-600' : 'text-[#A8B3C7]'}`}>
            {isAr
              ? '1 رصيد = 1 ميجابايت PDF · المسح مجاني دائماً'
              : '1 credit = 1 MB PDF · Scanning is free forever'}
          </span>
        </div>

        {safePlans.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {safePlans.map((plan, idx) => {
              const isFeatured = idx === 1;
              return (
                <div
                  key={plan.id}
                  className={`rounded-2xl p-6 flex flex-col justify-between border transition-transform duration-200 hover:-translate-y-1 ${
                    isFeatured
                      ? isLight
                        ? 'border-2 border-[#C69749] shadow-[0_20px_44px_-16px_rgba(150,107,29,0.22)]'
                        : 'border-[#D7B46A]/60 shadow-[0_18px_46px_rgba(215,180,106,0.12)]'
                      : isLight
                        ? 'border-[#E2DFD5] bg-white shadow-[0_10px_28px_-14px_rgba(11,18,33,0.08)]'
                        : 'border-white/[0.08]'
                  }`}
                  style={
                    isLight
                      ? isFeatured
                        ? { background: 'linear-gradient(180deg, #FFFDF7 0%, #FFFFFF 100%)' }
                        : undefined
                      : {
                          background: isFeatured
                            ? 'linear-gradient(180deg, rgba(42, 50, 58, 0.94), rgba(18, 27, 44, 0.98))'
                            : 'linear-gradient(180deg, rgba(22, 34, 56, 0.92), rgba(14, 22, 37, 0.96))',
                        }
                  }
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-sm font-bold ${
                          isLight ? 'text-[#0B1221]' : 'text-[#E2E8F0]'
                        }`}
                      >
                        {isAr ? plan.nameAr : plan.nameEn}
                      </span>
                      {isFeatured && (
                        <span
                          className={`text-[11px] font-bold ${
                            isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                          }`}
                        >
                          {isAr ? 'الأكثر شيوعاً' : 'Most popular'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5 tabular-nums mb-1.5">
                      <span
                        className={`font-extrabold ${
                          isLight ? 'text-[#0B1221]' : 'text-white'
                        } ${
                          String(plan.currency || 'USD').toUpperCase() === 'IQD'
                            ? 'text-2xl sm:text-3xl'
                            : 'text-4xl'
                        }`}
                      >
                        {formatPrice(plan.priceCents, plan.currency, isAr ? 'ar' : 'en', {
                          compact: true,
                        })}
                      </span>
                      <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-[#A8B3C7]'}`}>
                        {plan.billingInterval === 'annual'
                          ? isAr
                            ? '/ سنة'
                            : '/ year'
                          : plan.billingInterval === 'custom'
                            ? isAr
                              ? `/ ${plan.durationDays} يوم`
                              : `/ ${plan.durationDays}d`
                            : isAr
                              ? '/ شهر'
                              : '/ month'}
                      </span>
                    </div>

                    <p
                      className={`text-xs sm:text-[13px] leading-relaxed mb-5 min-h-[38px] ${
                        isLight ? 'text-slate-600' : 'text-[#A8B3C7]'
                      }`}
                    >
                      {isAr ? plan.descriptionAr : plan.descriptionEn}
                    </p>

                    <ul
                      className={`space-y-2.5 text-xs sm:text-[13px] mb-6 ${
                        isLight ? 'text-slate-700' : 'text-[#D7E0EE]'
                      }`}
                    >
                      <li className="flex items-start gap-2">
                        <Check
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isLight ? 'text-[#966B1D]' : 'text-[#F0D58A]'
                          }`}
                        />
                        <span className="tabular-nums">
                          {isAr
                            ? `${plan.creditsPerCycle} رصيد شهري`
                            : `${plan.creditsPerCycle} monthly credits`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isLight ? 'text-[#966B1D]' : 'text-[#F0D58A]'
                          }`}
                        />
                        <span>
                          {isAr
                            ? 'صفحة روابط حيوية + بطاقة vCard'
                            : 'Link-in-bio page + vCard'}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isLight ? 'text-[#966B1D]' : 'text-[#F0D58A]'
                          }`}
                        />
                        <span className="tabular-nums">
                          {isAr
                            ? `ملفات PDF ديناميكية (حتى ${plan.maxPdfSizeMb} MB)`
                            : `Dynamic PDF QR (up to ${plan.maxPdfSizeMb} MB)`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2">
                        <Check
                          className={`w-4 h-4 mt-0.5 shrink-0 ${
                            isLight ? 'text-[#966B1D]' : 'text-[#F0D58A]'
                          }`}
                        />
                        <span>{isAr ? 'تحليلات المسح والنقرات' : 'Scan & click analytics'}</span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToAuth('register')}
                    className={`w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                      isFeatured
                        ? 'text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 shadow-[0_10px_24px_rgba(59,111,245,0.3)]'
                        : isLight
                          ? 'text-[#0B1221] border border-[#D4D0C5] hover:border-[#0B1221] hover:bg-[#F8F7F4]'
                          : 'text-white border border-white/20 hover:border-white/40 hover:bg-white/[0.06]'
                    }`}
                  >
                    {isFeatured
                      ? isAr
                        ? 'اختر هذه الخطة'
                        : 'Choose Pro'
                      : isAr
                        ? 'ابدأ الآن'
                        : 'Get started'}
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Compact Add-on Credit Packs Strip */}
        {safePackages.length > 0 && (
          <div
            className={`mt-5 rounded-2xl p-4 sm:p-5 border flex flex-col lg:flex-row lg:items-center gap-4 ${
              isLight ? 'border-[#E2DFD5] bg-white' : 'border-white/[0.08] bg-white/[0.02]'
            }`}
          >
            <div className="lg:w-60 shrink-0">
              <div
                className={`text-sm font-bold flex items-center gap-2 ${
                  isLight ? 'text-[#0B1221]' : 'text-white'
                }`}
              >
                <Info
                  className={`w-4 h-4 shrink-0 ${isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'}`}
                />
                <span>{isAr ? 'شحن رصيد إضافي' : 'Add-on credit packs'}</span>
              </div>
              <p className={`text-[11px] mt-1 ${isLight ? 'text-slate-600' : 'text-[#9EB0CA]'}`}>
                {isAr
                  ? 'تُشحن فوراً عبر الرقم التسلسلي.'
                  : 'Top up instantly via serial number.'}
              </p>
            </div>
            <div className="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {safePackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className={`rounded-xl px-3.5 py-3 border flex items-baseline justify-between gap-2 font-mono tabular-nums ${
                    isLight
                      ? 'border-[#DFDCD2] bg-[#F8F7F4]'
                      : 'border-white/[0.08] bg-[#101A2B]/90'
                  }`}
                >
                  <span
                    className={`text-sm font-bold ${isLight ? 'text-[#0B1221]' : 'text-white'}`}
                  >
                    +{pkg.creditsAmount}
                  </span>
                  <span
                    className={`text-xs font-bold whitespace-nowrap ${
                      isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                    }`}
                  >
                    {formatPrice(pkg.priceCents, pkg.currency, isAr ? 'ar' : 'en', {
                      compact: true,
                    })}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ================================================================
          BAND 6: INTERACTIVE FAQ + AUTH CONVERSION CARD
      ================================================================ */}
      <section
        id="auth-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-6 pb-14"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* LEFT: Compact Interactive FAQ Accordion */}
          <div className="lg:col-span-6 space-y-4">
            <div>
              <div
                className={`text-xs font-bold mb-1 ${
                  isLight ? 'text-[#8A5D12]' : 'text-[#D7B46A]'
                }`}
              >
                {isAr ? 'الأسئلة الشائعة' : 'FAQ'}
              </div>
              <h2
                className={`text-2xl sm:text-3xl font-extrabold tracking-tight ${
                  isLight ? 'text-[#0B1221]' : 'text-white'
                }`}
              >
                {isAr ? 'كل ما تحتاج معرفته قبل البدء.' : 'Answers before you start.'}
              </h2>
            </div>

            <div className="space-y-2.5">
              {faqItems.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className={`rounded-xl border transition-colors ${
                      isOpen
                        ? isLight
                          ? 'bg-white border-[#C69749] shadow-sm'
                          : 'bg-[#131F36] border-[#D7B46A]/40'
                        : isLight
                          ? 'bg-white/85 border-[#E2DFD5] hover:border-[#C69749]/60'
                          : 'bg-[#0E1728]/85 border-white/[0.08] hover:border-white/20'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-start cursor-pointer"
                    >
                      <span
                        className={`text-sm font-bold ${
                          isLight ? 'text-[#0B1221]' : 'text-white'
                        }`}
                      >
                        {item.q}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 shrink-0 transition-transform ${
                          isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                        } ${isOpen ? 'rotate-180' : ''}`}
                      />
                    </button>
                    {isOpen && (
                      <div
                        className={`px-4 pb-4 text-xs sm:text-[13px] leading-relaxed ${
                          isLight ? 'text-slate-600' : 'text-[#B7C4D8]'
                        }`}
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* RIGHT: Sleek Auth Card */}
          <div className="lg:col-span-6">
            <div
              className={`rounded-2xl p-6 sm:p-7 border ${
                isLight
                  ? 'bg-white border-[#DFDCD2] shadow-[0_22px_50px_-18px_rgba(11,18,33,0.14)]'
                  : 'border-[#D7B46A]/35 shadow-[0_22px_54px_rgba(0,0,0,0.45)]'
              }`}
              style={
                isLight
                  ? undefined
                  : {
                      background:
                        'linear-gradient(160deg, rgba(24, 34, 54, 0.96) 0%, rgba(12, 20, 35, 0.98) 100%)',
                    }
              }
            >
              <div className="mb-5">
                <h3
                  className={`text-xl font-extrabold ${
                    isLight ? 'text-[#0B1221]' : 'text-white'
                  }`}
                >
                  {mode === 'register'
                    ? isAr
                      ? 'أنشئ صفحتك المجانية'
                      : 'Create your free page'
                    : isAr
                      ? 'تسجيل الدخول إلى حسابك'
                      : 'Sign in to your dashboard'}
                </h3>
                <p className={`text-xs mt-1 ${isLight ? 'text-slate-500' : 'text-[#9EB0CA]'}`}>
                  {isAr
                    ? 'لا يلزم بطاقة ائتمان · دعم كامل للعربية والإنجليزية'
                    : 'No credit card required · Full Arabic & English support'}
                </p>
              </div>

              {/* Segmented Tab Switch */}
              <div
                className={`grid grid-cols-2 gap-1 p-1 rounded-xl border mb-5 ${
                  isLight
                    ? 'bg-[#F4F1EA] border-[#E2DFD5]'
                    : 'bg-black/30 border-white/[0.08]'
                }`}
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'register'
                      ? isLight
                        ? 'bg-[#0B1221] text-[#D7B46A]'
                        : 'bg-[#D7B46A] text-[#09111D]'
                      : isLight
                        ? 'text-slate-600 hover:text-[#0B1221]'
                        : 'text-[#A8B3C7] hover:text-white'
                  }`}
                >
                  {isAr ? 'إنشاء حساب' : 'Create account'}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'login'
                      ? isLight
                        ? 'bg-[#0B1221] text-[#D7B46A]'
                        : 'bg-[#D7B46A] text-[#09111D]'
                      : isLight
                        ? 'text-slate-600 hover:text-[#0B1221]'
                        : 'text-[#A8B3C7] hover:text-white'
                  }`}
                >
                  {isAr ? 'تسجيل الدخول' : 'Sign in'}
                </button>
              </div>

              {mode === 'login' && otp.otpConfig.configured && (
                <div className="flex items-center justify-between gap-2 mb-3 text-xs">
                  <span className={isLight ? 'text-slate-500' : 'text-[#9EB0CA]'}>
                    {otp.loginMethod === 'otp'
                      ? isAr
                        ? 'دخول أو استعادة الحساب عبر واتساب / SMS'
                        : 'Sign in or reset password via WhatsApp / SMS'
                      : isAr
                        ? 'نسيت كلمة المرور أو تفضّل رمز التحقق؟'
                        : 'Prefer a WhatsApp / SMS code?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      otp.setLoginMethod(otp.loginMethod === 'otp' ? 'password' : 'otp');
                    }}
                    className={`font-bold hover:underline cursor-pointer whitespace-nowrap ${
                      isLight ? 'text-[#8A5D12]' : 'text-[#D7B46A]'
                    }`}
                  >
                    {otp.loginMethod === 'otp'
                      ? isAr
                        ? 'العودة لكلمة المرور'
                        : 'Use email & password'
                      : isAr
                        ? 'الدخول برمز واتساب / SMS'
                        : 'Use WhatsApp / SMS OTP'}
                  </button>
                </div>
              )}

              {mode === 'login' && otp.loginMethod === 'otp' && otp.otpConfig.configured ? (
                <div className="space-y-3.5">
                  <div
                    className={`grid grid-cols-2 gap-1 p-1 rounded-lg border ${
                      isLight
                        ? 'bg-[#F4F1EA] border-[#E2DFD5]'
                        : 'bg-black/25 border-white/[0.08]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        otp.setOtpLoginPurpose('login');
                        otp.setLoginChallengeId(null);
                      }}
                      className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        otp.otpLoginPurpose === 'login'
                          ? isLight
                            ? 'bg-white text-[#0B1221] shadow-xs'
                            : 'bg-white/[0.12] text-white'
                          : isLight
                            ? 'text-slate-600 hover:text-[#0B1221]'
                            : 'text-[#9EB0CA] hover:text-white'
                      }`}
                    >
                      {isAr ? 'دخول برمز التحقق' : 'Sign in with code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        otp.setOtpLoginPurpose('reset_password');
                        otp.setLoginChallengeId(null);
                      }}
                      className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        otp.otpLoginPurpose === 'reset_password'
                          ? isLight
                            ? 'bg-white text-[#0B1221] shadow-xs'
                            : 'bg-white/[0.12] text-white'
                          : isLight
                            ? 'text-slate-600 hover:text-[#0B1221]'
                            : 'text-[#9EB0CA] hover:text-white'
                      }`}
                    >
                      {isAr ? 'تعيين كلمة مرور جديدة' : 'Reset password'}
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="auth-otp-login-phone"
                      className={`block text-xs font-semibold mb-1 ${
                        isLight ? 'text-slate-700' : 'text-[#C5CFDE]'
                      }`}
                    >
                      {isAr ? 'رقم الهاتف الموثّق' : 'Verified phone number'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        id="auth-otp-login-phone"
                        type="tel"
                        dir="ltr"
                        value={otp.otpPhone}
                        onChange={(e) => otp.setOtpPhone(e.target.value)}
                        placeholder="07729298910 / 9647729298910"
                        className={`flex-1 min-w-0 px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none ${
                          isLight
                            ? 'bg-[#F8F7F4] border-[#D4D0C5] text-[#0B1221] placeholder:text-slate-400 focus:bg-white focus:border-[#0B1221]'
                            : 'bg-[#16223A] border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:border-[#D7B46A]'
                        }`}
                      />
                      <button
                        type="button"
                        disabled={
                          otp.loginSending ||
                          otp.loginCooldown > 0 ||
                          !normalizePhonePreview(otp.otpPhone)
                        }
                        onClick={() => otp.sendLoginOtp(setError)}
                        className="px-3.5 py-2.5 rounded-lg bg-[#D7B46A] hover:bg-[#E5C67E] text-[#09111D] text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        {otp.loginSending
                          ? '...'
                          : otp.loginCooldown > 0
                            ? `${otp.loginCooldown}s`
                            : otp.loginChallengeId
                              ? isAr
                                ? 'إعادة إرسال'
                                : 'Resend'
                              : isAr
                                ? 'إرسال الرمز'
                                : 'Send code'}
                      </button>
                    </div>
                  </div>

                  {otp.loginChallengeId && (
                    <div
                      className={`space-y-3 rounded-xl p-3.5 border ${
                        isLight
                          ? 'bg-[#FBF6EB] border-[#D9AE57]'
                          : 'bg-white/[0.04] border-[#D7B46A]/35'
                      }`}
                    >
                      <div
                        className={`text-[11px] font-medium ${
                          isLight ? 'text-[#7A5410]' : 'text-[#E5C67E]'
                        }`}
                      >
                        {isAr
                          ? `أدخل الرمز المرسل عبر واتساب/SMS إلى ${otp.loginMaskedPhone}`
                          : `Enter the WhatsApp/SMS code sent to ${otp.loginMaskedPhone}`}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={8}
                        value={otp.loginOtpCode}
                        onChange={(e) => otp.setLoginOtpCode(e.target.value)}
                        placeholder="6-digit code"
                        className={`w-full px-3.5 py-2.5 text-sm font-mono tracking-widest rounded-lg border focus:outline-none ${
                          isLight
                            ? 'bg-white border-[#D4D0C5] text-[#0B1221] focus:border-[#0B1221]'
                            : 'bg-[#0D1628] border-white/[0.15] text-white focus:border-[#D7B46A]'
                        }`}
                      />
                      {otp.otpLoginPurpose === 'reset_password' && (
                        <input
                          type="password"
                          dir="ltr"
                          minLength={8}
                          value={otp.resetNewPassword}
                          onChange={(e) => otp.setResetNewPassword(e.target.value)}
                          placeholder={
                            isAr ? 'كلمة المرور الجديدة (8+ أحرف)' : 'New password (8+ chars)'
                          }
                          className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none ${
                            isLight
                              ? 'bg-white border-[#D4D0C5] text-[#0B1221] focus:border-[#0B1221]'
                              : 'bg-[#0D1628] border-white/[0.15] text-white focus:border-[#D7B46A]'
                          }`}
                        />
                      )}
                      <button
                        type="button"
                        disabled={otp.loginVerifying || otp.loginOtpCode.trim().length < 4}
                        onClick={() => otp.verifyLoginOtp(onAuthenticated, setError)}
                        className="w-full py-2.5 px-4 rounded-xl text-sm font-bold text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 disabled:opacity-50 cursor-pointer transition-all"
                      >
                        {otp.loginVerifying
                          ? isAr
                            ? 'جارٍ التحقق...'
                            : 'Verifying...'
                          : otp.otpLoginPurpose === 'reset_password'
                            ? isAr
                              ? 'تحديث كلمة المرور والدخول'
                              : 'Update password & sign in'
                            : isAr
                              ? 'تأكيد الدخول'
                              : 'Verify & sign in'}
                      </button>
                    </div>
                  )}

                  {error && (
                    <div
                      role="alert"
                      className={`p-3 rounded-lg border text-xs font-medium ${
                        isLight
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-red-500/15 border-red-400/35 text-red-200'
                      }`}
                    >
                      {error}
                    </div>
                  )}
                </div>
              ) : (
              <form
                onSubmit={handleSubmit}
                className="space-y-3.5"
                {...({
                  toolname: 'mrfqr_account_auth',
                  tooldescription: 'Sign in or create a free MRF-QR account for link-in-bio pages and dynamic PDF QR codes.',
                } as Record<string, string>)}
              >
                {mode === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="auth-full-name"
                        className={`block text-xs font-semibold mb-1 ${
                          isLight ? 'text-slate-700' : 'text-[#C5CFDE]'
                        }`}
                      >
                        {isAr ? 'الاسم الكامل' : 'Full name'}
                      </label>
                      <input
                        id="auth-full-name"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={isAr ? 'محمد رمزي' : 'Alex Morgan'}
                        className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none ${
                          isLight
                            ? 'bg-[#F8F7F4] border-[#D4D0C5] text-[#0B1221] placeholder:text-slate-400 focus:bg-white focus:border-[#0B1221]'
                            : 'bg-[#16223A] border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:border-[#D7B46A]'
                        }`}
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-phone"
                        className={`block text-xs font-semibold mb-1 ${
                          isLight ? 'text-slate-700' : 'text-[#C5CFDE]'
                        }`}
                      >
                        {isAr ? 'رقم الهاتف' : 'Phone number'}
                        {otp.otpConfig.configured && otp.otpConfig.requiredOnRegister && (
                          <span className={`${isLight ? 'text-[#8A5D12]' : 'text-[#D7B46A]'} ms-1`}>*</span>
                        )}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          id="auth-phone"
                          type="tel"
                          dir="ltr"
                          required={otp.otpConfig.configured && otp.otpConfig.requiredOnRegister}
                          value={phoneNumber}
                          onChange={(e) => {
                            setPhoneNumber(e.target.value);
                            otp.syncPhoneDraft(e.target.value);
                          }}
                          placeholder="0772 929 8910"
                          className={`flex-1 min-w-0 px-3 py-2.5 text-sm rounded-lg border focus:outline-none ${
                            isLight
                              ? 'bg-[#F8F7F4] border-[#D4D0C5] text-[#0B1221] placeholder:text-slate-400 focus:bg-white focus:border-[#0B1221]'
                              : 'bg-[#16223A] border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:border-[#D7B46A]'
                          }`}
                        />
                        {otp.otpConfig.configured &&
                          (otp.verifiedPhoneToken ? (
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                isLight
                                  ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                              }`}
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>{isAr ? 'موثّق' : 'Verified'}</span>
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                otp.regSending ||
                                otp.regCooldown > 0 ||
                                !normalizePhonePreview(phoneNumber)
                              }
                              onClick={() => otp.sendRegisterOtp(phoneNumber)}
                              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#D7B46A] hover:bg-[#E5C67E] text-[#09111D] text-[11px] font-bold whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer transition-colors"
                            >
                              <MessageSquare className="w-3 h-3" />
                              <span>
                                {otp.regSending
                                  ? '...'
                                  : otp.regCooldown > 0
                                    ? `${otp.regCooldown}s`
                                    : otp.regChallengeId
                                      ? isAr
                                        ? 'إعادة'
                                        : 'Resend'
                                      : isAr
                                        ? 'تحقق'
                                        : 'Verify'}
                              </span>
                            </button>
                          ))}
                      </div>
                    </div>
                  </div>
                )}

                {mode === 'register' && otp.otpConfig.configured && otp.regChallengeId && !otp.verifiedPhoneToken && (
                  <div
                    className={`rounded-xl p-3 border space-y-2 ${
                      isLight
                        ? 'bg-[#FBF6EB] border-[#D9AE57]'
                        : 'bg-white/[0.04] border-[#D7B46A]/40'
                    }`}
                  >
                    <div
                      className={`flex items-center justify-between gap-2 text-[11px] font-medium ${
                        isLight ? 'text-[#7A5410]' : 'text-[#F0DCA0]'
                      }`}
                    >
                      <span>
                        {isAr
                          ? `أدخل رمز واتساب/SMS المرسل إلى ${otp.regMaskedPhone}`
                          : `Enter WhatsApp/SMS code sent to ${otp.regMaskedPhone}`}
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={8}
                        value={otp.regCode}
                        onChange={(e) => otp.setRegCode(e.target.value)}
                        placeholder={isAr ? 'رمز التحقق (6 أرقام)' : '6-digit code'}
                        className={`flex-1 min-w-0 px-3 py-2 text-sm font-mono tracking-widest rounded-lg border focus:outline-none ${
                          isLight
                            ? 'bg-white border-[#D4D0C5] text-[#0B1221] focus:border-[#0B1221]'
                            : 'bg-[#0D1628] border-white/[0.15] text-white focus:border-[#D7B46A]'
                        }`}
                      />
                      <button
                        type="button"
                        disabled={otp.regVerifying || otp.regCode.trim().length < 4}
                        onClick={otp.verifyRegisterOtp}
                        className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#09111D] text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        {otp.regVerifying
                          ? '...'
                          : isAr
                            ? 'تأكيد الرمز'
                            : 'Confirm'}
                      </button>
                    </div>
                  </div>
                )}

                {mode === 'register' && (otp.regOtpError || otp.regOtpNotice) && (
                  <div
                    className={`p-2.5 rounded-lg border text-[11px] font-medium ${
                      otp.regOtpError
                        ? isLight
                          ? 'bg-red-50 border-red-200 text-red-700'
                          : 'bg-red-500/15 border-red-400/35 text-red-200'
                        : isLight
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                          : 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    }`}
                  >
                    {otp.regOtpError || otp.regOtpNotice}
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-company"
                      className={`block text-xs font-semibold mb-1 ${
                        isLight ? 'text-slate-700' : 'text-[#C5CFDE]'
                      }`}
                    >
                      {isAr ? 'اسم الشركة أو النشاط (اختياري)' : 'Company / brand (optional)'}
                    </label>
                    <input
                      id="auth-company"
                      type="text"
                      value={companyName}
                      onChange={(e) => setCompanyName(e.target.value)}
                      placeholder={isAr ? 'مثال: شركة النور' : 'e.g. Horizon Studio'}
                      className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none ${
                        isLight
                          ? 'bg-[#F8F7F4] border-[#D4D0C5] text-[#0B1221] placeholder:text-slate-400 focus:bg-white focus:border-[#0B1221]'
                          : 'bg-[#16223A] border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:border-[#D7B46A]'
                      }`}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="auth-email"
                      className={`block text-xs font-semibold mb-1 ${
                        isLight ? 'text-slate-700' : 'text-[#C5CFDE]'
                      }`}
                    >
                      {isAr ? 'البريد الإلكتروني' : 'Email address'}
                    </label>
                    <input
                      id="auth-email"
                      type="email"
                      dir="ltr"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@domain.com"
                      className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none ${
                        isLight
                          ? 'bg-[#F8F7F4] border-[#D4D0C5] text-[#0B1221] placeholder:text-slate-400 focus:bg-white focus:border-[#0B1221]'
                          : 'bg-[#16223A] border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:border-[#D7B46A]'
                      }`}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="auth-password"
                      className={`block text-xs font-semibold mb-1 ${
                        isLight ? 'text-slate-700' : 'text-[#C5CFDE]'
                      }`}
                    >
                      {isAr ? 'كلمة المرور' : 'Password'}
                    </label>
                    <input
                      id="auth-password"
                      type="password"
                      dir="ltr"
                      required
                      minLength={mode === 'register' ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className={`w-full px-3.5 py-2.5 text-sm rounded-lg border focus:outline-none ${
                        isLight
                          ? 'bg-[#F8F7F4] border-[#D4D0C5] text-[#0B1221] placeholder:text-slate-400 focus:bg-white focus:border-[#0B1221]'
                          : 'bg-[#16223A] border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:border-[#D7B46A]'
                      }`}
                    />
                  </div>
                </div>

                {error && (
                  <div
                    role="alert"
                    className={`p-3 rounded-lg border text-xs font-medium ${
                      isLight
                        ? 'bg-red-50 border-red-200 text-red-700'
                        : 'bg-red-500/15 border-red-400/35 text-red-200'
                    }`}
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || passkeyLoading}
                  className="w-full py-3 px-5 rounded-xl text-sm font-bold text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 shadow-[0_10px_28px_rgba(59,111,245,0.34)] disabled:opacity-60 transition-all cursor-pointer"
                >
                  {loading
                    ? isAr
                      ? 'جارٍ التنفيذ...'
                      : 'Please wait...'
                    : mode === 'register'
                      ? isAr
                        ? 'إنشاء الحساب المجاني'
                        : 'Create free account'
                      : isAr
                        ? 'دخول إلى لوحة التحكم'
                        : 'Sign in to dashboard'}
                </button>

                {mode === 'login' && passkeySupported && (
                  <>
                    <div
                      className={`flex items-center gap-3 py-0.5 text-[11px] ${
                        isLight ? 'text-slate-500' : 'text-[#7D8BA1]'
                      }`}
                    >
                      <span
                        className={`h-px flex-1 ${isLight ? 'bg-[#E5E2D9]' : 'bg-white/[0.1]'}`}
                        aria-hidden="true"
                      />
                      <span>{isAr ? 'أو دخول سريع وآمن' : 'or quick biometric sign-in'}</span>
                      <span
                        className={`h-px flex-1 ${isLight ? 'bg-[#E5E2D9]' : 'bg-white/[0.1]'}`}
                        aria-hidden="true"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={loading || passkeyLoading}
                      onClick={handlePasskeyLogin}
                      className={`w-full py-3 px-5 rounded-xl text-sm font-bold border inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-all cursor-pointer ${
                        isLight
                          ? 'text-[#0B1221] bg-[#FBF6EB] border-[#D9AE57] hover:bg-[#F4E6C5]'
                          : 'text-[#F5E4B2] bg-white/[0.04] border-[#D7B46A]/45 hover:bg-[#D7B46A]/15 hover:border-[#D7B46A]'
                      }`}
                    >
                      <Fingerprint className="w-4 h-4 shrink-0" />
                      <span>
                        {passkeyLoading
                          ? isAr
                            ? 'انتظر التحقق بالبصمة...'
                            : 'Waiting for biometric prompt...'
                          : isAr
                            ? 'الدخول بالبصمة / مفتاح المرور'
                            : 'Sign in with Face ID / Passkey'}
                      </span>
                    </button>
                  </>
                )}
              </form>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
