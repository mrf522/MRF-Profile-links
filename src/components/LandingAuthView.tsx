import { useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Contact,
  FileText,
  Info,
  Link2,
  Lock,
  Play,
  ShieldCheck,
} from 'lucide-react';
import type { CreditPackage, LocaleCode, SubscriptionPlan, UserSummary } from '../types';
import { apiRequest, ApiError } from '../lib/api';

interface LandingAuthViewProps {
  locale: LocaleCode;
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  onAuthenticated: (token: string, summary: UserSummary) => void;
  onOpenDemo?: () => void;
}

export function LandingAuthView({
  locale,
  plans = [],
  packages = [],
  onAuthenticated,
  onOpenDemo,
}: LandingAuthViewProps) {
  const safePlans = Array.isArray(plans) ? plans : [];
  const safePackages = Array.isArray(packages) ? packages : [];
  const isAr = locale === 'ar';
  const prefersReducedMotion = useReducedMotion();
  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  // Auth state
  const [mode, setMode] = useState<'register' | 'login'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Asset fallback flags (Zero-Broken-Image Policy)
  const [badgeImgError, setBadgeImgError] = useState(false);
  const [phoneImgError, setPhoneImgError] = useState(false);

  // Subtle desktop mouse parallax for hero preview frame
  const visualRef = useRef<HTMLDivElement | null>(null);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  const handleVisualMove = (e: MouseEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !visualRef.current) return;
    const rect = visualRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setParallax({ x, y });
  };

  const handleVisualLeave = () => {
    setParallax({ x: 0, y: 0 });
  };

  const scrollToAuth = (targetMode: 'register' | 'login') => {
    setMode(targetMode);
    setError(null);
    const el = document.getElementById('auth-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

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
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(isAr ? 'حدث خطأ غير متوقع، يرجى المحاولة مرة أخرى.' : 'Unexpected error occurred. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const revealProps = (delay = 0) =>
    prefersReducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 22 },
          whileInView: { opacity: 1, y: 0 },
          viewport: { once: true, amount: 0.18 },
          transition: { duration: 0.55, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <div className="mrf-landing relative overflow-x-clip">
      {/* Ambient background orbs & subtle geometric grid */}
      <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div
          className="mrf-orb-drift absolute -top-32 -end-20 w-[640px] h-[640px] rounded-full opacity-80"
          style={{
            background:
              'radial-gradient(circle at 30% 30%, rgba(215, 180, 106, 0.22), rgba(215, 180, 106, 0) 68%)',
          }}
        />
        <div
          className="mrf-orb-drift absolute top-[24%] -start-32 w-[540px] h-[540px] rounded-full opacity-75"
          style={{
            animationDelay: '-5s',
            background:
              'radial-gradient(circle at 40% 40%, rgba(80, 130, 255, 0.16), rgba(80, 130, 255, 0) 70%)',
          }}
        />
        <div className="mrf-grid-pattern absolute inset-0" />
      </div>

      {/* 1. HERO SECTION */}
      <section className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-12 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
          {/* Hero Copy */}
          <div className="lg:col-span-6 space-y-6">
            {/* Assyrian Lamassu Signature Badge with Animated Glowing Eyes */}
            {!badgeImgError && (
              <div className="relative w-36 sm:w-44 -mb-4 select-none">
                <img
                  src="/assets/aistudio/smart-badge-trim_e4aebe46.png"
                  alt="MRF digital emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setBadgeImgError(true)}
                  className="relative z-10 w-full h-auto object-contain block"
                  style={{
                    filter:
                      'drop-shadow(0 12px 24px rgba(0,0,0,0.45)) drop-shadow(0 0 18px rgba(0,210,255,0.28)) saturate(1.06)',
                  }}
                />
                <img
                  src="/assets/aistudio/smart-badge-eyes_8d41c332.png"
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="mrf-lamassu-eyes pointer-events-none absolute inset-0 z-20 w-full h-full object-contain"
                />
              </div>
            )}

            <div className="text-xs font-bold tracking-wide text-[#F0DCA0]">
              {isAr ? 'هوية رقمية أذكى' : 'A smarter digital identity'}
            </div>

            <h1 className="text-4xl sm:text-5xl xl:text-[58px] font-extrabold leading-[1.12] tracking-tight text-[#F5F7FB] max-w-xl [text-wrap:balance]">
              {isAr ? (
                <>
                  رابط واحد. رمز QR واحد.
                  <br />
                  <span className="mrf-gold-text">محدّث دائماً.</span>
                </>
              ) : (
                <>
                  One link. One QR.
                  <br />
                  <span className="mrf-gold-text">Always up to date.</span>
                </>
              )}
            </h1>

            <p className="text-base sm:text-[17px] text-[#C5CFDE] leading-[1.85] max-w-lg">
              {isAr
                ? 'اجمع روابطك، بطاقة عملك الرقمية، وملفات PDF في صفحة احترافية واحدة. اطبع رمز QR مرة واحدة — وحدّث محتواه في أي وقت مع تحليلات مسح ونقرات حقيقية.'
                : 'Unify your links, digital business card, and PDF documents in one professional page. Print your QR once — update what it opens anytime, with real scan and click analytics.'}
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-wrap items-center gap-3.5 pt-1">
              <button
                type="button"
                onClick={() => scrollToAuth('register')}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl text-sm font-bold text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 shadow-[0_12px_30px_rgba(59,111,245,0.34)] transition-all whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isAr ? 'أنشئ صفحتك — مجاناً' : "Create your page — it's free"}</span>
                <DirArrow className="w-4 h-4 shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleOpenDemo}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl text-sm font-semibold text-[#F5F7FB] border border-white/20 hover:border-white/40 hover:bg-white/[0.05] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 text-[#D7B46A] fill-[#D7B46A]" />
                <span>{isAr ? 'شاهد عرضاً حياً' : 'View a live demo'}</span>
              </button>
            </div>

            {/* Quiet Unboxed Benefit Row */}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-[13px] font-medium text-[#B8C5D9]">
              {[
                isAr ? 'لا يحتاج تطبيق للمسح' : 'No app needed to scan',
                isAr ? 'المسح مجاني دائماً' : 'Free scanning, always',
                isAr ? 'تحديث دون إعادة الطباعة' : 'Update without reprinting',
              ].map((benefit) => (
                <span key={benefit} className="inline-flex items-center gap-2">
                  <Check className="w-4 h-4 text-[#6EE7A8] shrink-0" strokeWidth={2.5} />
                  <span>{benefit}</span>
                </span>
              ))}
            </div>
          </div>

          {/* Hero Visual Composition (Browser Preview + iPhone @mrfcorb Preview) */}
          <div
            ref={visualRef}
            onMouseMove={handleVisualMove}
            onMouseLeave={handleVisualLeave}
            className="lg:col-span-6 relative min-h-[460px] sm:min-h-[520px] flex items-center justify-center"
            dir="ltr"
          >
            {/* Ambient radial glow */}
            <div
              aria-hidden="true"
              className="mrf-glow-pulse pointer-events-none absolute inset-6 rounded-full"
              style={{
                background:
                  'radial-gradient(closest-side, rgba(215, 180, 106, 0.24), transparent 72%)',
                filter: 'blur(12px)',
              }}
            />

            {/* Tilted Browser Preview Card */}
            <div
              className="hidden sm:block mrf-float-card relative sm:absolute sm:left-0 sm:top-10 w-[340px] lg:w-[360px] xl:w-[400px] rounded-2xl overflow-hidden border border-white/10 shadow-[0_24px_60px_rgba(0,0,0,0.45)] z-10"
              style={{
                background: 'linear-gradient(180deg, #1A2740 0%, #121C30 100%)',
                transform:
                  parallax.x !== 0 || parallax.y !== 0
                    ? `perspective(1200px) rotateY(${-6 + parallax.x * 5}deg) rotateX(${2 - parallax.y * 4}deg) translateY(${parallax.y * -8}px)`
                    : undefined,
                transition: parallax.x === 0 && parallax.y === 0 ? 'transform 0.35s ease' : undefined,
              }}
            >
              <div className="h-10 flex items-center gap-1.5 px-3.5 bg-white/[0.04] border-b border-white/[0.08]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#F87171]/90" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FBBF24]/90" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#4ADE80]/90" />
                <div className="ms-2 flex-1 h-6 rounded-md bg-black/30 border border-white/[0.06] px-2.5 flex items-center gap-1.5 text-[10px] font-mono text-[#9FB0CA] truncate">
                  <Lock className="w-2.5 h-2.5 text-[#86EFAC] shrink-0" />
                  <span className="truncate">mrf-qr.shop/@yourname</span>
                </div>
              </div>
              <div className="p-6" dir={isAr ? 'rtl' : 'ltr'}>
                <div className="text-[11px] font-bold text-[#D7B46A] mb-2">
                  {isAr ? 'صفحتك العامة' : 'Your public bio page'}
                </div>
                <div className="text-2xl font-extrabold leading-tight text-white mb-2.5">
                  {isAr ? (
                    <>
                      كل ما تشاركه،
                      <br />
                      <span className="text-[#F0D58A]">في مكان واحد.</span>
                    </>
                  ) : (
                    <>
                      Everything you share,
                      <br />
                      <span className="text-[#F0D58A]">in one place.</span>
                    </>
                  )}
                </div>
                <p className="text-xs text-[#AEBAD0] leading-relaxed mb-5 max-w-[260px]">
                  {isAr
                    ? 'صفحة أنيقة لروابطك، بطاقة الاتصال، والملفات — جاهزة للطباعة والجوال.'
                    : 'A clean, branded page for your links, contact card, and documents — ready for print and mobile.'}
                </p>
                <div className="flex items-center gap-2.5">
                  <span className="px-3.5 py-2 rounded-lg text-[11px] font-bold text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5]">
                    {isAr ? 'أنشئ صفحتك' : 'Create your page'}
                  </span>
                  <span className="px-3.5 py-2 rounded-lg text-[11px] font-semibold text-[#E6EBF3] border border-white/20">
                    {isAr ? 'اطّلع على الخطط' : 'See plans'}
                  </span>
                </div>
              </div>
            </div>

            {/* Realistic iPhone Mockup with Real @mrfcorb Screenshot */}
            <div
              className="mrf-float-phone relative sm:absolute sm:right-2 xl:right-0 sm:top-2 w-[268px] sm:w-[285px] xl:w-[304px] h-[510px] sm:h-[536px] rounded-[50px] p-2.5 z-20"
              style={{
                background:
                  'linear-gradient(180deg, #6B7280 0%, #3A3F48 6%, #1B1F27 45%, #2A2F39 100%)',
                boxShadow:
                  '0 34px 90px rgba(0,0,0,0.58), 0 0 0 1px rgba(255,255,255,0.16), inset 0 0 0 1px rgba(255,255,255,0.1)',
                transform:
                  parallax.x !== 0 || parallax.y !== 0
                    ? `rotate(${2 + parallax.x * 3}deg) translateY(${parallax.y * -10}px) translateX(${parallax.x * 8}px)`
                    : undefined,
                transition: parallax.x === 0 && parallax.y === 0 ? 'transform 0.35s ease' : undefined,
              }}
            >
              <div className="relative w-full h-full rounded-[41px] overflow-hidden bg-[#12192B]">
                {/* Dynamic Island */}
                <div
                  aria-hidden="true"
                  className="absolute top-2.5 left-1/2 -translate-x-1/2 w-[84px] h-[24px] rounded-full bg-[#050608] z-20"
                />
                {/* Status Bar */}
                <div
                  aria-hidden="true"
                  className="absolute top-3 left-6 right-6 flex items-center justify-between text-[10px] font-bold text-white/90 z-10 font-mono"
                >
                  <span>9:41</span>
                  <span>5G</span>
                </div>
                {!phoneImgError ? (
                  <img
                    src="/assets/aistudio/mrfcorb-phone_b4a82227.png"
                    alt={
                      isAr
                        ? 'معاينة حية لصفحة mrf-qr.shop/@mrfcorb'
                        : 'Live preview of mrf-qr.shop/@mrfcorb bio page'
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setPhoneImgError(true)}
                    className="w-full h-full object-cover object-top pt-8 bg-[#0E1525]"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-[#CBD5E1] gap-2">
                    <Link2 className="w-8 h-8 text-[#D7B46A]" />
                    <span className="text-sm font-bold text-white">@mrfcorb</span>
                    <span className="text-xs text-[#94A3B8]">mrf-qr.shop/@mrfcorb</span>
                  </div>
                )}
              </div>
            </div>

            {/* Subtle Floating Feature Callout (no fabricated stats) */}
            <div
              className="hidden xl:flex mrf-bob items-center gap-3 absolute left-4 bottom-8 z-30 px-4 py-3 rounded-xl border border-white/10 shadow-[0_14px_30px_rgba(0,0,0,0.38)] backdrop-blur-md"
              style={{ background: 'rgba(18, 28, 46, 0.9)' }}
              dir={isAr ? 'rtl' : 'ltr'}
            >
              <ShieldCheck className="w-5 h-5 text-[#D7B46A] shrink-0" />
              <div className="text-xs">
                <div className="font-bold text-white">
                  {isAr ? 'رمز QR دائم' : 'Permanent QR'}
                </div>
                <div className="text-[#A8B3C7]">
                  {isAr ? 'بدّل الملف دون إعادة طباعة' : 'Swap PDF without reprinting'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CAPABILITY PROOF STRIP */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pb-8">
        <div className="py-5 border-y border-white/[0.08] flex flex-wrap items-center justify-between gap-4 text-[13px] text-[#A8B3C7]">
          <div className="font-semibold text-[#E2E8F0]">
            {isAr ? 'مصمم للمشاركة في الواقع' : 'Built for real-world sharing'}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[#C5CFDE]">
            <span>{isAr ? 'بطاقات العمل' : 'Business cards'}</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>{isAr ? 'تواقيع البريد' : 'Email signatures'}</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>{isAr ? 'القوائم والكتالوجات' : 'Menus & catalogs'}</span>
            <span aria-hidden="true" className="text-white/25">·</span>
            <span>{isAr ? 'البروشورات' : 'Brochures'}</span>
          </div>
        </div>
      </div>

      {/* 3. FEATURES SECTION */}
      <section
        id="capabilities-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20"
      >
        <motion.div {...revealProps(0)} className="max-w-2xl mb-10">
          <div className="text-xs font-bold text-[#D7B46A] mb-2.5">
            {isAr ? 'ماذا ستحصل' : 'What you get'}
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance]">
            {isAr
              ? 'كل ما يحتاجه جمهورك، خلف مسحة واحدة.'
              : 'Everything your audience needs, behind one scan.'}
          </h2>
          <p className="mt-3 text-base text-[#A8B3C7] leading-relaxed">
            {isAr
              ? 'استبدل الروابط المتفرقة والمطبوعات القديمة بوجهة واحدة احترافية تتحكم بها بالكامل.'
              : 'Replace scattered links and outdated printouts with a single, professional destination you control.'}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              Icon: Link2,
              title: isAr ? 'صفحة رابط حيوي' : 'Link-in-Bio page',
              desc: isAr
                ? 'صفحة عامة أنيقة على /@yourname لكل روابطك وحساباتك ووسائطك — مع جدولة وتخصيص كامل.'
                : 'A beautiful public page at /@yourname for all your links, socials, and media — with scheduling and custom styling.',
              cta: isAr ? 'شاهد مثالاً' : 'See a demo',
              onClick: handleOpenDemo,
            },
            {
              Icon: Contact,
              title: isAr ? 'بطاقة عمل رقمية' : 'Digital business card',
              desc: isAr
                ? 'شارك جهة اتصال vCard بلمسة واحدة وتوقيع بريد جاهز للنسخ. مثالية لبطاقات العمل والفرق.'
                : 'Share a one-tap vCard contact and a ready-to-copy email signature. Perfect for business cards and teams.',
              cta: isAr ? 'كيف يعمل' : 'How it works',
              onClick: () => scrollToSection('how-it-works-section'),
            },
            {
              Icon: FileText,
              title: isAr ? 'رمز QR ديناميكي لملفات PDF' : 'Dynamic PDF QR',
              desc: isAr
                ? 'اربط القوائم أو الكتالوجات أو البروشورات برمز QR. استبدل الملف لاحقاً — ويبقى الرمز المطبوع كما هو.'
                : 'Link menus, catalogs, or brochures to a QR. Replace the file later — the printed code stays the same.',
              cta: isAr ? 'عرض الأسعار' : 'View pricing',
              onClick: () => scrollToSection('pricing-section'),
            },
          ].map((feat, idx) => {
            const Icon = feat.Icon;
            return (
              <motion.article
                key={feat.title}
                {...revealProps(idx * 0.08)}
                onClick={feat.onClick}
                className="group rounded-2xl p-7 border border-white/[0.08] hover:border-[#D7B46A]/40 transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between cursor-pointer"
                style={{
                  background: 'linear-gradient(180deg, rgba(24,36,59,0.88), rgba(18,28,46,0.92))',
                }}
              >
                <div>
                  <div className="w-12 h-12 rounded-xl bg-[#D7B46A]/[0.12] border border-[#D7B46A]/25 text-[#F0D58A] flex items-center justify-center mb-5">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h3 className="text-xl font-bold text-white mb-2.5">{feat.title}</h3>
                  <p className="text-sm text-[#B7C4D8] leading-relaxed">{feat.desc}</p>
                </div>
                <span className="mt-6 inline-flex items-center gap-1.5 text-xs font-bold text-[#F0D58A]">
                  <span>{feat.cta}</span>
                  <DirArrow className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5 rtl:group-hover:-translate-x-0.5" />
                </span>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* 4. HOW IT WORKS */}
      <section
        id="how-it-works-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16"
      >
        <motion.div {...revealProps(0)} className="max-w-2xl mb-10">
          <div className="text-xs font-bold text-[#D7B46A] mb-2.5">
            {isAr ? 'كيف يعمل' : 'How it works'}
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance]">
            {isAr ? 'جاهز خلال دقائق.' : 'Live in minutes.'}
          </h2>
          <p className="mt-3 text-base text-[#A8B3C7] leading-relaxed">
            {isAr
              ? 'خطوات بسيطة تنتهي برمز QR يمكنك طباعته في أي مكان.'
              : 'A simple flow that ends with a QR you can print anywhere.'}
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              num: '01',
              title: isAr ? 'أنشئ صفحتك' : 'Create your page',
              desc: isAr
                ? 'سجّل واحجز اسمك الشخصي /@handle خلال ثوانٍ.'
                : 'Sign up and claim your personal /@handle in seconds.',
            },
            {
              num: '02',
              title: isAr ? 'أضف الروابط والملفات' : 'Add links & files',
              desc: isAr
                ? 'أضف حساباتك وبيانات التواصل وارفع ملفات PDF التي تريد مشاركتها.'
                : 'Add your socials, contact details, and upload the PDFs you want to share.',
            },
            {
              num: '03',
              title: isAr ? 'اطبع رمز QR' : 'Print your QR',
              desc: isAr
                ? 'حمّل رمز QR عالي الجودة مع إطار مخصص للبطاقات أو القوائم أو التغليف.'
                : 'Download a high-resolution framed QR for cards, signatures, menus, or packaging.',
            },
            {
              num: '04',
              title: isAr ? 'تابع وحدّث' : 'Track & update',
              desc: isAr
                ? 'تابع عمليات المسح والنقرات، وبدّل الملفات في أي وقت — دون إعادة طباعة.'
                : 'See scans and clicks, and swap files anytime — no reprint needed.',
            },
          ].map((step, idx) => (
            <motion.div
              key={step.num}
              {...revealProps(idx * 0.06)}
              className="pt-5 border-t border-white/[0.1]"
            >
              <div className="w-9 h-9 rounded-lg bg-[#D7B46A]/[0.12] border border-[#D7B46A]/25 text-[#F0D58A] font-mono tabular-nums text-xs font-bold flex items-center justify-center mb-4">
                {step.num}
              </div>
              <h3 className="text-lg font-bold text-white mb-2">{step.title}</h3>
              <p className="text-sm text-[#A8B3C7] leading-relaxed">{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 5. PRICING PLANS (Live from /api/catalog) */}
      <section
        id="pricing-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-16 sm:py-20"
      >
        <motion.div {...revealProps(0)} className="max-w-2xl mb-10">
          <div className="text-xs font-bold text-[#D7B46A] mb-2.5">
            {isAr ? 'أسعار بسيطة' : 'Simple pricing'}
          </div>
          <h2 className="text-3xl sm:text-4xl font-extrabold leading-tight tracking-tight text-white [text-wrap:balance]">
            {isAr ? 'خطط تنمو معك.' : 'Plans that grow with you.'}
          </h2>
          <p className="mt-3 text-base text-[#A8B3C7] leading-relaxed">
            {isAr
              ? 'ابدأ بصفحة روابط مجانية. قم بالترقية عندما تحتاج استضافة PDF ديناميكية ورصيداً أكبر.'
              : 'Start with a bio page for free. Upgrade when you need dynamic PDF hosting and more credits.'}
          </p>
        </motion.div>

        {safePlans.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {safePlans.map((plan, idx) => {
              const isFeatured = idx === 1;
              return (
                <motion.div
                  key={plan.id}
                  {...revealProps(idx * 0.08)}
                  className={`rounded-2xl p-7 flex flex-col justify-between border transition-transform duration-200 hover:-translate-y-1 ${
                    isFeatured
                      ? 'border-[#D7B46A]/60 shadow-[0_18px_50px_rgba(215,180,106,0.12)]'
                      : 'border-white/[0.08]'
                  }`}
                  style={{
                    background: isFeatured
                      ? 'linear-gradient(180deg, rgba(42, 50, 58, 0.94), rgba(18, 27, 44, 0.98))'
                      : 'linear-gradient(180deg, rgba(22, 34, 56, 0.92), rgba(14, 22, 37, 0.96))',
                  }}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                      <span className="text-sm font-bold text-[#E2E8F0]">
                        {isAr ? plan.nameAr : plan.nameEn}
                      </span>
                      {isFeatured && (
                        <span className="text-[11px] font-bold text-[#F0D58A]">
                          {isAr ? 'الأكثر شيوعاً' : 'Most popular'}
                        </span>
                      )}
                    </div>

                    <div className="flex items-baseline gap-1.5 tabular-nums mb-2">
                      <span className="text-4xl font-extrabold text-white">
                        ${(plan.priceCents / 100).toFixed(plan.priceCents % 100 === 0 ? 0 : 2)}
                      </span>
                      <span className="text-sm text-[#A8B3C7]">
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

                    <p className="text-sm text-[#A8B3C7] leading-relaxed mb-6 min-h-[42px]">
                      {isAr ? plan.descriptionAr : plan.descriptionEn}
                    </p>

                    <ul className="space-y-3 text-sm text-[#D7E0EE] mb-7">
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#F0D58A] mt-0.5 shrink-0" />
                        <span className="tabular-nums">
                          {isAr
                            ? `${plan.creditsPerCycle} رصيد شهري`
                            : `${plan.creditsPerCycle} monthly credits`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#F0D58A] mt-0.5 shrink-0" />
                        <span>
                          {isAr
                            ? 'صفحة روابط حيوية + بطاقة vCard'
                            : 'Link-in-bio page + vCard'}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#F0D58A] mt-0.5 shrink-0" />
                        <span className="tabular-nums">
                          {isAr
                            ? `ملفات PDF ديناميكية (حتى ${plan.maxPdfSizeMb} MB)`
                            : `Dynamic PDF QR (up to ${plan.maxPdfSizeMb} MB)`}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="w-4 h-4 text-[#F0D58A] mt-0.5 shrink-0" />
                        <span>
                          {isAr ? 'تحليلات المسح والنقرات' : 'Scan & click analytics'}
                        </span>
                      </li>
                    </ul>
                  </div>

                  <button
                    type="button"
                    onClick={() => scrollToAuth('register')}
                    className={`w-full py-3 px-4 rounded-xl text-sm font-bold transition-all cursor-pointer ${
                      isFeatured
                        ? 'text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 shadow-[0_10px_24px_rgba(59,111,245,0.3)]'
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
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Credits Explanation Note */}
        <div className="mt-6 rounded-xl p-4 sm:p-5 bg-white/[0.03] border border-white/[0.08] flex items-start gap-3 text-sm text-[#C5CFDE]">
          <Info className="w-4 h-4 text-[#F0D58A] mt-1 shrink-0" />
          <p className="leading-relaxed">
            <strong className="text-white">
              {isAr ? 'ما هي الأرصدة؟ ' : 'What are credits? '}
            </strong>
            {isAr
              ? 'تُستخدم الأرصدة لرفع وتحديث ملفات PDF (1 رصيد = 1 ميجابايت). تبقى صفحة الروابط وعمليات مسح QR والنقرات مجانية دائماً.'
              : 'Credits are used for PDF uploads and updates (1 credit = 1 MB). Your bio page, QR scans, and link clicks stay free forever.'}
          </p>
        </div>

        {/* Add-on Credit Packages */}
        {safePackages.length > 0 && (
          <div className="mt-8 rounded-2xl p-6 border border-white/[0.08] bg-white/[0.02]">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-white/[0.08] mb-5">
              <h3 className="text-base font-bold text-white">
                {isAr ? 'باقات شحن رصيد إضافية' : 'Add-on credit packs'}
              </h3>
              <span className="text-xs text-[#9AA8BE]">
                {isAr ? 'تُشحن فوراً عبر الرقم التسلسلي' : 'Activated instantly via serial number'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {safePackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="rounded-xl p-4 border border-white/[0.08] bg-[#101A2B]/80 flex flex-col justify-between"
                >
                  <div className="text-xs font-semibold text-[#C5CFDE]">
                    {isAr ? pkg.nameAr : pkg.nameEn}
                  </div>
                  <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-xl font-bold text-white">+{pkg.creditsAmount}</span>
                    <span className="text-sm font-bold text-[#F0D58A]">
                      ${(pkg.priceCents / 100).toFixed(2)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 6. AUTHENTICATION SECTION (Working Login / Register Form) */}
      <section
        id="auth-section"
        className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-8 pb-20"
      >
        <div
          className="rounded-3xl p-6 sm:p-10 border border-[#D7B46A]/30 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
          style={{
            background:
              'linear-gradient(135deg, rgba(215, 180, 106, 0.12) 0%, rgba(18, 28, 46, 0.96) 55%)',
          }}
        >
          {/* Auth Intro */}
          <div className="lg:col-span-6 space-y-4">
            <div className="text-xs font-bold text-[#F0D58A]">
              {isAr ? 'ابدأ خلال ثوانٍ' : 'Get started in seconds'}
            </div>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white leading-tight [text-wrap:balance]">
              {isAr ? 'جاهز للمشاركة بذكاء؟' : 'Ready to share smarter?'}
            </h2>
            <p className="text-sm sm:text-base text-[#C5CFDE] leading-relaxed max-w-md">
              {isAr
                ? 'أنشئ صفحتك المجانية الآن، احجز اسمك الشخصي /@handle، واطبع رمز QR يبقى محدّثاً إلى الأبد.'
                : 'Create your free page now, claim your personal /@handle, and print a QR that stays current forever.'}
            </p>
            <div className="pt-2 space-y-2.5 text-sm text-[#D7E0EE]">
              {[
                isAr ? 'لا يلزم بطاقة ائتمان للبدء' : 'No credit card required to start',
                isAr ? 'دعم كامل للغة العربية (RTL) والإنجليزية' : 'Full Arabic (RTL) and English support',
                isAr ? 'استوديو ملصقات وإطارات QR جاهز للطباعة' : 'Print-ready framed QR poster studio included',
              ].map((line) => (
                <div key={line} className="flex items-center gap-2.5">
                  <Check className="w-4 h-4 text-[#6EE7A8] shrink-0" />
                  <span>{line}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Auth Card */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl p-6 sm:p-7 bg-[#0E1729]/95 border border-white/[0.1] shadow-[0_20px_50px_rgba(0,0,0,0.4)]">
              {/* Segmented Tab Switch */}
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08] mb-6"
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
                  className={`py-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'register'
                      ? 'bg-[#D7B46A] text-[#09111D]'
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
                  className={`py-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'login'
                      ? 'bg-[#D7B46A] text-[#09111D]'
                      : 'text-[#A8B3C7] hover:text-white'
                  }`}
                >
                  {isAr ? 'تسجيل الدخول' : 'Sign in'}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label
                          htmlFor="auth-full-name"
                          className="block text-xs font-semibold text-[#C5CFDE] mb-1.5"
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
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#16223A] border border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:outline-none focus:border-[#D7B46A]"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="auth-phone"
                          className="block text-xs font-semibold text-[#C5CFDE] mb-1.5"
                        >
                          {isAr ? 'رقم الهاتف' : 'Phone number'}
                        </label>
                        <input
                          id="auth-phone"
                          type="tel"
                          dir="ltr"
                          value={phoneNumber}
                          onChange={(e) => setPhoneNumber(e.target.value)}
                          placeholder="+964 770 000 0000"
                          className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#16223A] border border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:outline-none focus:border-[#D7B46A]"
                        />
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="auth-company"
                        className="block text-xs font-semibold text-[#C5CFDE] mb-1.5"
                      >
                        {isAr ? 'اسم الشركة أو النشاط (اختياري)' : 'Company / brand (optional)'}
                      </label>
                      <input
                        id="auth-company"
                        type="text"
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder={isAr ? 'مثال: شركة النور' : 'e.g. Horizon Studio'}
                        className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#16223A] border border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:outline-none focus:border-[#D7B46A]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-[#C5CFDE] mb-1.5"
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
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#16223A] border border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:outline-none focus:border-[#D7B46A]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-[#C5CFDE] mb-1.5"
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
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-[#16223A] border border-white/[0.12] text-white placeholder:text-[#6B7A94] focus:outline-none focus:border-[#D7B46A]"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-500/15 border border-red-400/35 text-xs font-medium text-red-200"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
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
              </form>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
