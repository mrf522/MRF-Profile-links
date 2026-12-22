import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import { Globe, LogOut, Moon, Sun } from 'lucide-react';
import type {
  CreditPackage,
  LocaleCode,
  OtpPublicConfig,
  SalesSettings,
  SubscriptionPlan,
  UserSummary,
} from './types';
import { getCopy } from './i18n/translations';
import { apiRequest } from './lib/api';
import { LandingAuthView } from './components/LandingAuthView';
import { UserDashboard } from './components/UserDashboard';
import { AdminConsole } from './components/AdminConsole';
import { MrfQrBrandLogo } from './components/BrandEmblems';
import { PublicBioPage } from './components/PublicBioPage';
import { PublicInfoPage, type InfoPageKind } from './components/PublicInfoPage';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AppLoadingScreen } from './components/AppLoadingScreen';
import { registerMrfQrWebMcpTools } from './lib/webmcp';

function isAdminPath(pathname: string): boolean {
  return /^\/admin(\/|$)/i.test(pathname);
}

function parseInfoPage(pathname: string): InfoPageKind | null {
  const clean = pathname.replace(/\/+$/, '').toLowerCase();
  if (clean === '/about') return 'about';
  if (clean === '/contact') return 'contact';
  if (clean === '/terms') return 'terms';
  if (clean === '/privacy') return 'privacy';
  return null;
}

function parsePublicBioHandle(pathname: string): string | null {
  const matchAt = pathname.match(/^\/@([a-zA-Z0-9_-]{2,40})\/?$/);
  if (matchAt) return matchAt[1].toLowerCase();
  const matchU = pathname.match(/^\/u\/([a-zA-Z0-9_-]{2,40})\/?$/i);
  if (matchU) return matchU[1].toLowerCase();
  return null;
}

function formatContactPhone(raw: string | undefined): { display: string; tel: string } {
  let digits = String(raw || '07729298910').replace(/[^0-9]/g, '');
  if (!digits) digits = '9647729298910';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('07') && digits.length === 11) digits = `964${digits.slice(1)}`;
  else if (digits.startsWith('7') && digits.length === 10) digits = `964${digits}`;
  return { display: `+${digits}`, tel: `+${digits}` };
}

export default function App() {
  // Arabic ('ar', RTL) is the default language; persisted per user in DB + UI cookie
  const [locale, setLocale] = useState<LocaleCode>(() => {
    const match = document.cookie.match(/(?:^|; )mrfqr_locale=(ar|en)/);
    return match ? (match[1] as LocaleCode) : 'ar';
  });

  // Homepage color theme: Dark is default, user can switch between Dark and Light
  const [homeColorMode, setHomeColorMode] = useState<'dark' | 'light'>(() => {
    try {
      const stored = window.localStorage.getItem('mrfqr_home_theme');
      if (stored === 'light' || stored === 'dark') return stored;
    } catch {
      // Ignore storage access restrictions
    }
    const cookieMatch = document.cookie.match(/(?:^|; )mrfqr_home_theme=(dark|light)/);
    return cookieMatch?.[1] === 'light' ? 'light' : 'dark';
  });

  const handleSelectHomeTheme = (nextMode: 'dark' | 'light') => {
    setHomeColorMode(nextMode);
    try {
      window.localStorage.setItem('mrfqr_home_theme', nextMode);
    } catch {
      // Ignore storage access restrictions
    }
    document.cookie = `mrfqr_home_theme=${nextMode}; path=/; max-age=31536000; SameSite=Lax`;
  };

  // Session credentials are held in HttpOnly server cookies; React holds active auth state in memory
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userSummary, setUserSummary] = useState<UserSummary | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [restoringSession, setRestoringSession] = useState<boolean>(
    () =>
      isAdminPath(window.location.pathname) ||
      document.cookie.includes('mrfqr_has_session=1')
  );

  // Admin portal is hidden from customers and accessible strictly via /admin
  const [activeArea, setActiveArea] = useState<'app' | 'admin'>(() =>
    isAdminPath(window.location.pathname) ? 'admin' : 'app'
  );
  const [publicBioHandle, setPublicBioHandle] = useState<string | null>(() =>
    parsePublicBioHandle(window.location.pathname)
  );
  const [infoPage, setInfoPage] = useState<InfoPageKind | null>(() =>
    parseInfoPage(window.location.pathname)
  );
  const [splashMinDone, setSplashMinDone] = useState<boolean>(() =>
    Boolean(parsePublicBioHandle(window.location.pathname))
  );
  const [splashExiting, setSplashExiting] = useState(false);
  const [splashMounted, setSplashMounted] = useState<boolean>(
    () => !parsePublicBioHandle(window.location.pathname)
  );

  useEffect(() => {
    if (!splashMounted || splashMinDone) return;
    const timer = window.setTimeout(() => setSplashMinDone(true), 1350);
    return () => window.clearTimeout(timer);
  }, [splashMounted, splashMinDone]);

  useEffect(() => {
    if (!splashMounted || !splashMinDone || restoringSession) return;
    setSplashExiting(true);
    const hideTimer = window.setTimeout(() => setSplashMounted(false), 380);
    return () => window.clearTimeout(hideTimer);
  }, [splashMounted, splashMinDone, restoringSession]);

  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [packages, setPackages] = useState<CreditPackage[]>([]);
  const [salesSettings, setSalesSettings] = useState<SalesSettings>({
    whatsappNumber: '07729298910',
    telegramHandle: '',
    paymentInstructionsAr: '',
    paymentInstructionsEn: '',
    merchantQrImageUrl: null,
    merchantQrLabelAr: '',
    merchantQrLabelEn: '',
    landingTheme: 'obsidian_gold',
  });
  const [otpConfig, setOtpConfig] = useState<OtpPublicConfig | null>(null);

  useEffect(() => {
    const handlePopState = () => {
      setActiveArea(isAdminPath(window.location.pathname) ? 'admin' : 'app');
      setPublicBioHandle(parsePublicBioHandle(window.location.pathname));
      setInfoPage(parseInfoPage(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((rawPath: string) => {
    const target = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    if (window.location.pathname !== target) {
      window.history.pushState({}, '', target);
    }
    setActiveArea(isAdminPath(target) ? 'admin' : 'app');
    setPublicBioHandle(parsePublicBioHandle(target));
    setInfoPage(parseInfoPage(target));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  useEffect(() => {
    registerMrfQrWebMcpTools();
    window.__mrfqrNavigate = navigateTo;
    return () => {
      if (window.__mrfqrNavigate === navigateTo) {
        delete window.__mrfqrNavigate;
      }
    };
  }, [navigateTo]);

  useEffect(() => {
    const canonicalHref = `${window.location.origin}${window.location.pathname}`;
    let canonicalEl = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!canonicalEl) {
      canonicalEl = document.createElement('link');
      canonicalEl.rel = 'canonical';
      document.head.appendChild(canonicalEl);
    }
    canonicalEl.href = canonicalHref;
  }, [activeArea, publicBioHandle, infoPage]);

  const goHome = useCallback(() => {
    navigateTo('/');
  }, [navigateTo]);

  const openPublicBio = useCallback(
    (handle: string) => {
      const clean = handle.replace(/^@/, '').toLowerCase();
      navigateTo(`/@${clean}`);
    },
    [navigateTo]
  );

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
    document.cookie = `mrfqr_locale=${locale}; path=/; max-age=31536000; SameSite=Lax`;
  }, [locale]);

  const loadCatalog = useCallback(async () => {
    try {
      const res = await apiRequest<{
        plans?: SubscriptionPlan[];
        packages?: CreditPackage[];
        salesSettings?: SalesSettings;
        otpVerification?: OtpPublicConfig;
      }>('/api/catalog');
      setPlans(Array.isArray(res?.plans) ? res.plans : []);
      setPackages(Array.isArray(res?.packages) ? res.packages : []);
      if (res?.salesSettings) {
        setSalesSettings(res.salesSettings);
      }
      if (res?.otpVerification) {
        setOtpConfig(res.otpVerification);
      }
    } catch {
      // Keep safe empty arrays when catalog endpoint is temporarily unavailable
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  // Restore existing HttpOnly cookie session on page refresh (no localStorage/sessionStorage)
  useEffect(() => {
    let active = true;
    const restoreSessions = async () => {
      try {
        const onAdmin = isAdminPath(window.location.pathname);
        if (onAdmin) {
          try {
            await apiRequest('/api/admin/me');
            if (active) setAdminToken('cookie');
          } catch {
            // Not signed in as admin
          }
        }
        try {
          const sessionRes = await apiRequest<{ authenticated: boolean } & Partial<UserSummary>>(
            '/api/auth/session'
          );
          if (active && sessionRes?.authenticated && sessionRes.user) {
            setUserToken('cookie');
            setUserSummary(sessionRes as UserSummary);
            if (sessionRes.profile?.preferredLocale) {
              setLocale(sessionRes.profile.preferredLocale);
            }
          }
        } catch {
          // Not signed in as user
        }
      } finally {
        if (active) setRestoringSession(false);
      }
    };
    restoreSessions();
    return () => {
      active = false;
    };
  }, []);

  const handleToggleLocale = async () => {
    const next: LocaleCode = locale === 'ar' ? 'en' : 'ar';
    setLocale(next);
    if (userToken) {
      try {
        await apiRequest('/api/user/locale', {
          method: 'PATCH',
          token: userToken,
          body: { locale: next },
        });
      } catch {
        // Non-blocking preference sync
      }
    }
  };

  const handleUserAuthenticated = (token: string, summary: UserSummary) => {
    setUserToken(token);
    setUserSummary(summary);
    if (summary.profile?.preferredLocale) {
      setLocale(summary.profile.preferredLocale);
    }
    goHome();
  };

  const clearSwUserCaches = () => {
    try {
      navigator.serviceWorker?.controller?.postMessage({ type: 'CLEAR_USER_CACHES' });
    } catch {
      // Ignore environments without active service worker
    }
  };

  const handleUserLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', token: userToken });
    } catch {
      // ignore
    }
    clearSwUserCaches();
    setUserToken(null);
    setUserSummary(null);
  };

  const handleAdminLogout = useCallback(async () => {
    try {
      await apiRequest('/api/admin/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearSwUserCaches();
    setAdminToken(null);
  }, []);

  const handleRefreshSummary = useCallback((next?: UserSummary) => {
    if (next) {
      setUserSummary(next);
    }
  }, []);

  const scrollToSection = (id: string, authMode?: 'login' | 'register') => {
    goHome();
    window.setTimeout(() => {
      if (authMode) {
        window.dispatchEvent(new CustomEvent('mrfqr:open-auth-mode', { detail: authMode }));
      }
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: authMode ? 'center' : 'start' });
    }, 60);
  };

  const t = getCopy(locale);

  if (publicBioHandle) {
    return (
      <>
        <PublicBioPage
          handle={publicBioHandle}
          locale={locale}
          whatsappNumber={salesSettings.whatsappNumber}
          onToggleLocale={handleToggleLocale}
          onBackHome={goHome}
        />
        <OfflineIndicator locale={locale} />
      </>
    );
  }

  const isLanding = !userToken && activeArea === 'app' && !infoPage;
  const isUserDashboard = Boolean(
    userToken && userSummary && activeArea === 'app' && !restoringSession && !infoPage
  );
  const isAdminDashboard = Boolean(
    activeArea === 'admin' && adminToken && !restoringSession
  );
  const landingTheme =
    salesSettings.landingTheme === 'classic_light' ? 'classic_light' : 'obsidian_gold';
  const isPublicHomeOrInfo = isLanding || Boolean(infoPage);
  const isDarkLanding = isPublicHomeOrInfo && homeColorMode === 'dark';
  const isLightLanding = isPublicHomeOrInfo && homeColorMode === 'light';
  const contactPhone = formatContactPhone(salesSettings.whatsappNumber);
  const handleInternalAnchorClick = (e: MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigateTo(path);
  };

  if (isUserDashboard && userToken && userSummary) {
    return (
      <>
        <UserDashboard
          locale={locale}
          token={userToken}
          summary={userSummary}
          plans={plans}
          packages={packages}
          salesSettings={salesSettings}
          onRefreshSummary={handleRefreshSummary}
          onToggleLocale={handleToggleLocale}
          onLogout={handleUserLogout}
          onGoHome={goHome}
        />
        <OfflineIndicator locale={locale} />
        {splashMounted && (
          <AppLoadingScreen locale={locale} isLight={false} exiting={splashExiting} />
        )}
      </>
    );
  }

  if (isAdminDashboard) {
    return (
      <>
        <AdminConsole
          locale={locale}
          adminToken={adminToken}
          onAdminAuthenticated={setAdminToken}
          onAdminLogout={handleAdminLogout}
          onCatalogUpdated={loadCatalog}
          onToggleLocale={handleToggleLocale}
          onGoHome={goHome}
        />
        <OfflineIndicator locale={locale} />
        {splashMounted && (
          <AppLoadingScreen locale={locale} isLight={false} exiting={splashExiting} />
        )}
      </>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col transition-colors duration-200 ${
        isDarkLanding
          ? 'bg-[#09111D] text-[#F5F7FB]'
          : isLightLanding
            ? 'bg-[#FAF9F6] text-[#0B1221]'
            : 'bg-[#F4F3EF] text-slate-900'
      }`}
    >
      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header
        className={`h-[68px] sm:h-[72px] shrink-0 sticky top-0 z-50 px-3 sm:px-6 overflow-x-clip transition-colors ${
          isDarkLanding
            ? 'bg-[#09111D]/95 sm:bg-[#09111D]/85 sm:backdrop-blur-md border-b border-white/[0.08] text-[#F5F2EB]'
            : isLightLanding
              ? 'bg-[#FAF9F6]/95 sm:bg-[#FAF9F6]/90 sm:backdrop-blur-md border-b border-[#E4E0D6] text-[#0B1221]'
              : 'bg-[#0B1221] border-b border-[#1E2C47] text-[#F5F2EB]'
        }`}
      >
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Emblem & Wordmark (single line) */}
          <button
            type="button"
            onClick={goHome}
            className={`inline-flex items-center gap-2 sm:gap-2.5 text-base sm:text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D7B46A] rounded-md ${
              isLightLanding ? 'text-[#0B1221]' : 'text-white'
            }`}
            style={{ fontFamily: "'Outfit', 'Tajawal', sans-serif" }}
          >
            {isPublicHomeOrInfo ? (
              <span
                className={`w-8 h-8 sm:w-9 sm:h-9 rounded-[10px] overflow-hidden inline-flex items-center justify-center shrink-0 ${
                  isLightLanding
                    ? 'bg-[#0B1221] border border-[#0B1221]/15 shadow-sm'
                    : 'bg-[#101A2B] border border-white/10 shadow-md'
                }`}
              >
                <img
                  src="/assets/aistudio/logo_1a07717b.png"
                  alt="MRF-QR"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </span>
            ) : (
              <MrfQrBrandLogo size={30} variant="gold" />
            )}
            <span>
              MRF<span className={isLightLanding ? 'text-[#966B1D]' : 'text-[#D7B46A]'}>-QR</span>
            </span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav
            className={`hidden md:flex items-center gap-7 text-sm font-medium ${
              isLightLanding ? 'text-slate-600' : 'text-[#A8B3C7]'
            }`}
          >
            {activeArea === 'admin' ? (
              <button
                type="button"
                onClick={goHome}
                className="whitespace-nowrap shrink-0 hover:text-[#D9AE57] transition-colors cursor-pointer py-1"
              >
                {locale === 'ar' ? 'العودة للموقع' : 'Back to Site'}
              </button>
            ) : isLanding ? (
              <>
                <button
                  type="button"
                  onClick={() => scrollToSection('capabilities-section')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {t.navFeatures}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works-section')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'كيف يعمل' : 'How it works'}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('pricing-section')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {t.navPricing}
                </button>
                <button
                  type="button"
                  onClick={() => openPublicBio('mrfcorb')}
                  className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1 ${
                    isLightLanding ? 'hover:text-[#8A5D12]' : 'hover:text-[#F0D58A]'
                  }`}
                >
                  {locale === 'ar' ? 'عرض حي' : 'Live demo'}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={goHome}
                className={`whitespace-nowrap shrink-0 font-semibold transition-colors cursor-pointer py-1 ${
                  isLightLanding ? 'text-[#8A5D12] hover:text-[#0B1221]' : 'text-[#D9AE57]'
                }`}
              >
                {t.navDashboard}
              </button>
            )}
          </nav>

          {/* Zone 3: Theme Switcher, Language Switch, PWA Install & Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <PWAInstallButton locale={locale} isLight={isLightLanding} />

            {isPublicHomeOrInfo && (
              <div
                role="group"
                aria-label={locale === 'ar' ? 'اختر مظهر الصفحة الرئيسية' : 'Choose homepage theme'}
                className={`inline-flex items-center p-0.5 rounded-[10px] border shrink-0 ${
                  isLightLanding
                    ? 'bg-[#EFECE4] border-[#DFDCD2]'
                    : 'bg-white/[0.04] border-white/[0.1]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleSelectHomeTheme('dark')}
                  aria-pressed={homeColorMode === 'dark'}
                  title={locale === 'ar' ? 'الوضع الداكن (افتراضي)' : 'Dark theme (default)'}
                  className={`inline-flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-[8px] text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    homeColorMode === 'dark'
                      ? 'bg-[#192640] text-[#F0D58A] shadow-xs'
                      : 'text-slate-600 hover:text-[#0B1221]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{locale === 'ar' ? 'داكن' : 'Dark'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectHomeTheme('light')}
                  aria-pressed={homeColorMode === 'light'}
                  title={locale === 'ar' ? 'الوضع الفاتح' : 'Light theme'}
                  className={`inline-flex items-center gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-[8px] text-xs font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                    homeColorMode === 'light'
                      ? 'bg-white text-[#8A5D12] shadow-xs'
                      : 'text-[#A8B3C7] hover:text-white'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden sm:inline">{locale === 'ar' ? 'فاتح' : 'Light'}</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={handleToggleLocale}
              title={t.switchLang}
              aria-label={t.switchLang}
              className={`inline-flex items-center gap-1.5 px-2 sm:px-3 py-2 text-xs font-semibold border rounded-[10px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                isLightLanding
                  ? 'text-[#0B1221] bg-white border-[#DFDCD2] hover:border-[#966B1D]/50'
                  : 'text-[#C5CFDE] bg-white/[0.03] border-white/[0.1] hover:border-white/25 hover:text-white'
              }`}
            >
              <Globe
                className={`w-3.5 h-3.5 shrink-0 ${isLightLanding ? 'text-[#966B1D]' : 'text-[#D7B46A]'}`}
              />
              <span className="hidden sm:inline">{t.switchLang}</span>
              <span className="sm:hidden">{locale === 'ar' ? 'EN' : 'ع'}</span>
            </button>

            {userToken && activeArea === 'app' ? (
              <button
                type="button"
                onClick={handleUserLogout}
                className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-2 text-xs font-semibold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            ) : isPublicHomeOrInfo ? (
              <button
                type="button"
                onClick={() => scrollToSection('auth-section', 'login')}
                className="inline-flex items-center px-2.5 sm:px-4 py-2 text-xs font-bold text-white bg-gradient-to-br from-[#5B8CFF] to-[#3B6FF5] hover:brightness-110 rounded-[10px] shadow-[0_8px_24px_rgba(59,111,245,0.28)] whitespace-nowrap shrink-0 transition-all cursor-pointer"
              >
                <span className="sm:hidden">{locale === 'ar' ? 'دخول' : 'Log in'}</span>
                <span className="hidden sm:inline">{locale === 'ar' ? 'تسجيل الدخول' : 'Sign in'}</span>
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeArea === 'admin' ? (
          restoringSession ? (
            <AppLoadingScreen inline locale={locale} isLight={false} />
          ) : (
            <AdminConsole
              locale={locale}
              adminToken={adminToken}
              onAdminAuthenticated={setAdminToken}
              onAdminLogout={handleAdminLogout}
              onCatalogUpdated={loadCatalog}
            />
          )
        ) : restoringSession && !infoPage ? (
          <AppLoadingScreen inline locale={locale} isLight={isLightLanding} />
        ) : infoPage ? (
          <PublicInfoPage
            page={infoPage}
            locale={locale}
            isDark={isDarkLanding}
            salesSettings={salesSettings}
            onNavigate={navigateTo}
          />
        ) : (
          <LandingAuthView
            locale={locale}
            plans={plans}
            packages={packages}
            landingTheme={landingTheme}
            colorMode={homeColorMode}
            otpConfig={otpConfig}
            onAuthenticated={handleUserAuthenticated}
            onOpenDemo={() => openPublicBio('mrfcorb')}
          />
        )}
      </main>

      {/* Footer */}
      {isPublicHomeOrInfo ? (
        <footer
          className={`border-t px-4 sm:px-6 py-10 transition-colors ${
            isLightLanding
              ? 'border-[#E4E0D6] bg-white text-slate-600'
              : 'border-white/[0.08] bg-[#09111D] text-[#9AA8BE]'
          }`}
        >
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between gap-10">
            <div className="max-w-sm space-y-3">
              <div className="inline-flex items-center gap-2.5">
                <span
                  className={`w-8 h-8 rounded-[9px] overflow-hidden inline-flex items-center justify-center shrink-0 ${
                    isLightLanding
                      ? 'bg-[#0B1221] border border-[#0B1221]/15'
                      : 'bg-[#101A2B] border border-white/10'
                  }`}
                >
                  <img
                    src="/assets/aistudio/logo_1a07717b.png"
                    alt="MRF-QR"
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                </span>
                <span
                  className={`text-lg font-extrabold tracking-tight ${
                    isLightLanding ? 'text-[#0B1221]' : 'text-white'
                  }`}
                  style={{ fontFamily: "'Outfit', 'Tajawal', sans-serif" }}
                >
                  MRF<span className={isLightLanding ? 'text-[#966B1D]' : 'text-[#D7B46A]'}>-QR</span>
                </span>
              </div>
              <p
                className={`text-xs leading-relaxed ${
                  isLightLanding ? 'text-slate-600' : 'text-[#A8B3C7]'
                }`}
              >
                {locale === 'ar'
                  ? 'منصة موحدة لصفحات الروابط الحيوية، البطاقات الرقمية، ورموز QR الديناميكية لملفات PDF.'
                  : 'A unified platform for link-in-bio pages, digital business cards, and dynamic PDF QR codes.'}
              </p>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs pt-1">
                <a
                  href="mailto:mrf.corb@gmail.com"
                  className={`transition-colors ${
                    isLightLanding
                      ? 'text-[#8A5D12] hover:text-[#0B1221]'
                      : 'text-[#F0D58A] hover:text-white'
                  }`}
                  dir="ltr"
                >
                  mrf.corb@gmail.com
                </a>
                <a
                  href={`tel:${contactPhone.tel}`}
                  className={`transition-colors font-mono ${
                    isLightLanding
                      ? 'text-[#8A5D12] hover:text-[#0B1221]'
                      : 'text-[#F0D58A] hover:text-white'
                  }`}
                  dir="ltr"
                >
                  {contactPhone.display}
                </a>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 sm:gap-14 text-xs">
              <div className="space-y-2.5">
                <h2
                  className={`text-xs font-bold ${
                    isLightLanding ? 'text-[#0B1221]' : 'text-[#E8EDF5]'
                  }`}
                >
                  {locale === 'ar' ? 'المنتج' : 'Product'}
                </h2>
                <button
                  type="button"
                  onClick={() => scrollToSection('capabilities-section')}
                  className={`block transition-colors cursor-pointer ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {t.navFeatures}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('how-it-works-section')}
                  className={`block transition-colors cursor-pointer ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'كيف يعمل' : 'How it works'}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('pricing-section')}
                  className={`block transition-colors cursor-pointer ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {t.navPricing}
                </button>
              </div>

              <div className="space-y-2.5">
                <h2
                  className={`text-xs font-bold ${
                    isLightLanding ? 'text-[#0B1221]' : 'text-[#E8EDF5]'
                  }`}
                >
                  {locale === 'ar' ? 'الشركة والقانونية' : 'Company & Legal'}
                </h2>
                <a
                  href="/about"
                  onClick={(e) => handleInternalAnchorClick(e, '/about')}
                  className={`block transition-colors ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'عن المنصة' : 'About'}
                </a>
                <a
                  href="/contact"
                  onClick={(e) => handleInternalAnchorClick(e, '/contact')}
                  className={`block transition-colors ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'تواصل معنا' : 'Contact'}
                </a>
                <a
                  href="/terms"
                  onClick={(e) => handleInternalAnchorClick(e, '/terms')}
                  className={`block transition-colors ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'الشروط والأحكام' : 'Terms of Service'}
                </a>
                <a
                  href="/privacy"
                  onClick={(e) => handleInternalAnchorClick(e, '/privacy')}
                  className={`block transition-colors ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'سياسة الخصوصية' : 'Privacy Policy'}
                </a>
              </div>

              <div className="space-y-2.5">
                <h2
                  className={`text-xs font-bold ${
                    isLightLanding ? 'text-[#0B1221]' : 'text-[#E8EDF5]'
                  }`}
                >
                  {locale === 'ar' ? 'اكتشف والحساب' : 'Explore & Account'}
                </h2>
                <a
                  href="/@mrfcorb"
                  onClick={(e) => handleInternalAnchorClick(e, '/@mrfcorb')}
                  className={`block transition-colors ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'مثال حي (@mrfcorb)' : 'Live demo (@mrfcorb)'}
                </a>
                <button
                  type="button"
                  onClick={() => scrollToSection('auth-section', 'login')}
                  className={`block transition-colors cursor-pointer ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'تسجيل الدخول' : 'Log in'}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('auth-section', 'register')}
                  className={`block transition-colors cursor-pointer ${
                    isLightLanding ? 'hover:text-[#0B1221]' : 'hover:text-white'
                  }`}
                >
                  {locale === 'ar' ? 'إنشاء حساب' : 'Create account'}
                </button>
              </div>
            </div>
          </div>
          <div
            className={`max-w-7xl mx-auto mt-8 pt-6 border-t flex flex-wrap items-center justify-between gap-3 text-[11px] ${
              isLightLanding
                ? 'border-[#ECEAE3] text-slate-500'
                : 'border-white/[0.06] text-[#7D8BA1]'
            }`}
          >
            <span>© {new Date().getFullYear()} MRF-QR</span>
            <span>
              {locale === 'ar'
                ? 'المسح مجاني دائماً · تحديث بدون إعادة طباعة'
                : 'Free scanning always · Update without reprinting'}
            </span>
          </div>
        </footer>
      ) : (
        <footer className="border-t border-[#DFDCD2] bg-[#0B1221] text-slate-400 px-4 sm:px-6 py-6">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2.5">
              <MrfQrBrandLogo size={24} variant="gold" />
              <span className="font-bold text-[#F5F2EB] tracking-tight">MRF-QR</span>
            </div>
            <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-4">
              <a
                href="/about"
                onClick={(e) => handleInternalAnchorClick(e, '/about')}
                className="hover:text-[#F5F2EB] transition-colors"
              >
                {locale === 'ar' ? 'عن المنصة' : 'About'}
              </a>
              <a
                href="/contact"
                onClick={(e) => handleInternalAnchorClick(e, '/contact')}
                className="hover:text-[#F5F2EB] transition-colors"
              >
                {locale === 'ar' ? 'تواصل معنا' : 'Contact'}
              </a>
              <a
                href="/terms"
                onClick={(e) => handleInternalAnchorClick(e, '/terms')}
                className="hover:text-[#F5F2EB] transition-colors"
              >
                {locale === 'ar' ? 'الشروط' : 'Terms'}
              </a>
              <a
                href="/privacy"
                onClick={(e) => handleInternalAnchorClick(e, '/privacy')}
                className="hover:text-[#F5F2EB] transition-colors"
              >
                {locale === 'ar' ? 'الخصوصية' : 'Privacy'}
              </a>
              <a href="mailto:mrf.corb@gmail.com" className="text-[#D9AE57] hover:underline" dir="ltr">
                mrf.corb@gmail.com
              </a>
              <a href={`tel:${contactPhone.tel}`} className="text-[#D9AE57] hover:underline" dir="ltr">
                {contactPhone.display}
              </a>
            </nav>
          </div>
        </footer>
      )}
      <OfflineIndicator locale={locale} />
      {splashMounted && (
        <AppLoadingScreen
          locale={locale}
          isLight={isLightLanding}
          exiting={splashExiting}
        />
      )}
    </div>
  );
}
