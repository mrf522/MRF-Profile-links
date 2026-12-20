import { useState, type FormEvent } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowDownLeft, ArrowUpRight, Fingerprint, MessageSquare, ShieldCheck } from 'lucide-react';
import type {
  CreditPackage,
  LocaleCode,
  OtpPublicConfig,
  SubscriptionPlan,
  UserSummary,
} from '../types';
import { getCopy } from '../i18n/translations';
import { apiRequest } from '../lib/api';
import { formatPrice } from '../lib/currency';
import { normalizePhonePreview } from '../lib/otp';
import { formatPasskeyError, isPasskeySupported, loginWithPasskey } from '../lib/passkey';
import { formatOtpError, usePhoneOtpFlow } from '../hooks/usePhoneOtpFlow';
import heroSapphireImage from '../assets/images/hero_sapphire_qr_studio_1796687471754.jpg';
import {
  InstantSwapEmblem,
  PdfToQrEmblem,
  ScanAnalyticsEmblem,
  SerialLicenseEmblem,
} from './BrandEmblems';

interface ClassicLandingViewProps {
  locale: LocaleCode;
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  otpConfig?: OtpPublicConfig | null;
  onAuthenticated: (token: string, summary: UserSummary) => void;
  onOpenDemo?: () => void;
}

export function ClassicLandingView({
  locale,
  plans = [],
  packages = [],
  otpConfig: initialOtpConfig,
  onAuthenticated,
  onOpenDemo,
}: ClassicLandingViewProps) {
  const safePlans = Array.isArray(plans) ? plans : [];
  const safePackages = Array.isArray(packages) ? packages : [];
  const t = getCopy(locale);
  const isAr = locale === 'ar';
  const otp = usePhoneOtpFlow(locale, initialOtpConfig);
  const prefersReducedMotion = useReducedMotion();
  const [mode, setMode] = useState<'register' | 'login'>('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [passkeyLoading, setPasskeyLoading] = useState(false);
  const [heroImgError, setHeroImgError] = useState(false);

  const passkeySupported = isPasskeySupported();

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

  const capabilities = [
    {
      index: '01',
      Emblem: PdfToQrEmblem,
      titleAr: 'ربط PDF برمز QR ديناميكي دائم',
      titleEn: 'Permanent Dynamic PDF-to-QR',
      descAr:
        'أنشئ رمز QR عالي الدقة بصيغ SVG وPNG يوجّه إلى رابط مستند دائم لا يتغير أبداً حتى بعد استبدال الملف.',
      descEn:
        'Generate high-resolution SVG and PNG QR codes mapped to a permanent routing URL that survives every update.',
    },
    {
      index: '02',
      Emblem: InstantSwapEmblem,
      titleAr: 'استبدال الملف دون إعادة الطباعة',
      titleEn: 'Zero-Reprint Document Swaps',
      descAr:
        'ارفع النسخة المحدّثة من القائمة أو الكتالوج أو العقد في ثوانٍ، ويظهر فوراً لكل من يمسح الرمز السابق.',
      descEn:
        'Upload updated menus, brochures, or contracts in seconds—existing printed codes serve the new file immediately.',
    },
    {
      index: '03',
      Emblem: ScanAnalyticsEmblem,
      titleAr: 'تحليلات مسح حية ومجانية',
      titleEn: 'Live Scan Analytics',
      descAr:
        'تابع عدد عمليات المسح، الأجهزة، وأنظمة التشغيل لحظياً، مع إمكانية تفعيل كلمة مرور لحماية الملفات الحساسة.',
      descEn:
        'Track scans, devices, and operating systems in real time, with optional password protection for sensitive files.',
    },
    {
      index: '04',
      Emblem: SerialLicenseEmblem,
      titleAr: 'تفعيل فوري عبر الرقم التسلسلي',
      titleEn: 'Instant Serial Activation',
      descAr:
        'اشترِ رقم ترخيص تسلسلي لتفعيل الباقات أو شحن الأرصدة مباشرة دون انتظار أو إجراءات معقدة.',
      descEn:
        'Redeem purchased serial keys to activate plans or top up credits instantly inside your workspace.',
    },
  ];

  const DirArrow = isAr ? ArrowDownLeft : ArrowUpRight;

  return (
    <div className="bg-[#F4F3EF] text-[#0B1221] pb-20">
      {/* 1. Classic Executive Light Hero + Inline Auth Card */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 lg:pt-14 pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          {/* Hero Narrative & Visual */}
          <div className="lg:col-span-7 flex flex-col justify-between gap-8">
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5 }}
              className="space-y-5"
            >
              <div className="text-xs font-bold tracking-wide text-[#966B1D]">
                {isAr
                  ? 'MRF-QR · المنصة المؤسسية للروابط ورموز QR الدائمة'
                  : 'MRF-QR · Executive Link-in-Bio & Permanent Dynamic QR Platform'}
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold tracking-tight leading-[1.15] text-[#0B1221] [text-wrap:balance]">
                {t.heroTitle}
              </h1>

              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                {t.heroSubtitle}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => scrollToAuth('register')}
                  className="inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{t.heroPrimaryCta}</span>
                  <DirArrow className="w-4 h-4 shrink-0" />
                </button>
                <button
                  type="button"
                  onClick={scrollToPricing}
                  className="inline-flex items-center gap-2 px-5 py-3 text-xs sm:text-sm font-semibold text-[#0B1221] bg-white border border-[#DFDCD2] hover:border-[#0B1221] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{t.navPricing}</span>
                </button>
                <button
                  type="button"
                  onClick={handleOpenDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-3 text-xs sm:text-sm font-semibold text-[#966B1D] hover:text-[#0B1221] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>{isAr ? 'شاهد مثالاً حياً' : 'Live demo'}</span>
                </button>
              </div>
            </motion.div>

            {/* Classic Hero Showcase Image */}
            <div className="relative rounded-2xl overflow-hidden border border-[#DFDCD2] bg-[#0B1221] aspect-[16/9] shadow-sm">
              {!heroImgError ? (
                <img
                  src={heroSapphireImage}
                  alt={isAr ? 'استوديو MRF-QR الاحترافي' : 'MRF-QR executive studio preview'}
                  onError={() => setHeroImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-[#0B1221] via-[#131E35] to-[#1E2C47] flex flex-col items-center justify-center p-8 text-center text-[#F5F2EB] gap-2">
                  <ShieldCheck className="w-10 h-10 text-[#D9AE57]" />
                  <div className="text-lg font-bold">MRF-QR Dynamic Studio</div>
                  <div className="text-xs text-slate-300">
                    {isAr ? 'اطبع رمز QR مرة واحدة وبدّل الملف دائماً' : 'Print once, update files anytime'}
                  </div>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#0B1221]/90 via-[#0B1221]/45 to-transparent p-5 text-[#F5F2EB] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold">
                  {isAr ? 'تحديث الملفات دون إعادة طباعة' : 'Zero-reprint PDF updates'}
                </span>
                <span className="text-[#D9AE57] font-mono tabular-nums">SVG · PNG · vCard</span>
              </div>
            </div>
          </div>

          {/* Auth Card */}
          <div id="auth-section" className="lg:col-span-5 flex flex-col justify-center">
            <div className="bg-white border border-[#DFDCD2] rounded-2xl p-6 sm:p-7 shadow-[0_18px_45px_-30px_rgba(11,18,33,0.45)]">
              <div className="mb-5">
                <h2 className="text-lg font-bold text-[#0B1221]">
                  {mode === 'login' ? t.signIn : t.createAccount}
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  {isAr
                    ? 'ادخل عبر كلمة المرور أو مفتاح المرور بالبصمة (WebAuthn).'
                    : 'Sign in with your password or biometric passkey (WebAuthn).'}
                </p>
              </div>

              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F4F3EF] border border-[#DFDCD2] mb-5"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'login'}
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`py-2 text-xs font-bold rounded-md cursor-pointer transition-colors ${
                    mode === 'login'
                      ? 'bg-[#0B1221] text-[#D9AE57]'
                      : 'text-slate-600 hover:text-[#0B1221]'
                  }`}
                >
                  {t.signIn}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`py-2 text-xs font-bold rounded-md cursor-pointer transition-colors ${
                    mode === 'register'
                      ? 'bg-[#0B1221] text-[#D9AE57]'
                      : 'text-slate-600 hover:text-[#0B1221]'
                  }`}
                >
                  {t.createAccount}
                </button>
              </div>

              {mode === 'login' && otp.otpConfig.configured && (
                <div className="flex items-center justify-between gap-2 mb-3 text-xs">
                  <span className="text-slate-500">
                    {otp.loginMethod === 'otp'
                      ? isAr
                        ? 'دخول أو استعادة عبر واتساب / SMS'
                        : 'Sign in / reset via WhatsApp / SMS'
                      : isAr
                        ? 'نسيت كلمة المرور أو تفضّل OTP؟'
                        : 'Prefer a WhatsApp / SMS code?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      otp.setLoginMethod(otp.loginMethod === 'otp' ? 'password' : 'otp');
                    }}
                    className="font-bold text-[#966B1D] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    {otp.loginMethod === 'otp'
                      ? isAr
                        ? 'العودة لكلمة المرور'
                        : 'Use email & password'
                      : isAr
                        ? 'دخول برمز واتساب / SMS'
                        : 'Use WhatsApp / SMS OTP'}
                  </button>
                </div>
              )}

              {mode === 'login' && otp.loginMethod === 'otp' && otp.otpConfig.configured ? (
                <div className="space-y-3.5">
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F4F3EF] border border-[#DFDCD2]">
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        otp.setOtpLoginPurpose('login');
                        otp.setLoginChallengeId(null);
                      }}
                      className={`py-1.5 rounded-md text-[11px] font-bold cursor-pointer transition-colors ${
                        otp.otpLoginPurpose === 'login'
                          ? 'bg-white text-[#0B1221] shadow-xs'
                          : 'text-slate-600'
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
                          ? 'bg-white text-[#0B1221] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {isAr ? 'تعيين كلمة مرور جديدة' : 'Reset password'}
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {isAr ? 'رقم الهاتف الموثّق' : 'Verified phone number'}
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="tel"
                        dir="ltr"
                        value={otp.otpPhone}
                        onChange={(e) => otp.setOtpPhone(e.target.value)}
                        placeholder="07729298910 / 9647729298910"
                        className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                      />
                      <button
                        type="button"
                        disabled={
                          otp.loginSending ||
                          otp.loginCooldown > 0 ||
                          !normalizePhonePreview(otp.otpPhone)
                        }
                        onClick={() => otp.sendLoginOtp(setError)}
                        className="px-3.5 py-2.5 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                      >
                        {otp.loginSending
                          ? '...'
                          : otp.loginCooldown > 0
                            ? `${otp.loginCooldown}s`
                            : otp.loginChallengeId
                              ? isAr
                                ? 'إعادة'
                                : 'Resend'
                              : isAr
                                ? 'إرسال'
                                : 'Send'}
                      </button>
                    </div>
                  </div>

                  {otp.loginChallengeId && (
                    <div className="space-y-3 rounded-lg p-3 bg-[#FBF6EB] border border-[#D9AE57]">
                      <div className="text-[11px] text-[#7A5410] font-medium">
                        {isAr
                          ? `أدخل الرمز المرسل إلى ${otp.loginMaskedPhone}`
                          : `Enter code sent to ${otp.loginMaskedPhone}`}
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        maxLength={8}
                        value={otp.loginOtpCode}
                        onChange={(e) => otp.setLoginOtpCode(e.target.value)}
                        placeholder="6-digit code"
                        className="w-full px-3.5 py-2.5 text-sm font-mono tracking-widest bg-white border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221]"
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
                          className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221]"
                        />
                      )}
                      <button
                        type="button"
                        disabled={otp.loginVerifying || otp.loginOtpCode.trim().length < 4}
                        onClick={() => otp.verifyLoginOtp(onAuthenticated, setError)}
                        className="w-full py-2.5 px-4 text-sm font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#192845] rounded-lg disabled:opacity-60 cursor-pointer"
                      >
                        {otp.loginVerifying
                          ? '...'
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
                      className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                    >
                      {error}
                    </div>
                  )}
                </div>
              ) : (
              <form
                onSubmit={handleSubmit}
                className="space-y-4"
                {...({
                  toolname: 'mrfqr_account_auth',
                  tooldescription: 'Sign in or create a free MRF-QR account for link-in-bio pages and dynamic PDF QR codes.',
                } as Record<string, string>)}
              >
                {mode === 'register' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {t.fullNameLabel}
                      </label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t.phoneLabel}
                          {otp.otpConfig.configured && otp.otpConfig.requiredOnRegister && (
                            <span className="text-[#966B1D] ms-1">*</span>
                          )}
                        </label>
                        <div className="flex gap-1.5">
                          <input
                            type="tel"
                            dir="ltr"
                            required={otp.otpConfig.configured && otp.otpConfig.requiredOnRegister}
                            value={phoneNumber}
                            onChange={(e) => {
                              setPhoneNumber(e.target.value);
                              otp.syncPhoneDraft(e.target.value);
                            }}
                            placeholder={t.phonePlaceholder}
                            className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                          />
                          {otp.otpConfig.configured &&
                            (otp.verifiedPhoneToken ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-emerald-50 border border-emerald-300 text-emerald-700 text-[11px] font-bold whitespace-nowrap shrink-0">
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
                                className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221] text-[11px] font-bold whitespace-nowrap shrink-0 disabled:opacity-45 cursor-pointer"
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
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t.companyLabel}
                        </label>
                        <input
                          type="text"
                          value={companyName}
                          onChange={(e) => setCompanyName(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                        />
                      </div>
                    </div>

                    {otp.otpConfig.configured && otp.regChallengeId && !otp.verifiedPhoneToken && (
                      <div className="rounded-lg p-3 bg-[#FBF6EB] border border-[#D9AE57] space-y-2">
                        <div className="text-[11px] font-medium text-[#7A5410]">
                          {isAr
                            ? `أدخل رمز التحقق المرسل إلى ${otp.regMaskedPhone}`
                            : `Enter code sent to ${otp.regMaskedPhone}`}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            dir="ltr"
                            maxLength={8}
                            value={otp.regCode}
                            onChange={(e) => otp.setRegCode(e.target.value)}
                            placeholder={isAr ? 'رمز من 6 أرقام' : '6-digit code'}
                            className="flex-1 min-w-0 px-3 py-2 text-sm font-mono tracking-widest bg-white border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221]"
                          />
                          <button
                            type="button"
                            disabled={otp.regVerifying || otp.regCode.trim().length < 4}
                            onClick={otp.verifyRegisterOtp}
                            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold whitespace-nowrap disabled:opacity-50 cursor-pointer"
                          >
                            {otp.regVerifying ? '...' : isAr ? 'تأكيد' : 'Confirm'}
                          </button>
                        </div>
                      </div>
                    )}

                    {(otp.regOtpError || otp.regOtpNotice) && (
                      <div
                        className={`p-2.5 rounded-lg border text-[11px] font-medium ${
                          otp.regOtpError
                            ? 'bg-red-50 border-red-200 text-red-700'
                            : 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        }`}
                      >
                        {otp.regOtpError || otp.regOtpNotice}
                      </div>
                    )}
                  </>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.emailLabel}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.passwordLabel}
                  </label>
                  <input
                    type="password"
                    dir="ltr"
                    required
                    minLength={mode === 'register' ? 8 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700"
                  >
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || passkeyLoading}
                  className="w-full py-2.5 px-4 text-sm font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#192845] rounded-lg disabled:opacity-60 transition-colors cursor-pointer"
                >
                  {loading
                    ? '...'
                    : mode === 'login'
                      ? t.signIn
                      : t.createAccount}
                </button>

                {mode === 'login' && passkeySupported && (
                  <>
                    <div className="flex items-center gap-3 text-[11px] text-slate-400">
                      <span className="h-px flex-1 bg-[#ECEAE3]" aria-hidden="true" />
                      <span>{isAr ? 'أو دخول سريع بالبصمة' : 'or quick biometric login'}</span>
                      <span className="h-px flex-1 bg-[#ECEAE3]" aria-hidden="true" />
                    </div>
                    <button
                      type="button"
                      disabled={loading || passkeyLoading}
                      onClick={handlePasskeyLogin}
                      className="w-full py-2.5 px-4 rounded-lg text-xs font-bold text-[#0B1221] bg-[#FBF6EB] border border-[#D9AE57] hover:bg-[#F4E6C5] inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      <Fingerprint className="w-4 h-4 text-[#966B1D] shrink-0" />
                      <span>
                        {passkeyLoading
                          ? isAr
                            ? 'انتظر البصمة...'
                            : 'Waiting for biometrics...'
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

      {/* 2. Classic Capabilities Grid */}
      <section id="capabilities-section" className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 space-y-6">
        <div className="border-b border-[#DFDCD2] pb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-[#966B1D]">
              {isAr ? '01. القدرات المؤسسية' : '01. Core Capabilities'}
            </div>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#0B1221]">
              {isAr ? 'كل ما تحتاجه لإدارة رموز QR الاحترافية' : 'Built for Permanent Document Routing'}
            </h2>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {capabilities.map((cap) => {
            const Emblem = cap.Emblem;
            return (
              <div
                key={cap.index}
                className="bg-white border border-[#DFDCD2] rounded-2xl p-6 flex flex-col gap-4"
              >
                <div className="flex items-center justify-between">
                  <Emblem />
                  <span className="text-xs font-mono font-semibold text-[#966B1D] tabular-nums">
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
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Classic Licensing & Pricing */}
      <section id="pricing-section" className="max-w-7xl mx-auto px-4 sm:px-6 pt-16 space-y-7">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#DFDCD2] pb-4">
          <div>
            <div className="text-xs font-semibold text-[#966B1D]">
              {isAr ? '02. خطط التراخيص والأسعار' : '02. Licensing & Pricing'}
            </div>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B1221]">
              {t.plansHeading}
            </h2>
          </div>
          <span className="text-xs text-slate-600">
            {isAr
              ? 'التفعيل عبر رقم تسلسلي · المسح مجاني دائماً'
              : 'Activated via serial license · Scanning is free forever'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
          {safePlans.map((plan, idx) => {
            const isFeatured = idx === 1;
            return (
              <div
                key={plan.id}
                className={`rounded-2xl p-7 flex flex-col justify-between border ${
                  isFeatured
                    ? 'bg-[#0B1221] text-[#F5F2EB] border-[#D9AE57]'
                    : 'bg-white text-slate-900 border-[#DFDCD2]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className={`text-base font-bold ${
                        isFeatured ? 'text-[#F5F2EB]' : 'text-[#0B1221]'
                      }`}
                    >
                      {isAr ? plan.nameAr : plan.nameEn}
                    </h3>
                    <span
                      className={`text-xs font-mono font-semibold tabular-nums ${
                        isFeatured ? 'text-[#D9AE57]' : 'text-[#966B1D]'
                      }`}
                    >
                      {plan.creditsPerCycle} {t.creditsUnit}
                    </span>
                  </div>

                  <p
                    className={`mt-2 text-xs leading-relaxed ${
                      isFeatured ? 'text-slate-300' : 'text-slate-600'
                    }`}
                  >
                    {isAr ? plan.descriptionAr : plan.descriptionEn}
                  </p>

                  <div className="mt-6 flex items-baseline gap-1.5 font-mono tabular-nums">
                    <span
                      className={`font-bold ${
                        String(plan.currency || 'USD').toUpperCase() === 'IQD'
                          ? 'text-2xl sm:text-3xl'
                          : 'text-3xl sm:text-4xl'
                      } ${isFeatured ? 'text-[#D9AE57]' : 'text-[#0B1221]'}`}
                    >
                      {formatPrice(plan.priceCents, plan.currency, isAr ? 'ar' : 'en', {
                        compact: true,
                      })}
                    </span>
                    <span
                      className={`text-xs ${
                        isFeatured ? 'text-slate-300' : 'text-slate-500'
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
                      isFeatured
                        ? 'border-[#1E2C47] text-slate-300'
                        : 'border-[#ECEAE3] text-slate-600'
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
                    isFeatured
                      ? 'bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221]'
                      : 'bg-[#0B1221] hover:bg-[#192845] text-[#F5F2EB]'
                  }`}
                >
                  {t.heroPrimaryCta}
                </button>
              </div>
            );
          })}
        </div>

        {/* Credit Add-on Packs */}
        {safePackages.length > 0 && (
          <div className="bg-white border border-[#DFDCD2] rounded-xl p-6 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#ECEAE3] mb-5">
              <h3 className="text-base font-bold text-[#0B1221]">{t.packagesHeading}</h3>
              <span className="text-xs text-slate-600">{t.packagesSubnote}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {safePackages.map((pkg) => (
                <div
                  key={pkg.id}
                  className="border border-[#DFDCD2] rounded-lg p-4 bg-[#F8F7F4] flex flex-col justify-between"
                >
                  <div className="text-xs font-bold text-[#0B1221]">
                    {isAr ? pkg.nameAr : pkg.nameEn}
                  </div>
                  <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-xl font-bold text-[#0B1221]">+{pkg.creditsAmount}</span>
                    <span className="text-sm font-bold text-[#966B1D] whitespace-nowrap">
                      {formatPrice(pkg.priceCents, pkg.currency, isAr ? 'ar' : 'en', {
                        compact: true,
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
