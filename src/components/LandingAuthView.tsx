import { useRef, useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, ShieldCheck, Volume2, VolumeX, Sparkles } from 'lucide-react';
import type { CreditPackage, LocaleCode, SubscriptionPlan, UserSummary } from '../types';
import { getCopy } from '../i18n/translations';
import heroSapphireImage from '../assets/images/hero_sapphire_qr_studio_1796687471754.jpg';
import { apiRequest, ApiError } from '../lib/api';
import {
  InstantSwapEmblem,
  MrfQrBrandLogo,
  PdfToQrEmblem,
  ScanAnalyticsEmblem,
  SerialLicenseEmblem,
} from './BrandEmblems';

interface LandingAuthViewProps {
  locale: LocaleCode;
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  onAuthenticated: (token: string, summary: UserSummary) => void;
}

export function LandingAuthView({
  locale,
  plans = [],
  packages = [],
  onAuthenticated,
}: LandingAuthViewProps) {
  const safePlans = Array.isArray(plans) ? plans : [];
  const safePackages = Array.isArray(packages) ? packages : [];
  const t = getCopy(locale);
  const isAr = locale === 'ar';
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<'register' | 'login'>('login');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Synthesized click feedback; created only after a user gesture.
  const playClickSound = () => {
    if (!soundEnabled) return;
    try {
      const AudioContextClass = window.AudioContext;
      if (!AudioContextClass) return;
      const context = audioContextRef.current ?? new AudioContextClass();
      audioContextRef.current = context;
      if (context.state === 'suspended') void context.resume();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const now = context.currentTime;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(620, now);
      oscillator.frequency.exponentialRampToValueAtTime(880, now + 0.055);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.055, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.095);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + 0.1);
    } catch {
      // Sound must never interrupt navigation or form submission.
    }
  };

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const [heroImgError, setHeroImgError] = useState(false);
  const [dossierImgError, setDossierImgError] = useState(false);
  const [keycardImgError, setKeycardImgError] = useState(false);

  const scrollToAuth = (targetMode: 'register' | 'login') => {
    setMode(targetMode);
    setError(null);
    const el = document.getElementById('auth-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };

  const scrollToPricing = () => {
    const el = document.getElementById('pricing-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
        setError(isAr ? 'حدث خطأ غير متوقع' : 'Unexpected error occurred');
      }
    } finally {
      setLoading(false);
    }
  };

  const guarantees = [
    {
      num: '01',
      titleAr: 'رابط موحد وصفحة بايو مخصصة',
      titleEn: 'Unified /@handle Bio Hub',
      detailAr: 'اجمع حساباتك وروابطك وملفاتك في صفحة واحدة جاهزة للمشاركة والمسح.',
      detailEn: 'Unify every social profile, media embed, and link behind one memorable URL.',
    },
    {
      num: '02',
      titleAr: 'بطاقات العمل، التواقيع، والملصقات',
      titleEn: 'Print, Signature & vCard Ready',
      detailAr: 'صدّر رموز SVG/PNG للمطبوعات وتوقيع البريد وبطاقات الاتصال الرقمية .vcf.',
      detailEn: 'Export vector QR codes for print collateral, HTML email signatures, and .vcf cards.',
    },
    {
      num: '03',
      titleAr: 'ربط مستندات PDF التفاعلية',
      titleEn: 'Dynamic PDF Attachments',
      detailAr: 'ارفق الكتالوجات والقوائم بصيغة PDF وحدّث الملف دون تغيير رمز QR المطبوع.',
      detailEn: 'Attach dynamic /d/TOKEN PDFs directly inside your bio and swap versions anytime.',
    },
    {
      num: '04',
      titleAr: 'تحليلات النقرات ومسحات QR',
      titleEn: 'Click & QR Scan Telemetry',
      detailAr: 'فرق بدقة بين الزيارات المباشرة ومسحات QR المطبوعة وتوزيع الأجهزة.',
      detailEn: 'Track direct views, printed QR scans, per-link clicks, and visitor OS breakdown.',
    },
  ];

  const capabilities = [
    {
      index: '01.',
      Emblem: PdfToQrEmblem,
      titleAr: 'صفحة Link-in-Bio وروابط مجدولة',
      titleEn: 'Customizable Bio & Scheduled Links',
      descAr: 'تحكم بالمظهر، شكل الأزرار، شريط أيقونات التواصل، وجدولة ظهور الروابط والوسائط.',
      descEn: 'Pick curated themes, arrange social icons, schedule links, and embed video or audio.',
    },
    {
      index: '02.',
      Emblem: InstantSwapEmblem,
      titleAr: 'بطاقات العمل وتواقيع البريد',
      titleEn: 'Business Cards & Email Signatures',
      descAr: 'حمّل بطاقة اتصال .vcf بضغطة واحدة وانسخ توقيع بريد HTML متوافق مع Gmail وOutlook.',
      descEn: 'Generate .vcf contact cards and copy rich HTML email signatures with a live QR badge.',
    },
    {
      index: '03.',
      Emblem: SerialLicenseEmblem,
      titleAr: 'مستندات PDF دائمة بتفعيل السيريال',
      titleEn: 'Permanent PDF-to-QR via Serials',
      descAr: 'ارفع الكتالوجات والمنشورات برقم تسلسلي واستبدل الملفات لاحقاً دون إعادة طباعة.',
      descEn: 'Redeem serial licenses to host password-protected PDFs with zero-reprint updates.',
    },
    {
      index: '04.',
      Emblem: ScanAnalyticsEmblem,
      titleAr: 'رصد الأداء والمصادر والأجهزة',
      titleEn: 'Device, Browser & CTR Analytics',
      descAr: 'قِس معدل النقر CTR ومشاهدات كل رابط وتفاصيل المتصفحات والأنظمة لحظياً.',
      descEn: 'Monitor click-through rates, top-performing links, referrers, and mobile vs. desktop.',
    },
  ];

  return (
    <div className="pb-20 overflow-hidden" onClickCapture={(event) => {
      const target = event.target as HTMLElement;
      if (target.closest('button, a, [role="button"]')) playClickSound();
    }}>
      {/* 1. Executive Obsidian Navy Hero & Client Authentication Portal */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#F8FAFF] via-[#F3F5FC] to-[#EAF0FF] text-[#172033] border-b border-[#E5EAF5]">
        <motion.div aria-hidden="true" className="pointer-events-none absolute -top-40 -right-32 h-[34rem] w-[34rem] rounded-full bg-[#9BA7FF]/20 blur-3xl" animate={prefersReducedMotion ? {} : { x: [0, 32, 0], y: [0, 22, 0], scale: [1, 1.08, 1] }} transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.div aria-hidden="true" className="pointer-events-none absolute -bottom-48 -left-32 h-[30rem] w-[30rem] rounded-full bg-[#73D5D0]/20 blur-3xl" animate={prefersReducedMotion ? {} : { x: [0, -26, 0], y: [0, -18, 0] }} transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }} />
        <div className="pointer-events-none absolute inset-0 opacity-[0.22] [background-image:linear-gradient(rgba(83,99,217,0.08)_1px,transparent_1px),linear-gradient(90deg,rgba(83,99,217,0.08)_1px,transparent_1px)] [background-size:42px_42px]" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Executive Proposition & Studio Frame */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-7 flex flex-col justify-between gap-7"
            >
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-2 rounded-full border border-[#DCE2F4] bg-white/75 px-3 py-1.5 text-[11px] font-semibold text-[#5363D9] shadow-sm backdrop-blur">
                    <Sparkles className="h-3.5 w-3.5" />
                    {isAr ? 'منصة رقمية أكثر ذكاءً' : 'A smarter digital presence'}
                  </div>
                  <button type="button" aria-label={soundEnabled ? (isAr ? 'إيقاف أصوات النقر' : 'Mute click sounds') : (isAr ? 'تشغيل أصوات النقر' : 'Enable click sounds')} aria-pressed={soundEnabled} onClick={() => setSoundEnabled((value) => !value)} className="inline-flex items-center gap-2 rounded-full border border-[#DCE2F0] bg-white/80 px-3 py-2 text-xs font-semibold text-slate-600 shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-[#8B96FF] hover:text-[#4353C7]">
                    {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                    <span>{soundEnabled ? (isAr ? 'الصوت يعمل' : 'Sound on') : (isAr ? 'الصوت متوقف' : 'Sound off')}</span>
                  </button>
                </div>
                <motion.div initial={prefersReducedMotion ? false : { opacity: 0, y: 22 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }} className="space-y-5">
                <div className="text-xs font-semibold tracking-wide text-[#5363D9]">
                  {isAr
                    ? '01. منظومة الروابط الموحدة وبطاقات الأعمال الرقمية وملفات PDF'
                    : '01. Unified Link-in-Bio, Digital Cards & Dynamic PDF Infrastructure'}
                </div>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#172033] leading-[1.16] [text-wrap:balance]">
                  {t.heroTitle}
                </h1>

                <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                  {t.heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => scrollToAuth('register')}
                    className="inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold text-white bg-[#5363D9] hover:bg-[#4353C7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <span>{t.heroPrimaryCta}</span>
                    {isAr ? (
                      <ArrowDownLeft className="w-4 h-4" />
                    ) : (
                      <ArrowUpRight className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={scrollToPricing}
                    className="inline-flex items-center px-5 py-3 text-xs sm:text-sm font-semibold text-slate-700 bg-white/90 border border-[#DCE2F0] hover:border-[#8B96FF] hover:text-[#4353C7] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.heroSecondaryCta}
                  </button>
                </div>
                </motion.div>
              </div>

              {/* Original MRF-QR hero photograph, restored with subtle motion */}
              <motion.div
                className="group relative aspect-[16/9] overflow-hidden rounded-2xl border border-white/70 bg-[#111B30] shadow-[0_28px_80px_-34px_rgba(42,55,125,0.48)]"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 28, rotateX: 3 }}
                animate={prefersReducedMotion ? {} : { opacity: 1, y: [0, -5, 0], rotateX: 0 }}
                transition={{ opacity: { duration: 0.8, delay: 0.2 }, y: { duration: 8, repeat: Infinity, ease: 'easeInOut' }, rotateX: { duration: 0.8 } }}
                whileHover={prefersReducedMotion ? {} : { scale: 1.012 }}
              >
                {heroImgError ? (
                  <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#111B30] to-[#26365F] p-6 text-center">
                    <MrfQrBrandLogo size={52} variant="gold" />
                  </div>
                ) : (
                  <motion.img
                    src={heroSapphireImage}
                    onError={() => setHeroImgError(true)}
                    alt={isAr ? 'مكتب تنفيذي يعرض لوحة تحقق QR وجهازاً لوحياً لملفات PDF' : 'Original MRF-QR executive desk photograph with a QR verification plaque and PDF report tablet'}
                    className="h-full w-full object-cover object-center"
                    initial={false}
                    animate={prefersReducedMotion ? {} : { scale: [1, 1.045, 1], x: [0, -5, 0] }}
                    transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }}
                  />
                )}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-tr from-[#071126]/30 via-transparent to-[#D7B56D]/10" />
                <motion.div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 -left-1/2 w-1/3 skew-x-[-18deg] bg-gradient-to-r from-transparent via-white/20 to-transparent"
                  animate={prefersReducedMotion ? {} : { x: ['0%', '520%'] }}
                  transition={{ duration: 7, repeat: Infinity, repeatDelay: 3, ease: 'easeInOut' }}
                />
              </motion.div>
            </motion.div>

            {/* Right Column: Corporate Client Portal Auth Card */}
            <motion.div
              id="auth-section"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.65, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
              whileHover={prefersReducedMotion ? {} : { y: -5 }}
              className="lg:col-span-5 bg-white text-slate-900 border border-[#E5EAF2] rounded-2xl p-6 sm:p-8 shadow-[0_24px_70px_-32px_rgba(34,49,96,0.28)] flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-3 pb-5 border-b border-[#E5E2D9]">
                  <div className="flex items-center gap-3">
                    <MrfQrBrandLogo size={38} variant="navy" />
                    <div>
                      <h2 className="text-base font-bold text-[#0B1221]">
                        {mode === 'login' ? t.signIn : t.createAccount}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {isAr
                          ? 'بوابة وصول العملاء وتفعيل التراخيص'
                          : 'Client Workspace & License Access'}
                      </p>
                    </div>
                  </div>
                  <ShieldCheck className="w-5 h-5 text-[#5363D9] shrink-0" />
                </div>

                {/* Segmented Mode Control */}
                <motion.div layout className="flex items-center gap-1 p-1 bg-[#F4F6FB] rounded-xl border border-[#E5EAF2] my-5">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError(null);
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'login'
                        ? 'bg-white text-[#5363D9] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.signIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError(null);
                    }}
                    className={`flex-1 py-2 px-3 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      mode === 'register'
                        ? 'bg-white text-[#5363D9] shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.createAccount}
                  </button>
                </motion.div>

                {error && (
                  <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className="mb-4 text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5">
                    {error}
                  </motion.div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  {mode === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {t.fullNameLabel}
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFD] border border-[#E1E6F0] rounded-xl focus:outline-none focus:bg-white focus:border-[#6978E8] focus:ring-4 focus:ring-[#6978E8]/10"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            {t.phoneLabel}
                          </label>
                          <input
                            type="tel"
                            dir="ltr"
                            value={phoneNumber}
                            onChange={(e) => setPhoneNumber(e.target.value)}
                            placeholder={t.phonePlaceholder}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFD] border border-[#E1E6F0] rounded-xl focus:outline-none focus:bg-white focus:border-[#6978E8] focus:ring-4 focus:ring-[#6978E8]/10 text-start font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                            {t.companyLabel}
                          </label>
                          <input
                            type="text"
                            value={companyName}
                            onChange={(e) => setCompanyName(e.target.value)}
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFD] border border-[#E1E6F0] rounded-xl focus:outline-none focus:bg-white focus:border-[#6978E8] focus:ring-4 focus:ring-[#6978E8]/10"
                          />
                        </div>
                      </div>
                    </>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.emailLabel}
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFD] border border-[#E1E6F0] rounded-xl focus:outline-none focus:bg-white focus:border-[#6978E8] focus:ring-4 focus:ring-[#6978E8]/10 text-start"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.passwordLabel}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      dir="ltr"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFD] border border-[#E1E6F0] rounded-xl focus:outline-none focus:bg-white focus:border-[#6978E8] focus:ring-4 focus:ring-[#6978E8]/10 text-start"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-3 px-4 text-sm font-bold text-[#F5F2EB] bg-[#5363D9] hover:bg-[#4353C7] border border-[#5363D9] rounded-xl shadow-sm shadow-[#5363D9]/20 disabled:opacity-60 transition-colors cursor-pointer"
                  >
                    {loading
                      ? '...'
                      : mode === 'register'
                      ? t.registerSubmit
                      : t.loginSubmit}
                  </button>
                </form>
              </div>

              <div className="mt-6 pt-4 border-t border-[#E5E2D9] text-xs text-slate-600 leading-relaxed">
                {t.heroTrustLine}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Full-Width Corporate Guarantees Bar */}
      <section className="bg-white border-b border-[#E8ECF4]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:rtl:divide-x-reverse divide-[#E8E5DC]">
            {guarantees.map((item) => (
              <motion.div key={item.num} initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.35 }} transition={{ duration: 0.5, delay: Number(item.num) * 0.07 }} whileHover={prefersReducedMotion ? {} : { y: -4 }} className="py-6 sm:px-6 first:ps-0 last:pe-0">
                <div className="text-xs font-mono font-semibold text-[#5363D9] tabular-nums">
                  {item.num}
                </div>
                <div className="mt-1.5 text-sm font-bold text-[#0B1221]">
                  {isAr ? item.titleAr : item.titleEn}
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                  {isAr ? item.detailAr : item.detailEn}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Institutional Case Showcases & Numbered Capabilities */}
      <section id="capabilities-section" className="max-w-7xl mx-auto px-4 sm:px-6 pt-14 space-y-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5EAF2] pb-5">
          <div>
            <div className="text-xs font-semibold text-[#5363D9]">
              {isAr ? '02. القدرات التشغيلية للمنصة' : '02. Platform Architecture'}
            </div>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1221] [text-wrap:balance]">
              {isAr
                ? 'مصممة للمطبوعات المؤسسية وتحديث الوثائق المستمر'
                : 'Engineered for Corporate Print Collateral & Live Revisions'}
            </h2>
          </div>
          <span className="text-xs text-slate-600">
            {isAr
              ? 'متوافقة مع الكتالوجات، العقود، القوائم، والملفات الهندسية'
              : 'Built for catalogs, tenders, menus, and technical dossiers'}
          </span>
        </div>

        {/* 2-Column Editorial Media Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          <motion.article initial={prefersReducedMotion ? false : { opacity: 0, y: 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.65 }} whileHover={prefersReducedMotion ? {} : { y: -7 }} className="bg-white border border-[#E5EAF2] rounded-2xl overflow-hidden flex flex-col shadow-[0_18px_50px_-38px_rgba(30,45,100,0.55)]">
            <div className="aspect-[4/3] bg-[#0B1221] overflow-hidden">
              {dossierImgError ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <InstantSwapEmblem />
                  <span className="mt-2 text-xs text-slate-300">
                    {isAr ? 'مطبوعات الشركات والتقارير السنوية' : 'Corporate Print Dossier'}
                  </span>
                </div>
              ) : (
                <img
                  src="/src/assets/images/showcase_print_booklet_1796687472532.jpg"
                  referrerPolicy="no-referrer"
                  onError={() => setDossierImgError(true)}
                  alt={
                    isAr
                      ? 'تقرير شركة مطبوع برمز QR كحلي وذهبي على ورق قطني فاخر'
                      : 'Corporate annual report printed on cotton paper with navy and gold-foil QR code'
                  }
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="p-6 sm:p-7 flex items-start gap-4 flex-1">
              <InstantSwapEmblem />
              <div>
                <h3 className="text-base font-bold text-[#0B1221]">
                  {isAr
                    ? 'تصميم للطباعة المؤسسية والتحديث المستمر'
                    : 'Built for Print Collateral & Continuous Revisions'}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {isAr
                    ? 'اطبع رمز QR عالي الدقة على التقارير السنوية والكتالوجات والعبوات، ثم استبدل ملف PDF المرفق من لوحتك في ثوانٍ دون تغيير الرمز المطبوع.'
                    : 'Print vector SVG or high-DPI PNG codes on annual reports, brochures, and packaging, then update the linked PDF anytime.'}
                </p>
              </div>
            </div>
          </motion.article>

          <motion.article initial={prefersReducedMotion ? false : { opacity: 0, y: 32 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.2 }} transition={{ duration: 0.65, delay: 0.12 }} whileHover={prefersReducedMotion ? {} : { y: -7 }} className="bg-white border border-[#E5EAF2] rounded-2xl overflow-hidden flex flex-col shadow-[0_18px_50px_-38px_rgba(30,45,100,0.55)]">
            <div className="aspect-[4/3] bg-[#0B1221] overflow-hidden">
              {keycardImgError ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                  <SerialLicenseEmblem />
                  <span className="mt-2 text-xs text-slate-300">
                    {isAr ? 'تراخيص السيريال وتحليلات المسح' : 'Serial License & Analytics'}
                  </span>
                </div>
              ) : (
                <img
                  src="/src/assets/images/showcase_serial_card_1796687472279.jpg"
                  referrerPolicy="no-referrer"
                  onError={() => setKeycardImgError(true)}
                  alt={
                    isAr
                      ? 'بطاقة ترخيص سيريال كحلية وذهبية بجانب هاتف يعرض إحصائيات المسح'
                      : 'Navy and champagne gold enterprise serial license card beside analytics smartphone'
                  }
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="p-6 sm:p-7 flex items-start gap-4 flex-1">
              <SerialLicenseEmblem />
              <div>
                <h3 className="text-base font-bold text-[#0B1221]">
                  {isAr
                    ? 'ترخيص بالأرقام التسلسلية وإحصائيات دقيقة'
                    : 'Cryptographic Serial Licensing & Live Telemetry'}
                </h3>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {isAr
                    ? 'فعّل حساب مؤسستك برقم تسلسلي مشفر لمرة واحدة لفتح الرفع فوراً، مع لوحة متابعة لعدد الزيارات وتوزيع أنظمة التشغيل.'
                    : 'Redeem single-use cryptographic serial keys to unlock uploads and audit real-time scan counts and visitor devices.'}
                </p>
              </div>
            </div>
          </motion.article>
        </div>

        {/* 4 Editorial Numbered Capabilities */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {capabilities.map((cap) => {
            const Emblem = cap.Emblem;
            return (
              <motion.div
                key={cap.index}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 24, scale: 0.97 }}
                whileInView={{ opacity: 1, y: 0, scale: 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.55, delay: Number.parseInt(cap.index, 10) * 0.07 }}
                whileHover={prefersReducedMotion ? {} : { y: -8, scale: 1.02 }}
                className="bg-white border border-[#E5EAF2] rounded-2xl p-6 flex flex-col gap-4 shadow-[0_14px_38px_-32px_rgba(30,45,100,0.5)]"
              >
                <div className="flex items-center justify-between">
                  <Emblem />
                  <span className="text-xs font-mono font-semibold text-[#5363D9] tabular-nums">
                    {cap.index}
                  </span>
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#0B1221]">
                    {isAr ? cap.titleAr : cap.titleEn}
                  </h3>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {isAr ? cap.descAr : cap.descEn}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* 4. Executive Pricing Plans & Add-on Credit Packages */}
      <section id="pricing-section" className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5EAF2] pb-5">
          <div>
            <div className="text-xs font-semibold text-[#5363D9]">
              {isAr ? '03. خطط التراخيص المؤسسية' : '03. Licensing & Pricing'}
            </div>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1221]">
              {t.plansHeading}
            </h2>
          </div>
          <span className="text-xs text-slate-600">
            {isAr
              ? 'التفعيل عبر شراء رقم تسلسلي · المسح مجاني دائماً'
              : 'Activated via purchased Serial Number · Scanning is free forever'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {safePlans.map((plan, idx) => {
            const isExecutiveTier = idx === 1;
            return (
              <motion.div
                key={plan.id}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{ duration: 0.6, delay: idx * 0.1 }}
                whileHover={prefersReducedMotion ? {} : { y: -9, scale: 1.015 }}
                className={`rounded-2xl p-7 flex flex-col justify-between border shadow-[0_18px_45px_-35px_rgba(30,45,100,0.6)] ${
                  isExecutiveTier
                    ? 'bg-[#0B1221] text-[#F5F2EB] border-[#AAB4FF]'
                    : 'bg-white text-slate-900 border-[#E5EAF2]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-base font-bold ${
                        isExecutiveTier ? 'text-[#172033]' : 'text-[#0B1221]'
                      }`}
                    >
                      {isAr ? plan.nameAr : plan.nameEn}
                    </h3>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isExecutiveTier ? 'text-[#5363D9]' : 'text-[#5363D9]'
                      }`}
                    >
                      {plan.creditsPerCycle} {t.creditsUnit}
                    </span>
                  </div>

                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      isExecutiveTier ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {isAr ? plan.descriptionAr : plan.descriptionEn}
                  </p>

                  <div className="mt-6 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span
                      className={`text-3xl sm:text-4xl font-bold ${
                        isExecutiveTier ? 'text-[#5363D9]' : 'text-[#0B1221]'
                      }`}
                    >
                      ${(plan.priceCents / 100).toFixed(2)}
                    </span>
                    <span
                      className={`text-xs ${
                        isExecutiveTier ? 'text-slate-400' : 'text-slate-500'
                      }`}
                    >
                      {plan.billingInterval === 'annual'
                        ? isAr
                          ? '/ سنة'
                          : '/ year'
                        : plan.billingInterval === 'custom'
                        ? isAr
                          ? `/ ${plan.durationDays} يوم`
                          : `/ ${plan.durationDays}d`
                        : t.perMonth}
                    </span>
                  </div>

                  <div
                    className={`mt-5 pt-4 border-t text-xs flex items-center justify-between font-mono tabular-nums ${
                      isExecutiveTier
                        ? 'border-[#1E2C47] text-slate-300'
                        : 'border-[#EDF0F6] text-slate-600'
                    }`}
                  >
                    <span>{t.maxFileSize}</span>
                    <span className="font-semibold">{plan.maxPdfSizeMb} MB</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => scrollToAuth('register')}
                  className={`mt-6 w-full py-2.5 px-4 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    isExecutiveTier
                      ? 'bg-[#5363D9] hover:bg-[#4353C7] text-[#0B1221]'
                      : 'bg-[#5363D9] hover:bg-[#4353C7] text-white'
                  }`}
                >
                  {t.heroPrimaryCta}
                </button>
              </motion.div>
            );
          })}
        </div>

        {/* Credit Add-on Packs */}
        <div className="bg-white border border-[#E5EAF2] rounded-xl p-6 sm:p-7">
          <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#EDF0F6] mb-5">
            <h3 className="text-base font-bold text-[#0B1221]">{t.packagesHeading}</h3>
            <span className="text-xs text-slate-600">{t.packagesSubnote}</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {safePackages.map((pkg) => (
              <div
                key={pkg.id}
                className="border border-[#E5EAF2] rounded-lg p-4 bg-[#F8FAFD] flex flex-col justify-between"
              >
                <div className="text-xs font-bold text-[#0B1221]">
                  {isAr ? pkg.nameAr : pkg.nameEn}
                </div>
                <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
                  <span className="text-xl font-bold text-[#0B1221]">
                    +{pkg.creditsAmount}
                  </span>
                  <span className="text-sm font-bold text-[#5363D9]">
                    ${(pkg.priceCents / 100).toFixed(2)}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
