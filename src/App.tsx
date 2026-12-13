import { useCallback, useEffect, useState } from 'react';
import { Globe, LogOut } from 'lucide-react';
import type {
  CreditPackage,
  LocaleCode,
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

function isAdminPath(pathname: string): boolean {
  return /^\/admin(\/|$)/i.test(pathname);
}

function parsePublicBioHandle(pathname: string): string | null {
  const matchAt = pathname.match(/^\/@([a-zA-Z0-9_-]{2,40})\/?$/);
  if (matchAt) return matchAt[1].toLowerCase();
  const matchU = pathname.match(/^\/u\/([a-zA-Z0-9_-]{2,40})\/?$/i);
  if (matchU) return matchU[1].toLowerCase();
  return null;
}

export default function App() {
  // Arabic ('ar', RTL) is the default language; persisted per user in DB + UI cookie
  const [locale, setLocale] = useState<LocaleCode>(() => {
    const match = document.cookie.match(/(?:^|; )mrfqr_locale=(ar|en)/);
    return match ? (match[1] as LocaleCode) : 'ar';
  });

  // Auth tokens kept strictly in React memory (never localStorage/sessionStorage)
  const [userToken, setUserToken] = useState<string | null>(null);
  const [userSummary, setUserSummary] = useState<UserSummary | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);

  // Admin portal is hidden from customers and accessible strictly via /admin
  const [activeArea, setActiveArea] = useState<'app' | 'admin'>(() =>
    isAdminPath(window.location.pathname) ? 'admin' : 'app'
  );
  const [publicBioHandle, setPublicBioHandle] = useState<string | null>(() =>
    parsePublicBioHandle(window.location.pathname)
  );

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
  });

  useEffect(() => {
    const handlePopState = () => {
      setActiveArea(isAdminPath(window.location.pathname) ? 'admin' : 'app');
      setPublicBioHandle(parsePublicBioHandle(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const goHome = useCallback(() => {
    if (isAdminPath(window.location.pathname) || parsePublicBioHandle(window.location.pathname)) {
      window.history.pushState({}, '', '/');
    }
    setActiveArea('app');
    setPublicBioHandle(null);
  }, []);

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
      }>('/api/catalog');
      setPlans(Array.isArray(res?.plans) ? res.plans : []);
      setPackages(Array.isArray(res?.packages) ? res.packages : []);
      if (res?.salesSettings) {
        setSalesSettings(res.salesSettings);
      }
    } catch {
      // Keep safe empty arrays when catalog endpoint is temporarily unavailable
    }
  }, []);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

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

  const handleUserLogout = async () => {
    if (userToken) {
      try {
        await apiRequest('/api/auth/logout', { method: 'POST', token: userToken });
      } catch {
        // ignore
      }
    }
    setUserToken(null);
    setUserSummary(null);
  };

  const handleRefreshSummary = useCallback((next?: UserSummary) => {
    if (next) {
      setUserSummary(next);
    }
  }, []);

  const scrollToSection = (id: string) => {
    goHome();
    window.setTimeout(() => {
      const el = document.getElementById(id);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const t = getCopy(locale);

  if (publicBioHandle) {
    return (
      <PublicBioPage
        handle={publicBioHandle}
        locale={locale}
        onToggleLocale={handleToggleLocale}
        onBackHome={goHome}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F4F3EF] text-slate-900">
      {/* Executive Obsidian Navy Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="h-16 shrink-0 bg-[#0B1221] border-b border-[#1E2C47] px-4 sm:px-6 text-[#F5F2EB]">
        <div className="max-w-7xl mx-auto h-full flex items-center justify-between gap-8">
          {/* Zone 1: Brand Emblem & Wordmark (single line) */}
          <button
            type="button"
            onClick={goHome}
            className="inline-flex items-center gap-2.5 text-base font-bold tracking-tight text-[#F5F2EB] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9AE57] rounded-md"
          >
            <MrfQrBrandLogo size={30} variant="gold" />
            <span>{t.brand}</span>
          </button>

          {/* Zone 2: Clean Single-Line Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            {activeArea === 'admin' ? (
              <button
                type="button"
                onClick={goHome}
                className="whitespace-nowrap shrink-0 hover:text-[#D9AE57] transition-colors cursor-pointer py-1"
              >
                {locale === 'ar' ? 'العودة للموقع' : 'Back to Site'}
              </button>
            ) : !userToken ? (
              <>
                <button
                  type="button"
                  onClick={() => scrollToSection('capabilities-section')}
                  className="whitespace-nowrap shrink-0 hover:text-[#D9AE57] transition-colors cursor-pointer py-1"
                >
                  {t.navFeatures}
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSection('pricing-section')}
                  className="whitespace-nowrap shrink-0 hover:text-[#D9AE57] transition-colors cursor-pointer py-1"
                >
                  {t.navPricing}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={goHome}
                className="whitespace-nowrap shrink-0 text-[#D9AE57] font-semibold transition-colors cursor-pointer py-1"
              >
                {t.navDashboard}
              </button>
            )}
          </nav>

          {/* Zone 3: Language Switch & Account Action */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleLocale}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#131E35] border border-[#263759] hover:border-[#C69749] hover:text-white rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#D9AE57]" />
              <span>{t.switchLang}</span>
            </button>

            {userToken && activeArea === 'app' ? (
              <button
                type="button"
                onClick={handleUserLogout}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.signOut}</span>
              </button>
            ) : !userToken && activeArea === 'app' ? (
              <button
                type="button"
                onClick={() => scrollToSection('auth-section')}
                className="hidden sm:inline-flex items-center px-4 py-1.5 text-xs font-semibold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {t.signIn}
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {activeArea === 'admin' ? (
          <AdminConsole
            locale={locale}
            adminToken={adminToken}
            onAdminAuthenticated={setAdminToken}
            onAdminLogout={() => setAdminToken(null)}
            onCatalogUpdated={loadCatalog}
          />
        ) : userToken && userSummary ? (
          <UserDashboard
            locale={locale}
            token={userToken}
            summary={userSummary}
            plans={plans}
            packages={packages}
            salesSettings={salesSettings}
            onRefreshSummary={handleRefreshSummary}
          />
        ) : (
          <LandingAuthView
            locale={locale}
            plans={plans}
            packages={packages}
            onAuthenticated={handleUserAuthenticated}
          />
        )}
      </main>

      {/* Quiet Institutional Footer */}
      <footer className="border-t border-[#DFDCD2] bg-[#0B1221] text-slate-400 px-4 sm:px-6 py-6">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2.5">
            <MrfQrBrandLogo size={24} variant="gold" />
            <span className="font-bold text-[#F5F2EB] tracking-tight">MRF-QR</span>
          </div>
          <span>
            {locale === 'ar'
              ? 'البنية المؤسسية لإدارة مستندات PDF ورموز QR الديناميكية الدائمة'
              : 'Enterprise Platform for Permanent Dynamic PDF-to-QR Document Routing'}
          </span>
        </div>
      </footer>
    </div>
  );
}
