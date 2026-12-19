import {
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  KeyRound,
  Layers,
  Palette,
  QrCode,
  Shield,
  ShoppingBag,
  Users,
} from 'lucide-react';
import type { HostingerStorageStatus, LocaleCode, SalesSettings, SerialOrderRequestItem } from '../types';
import { formatPrice } from '../lib/currency';

interface AdminOverviewData {
  kpis: {
    totalUsers: number;
    activeSubscriptions: number;
    totalDocuments: number;
    totalScans: number;
    unusedSerials: number;
    redeemedSerials: number;
    revenueCents: number;
    revenueByCurrency?: { USD: number; IQD: number };
  };
  hostingerStorage?: HostingerStorageStatus;
  salesSettings: SalesSettings;
  serialOrders: (SerialOrderRequestItem & {
    userEmail: string;
    userFullName: string;
    userPhoneNumber: string | null;
    userBioHandle?: string | null;
  })[];
  plans: { id: number; isActive: boolean }[];
  packages: { id: number; isActive: boolean }[];
  users: {
    id: number;
    email: string;
    fullName: string;
    bioHandle?: string | null;
    bioIsPublished?: boolean;
    status: 'active' | 'suspended';
    hasActivatedSerial: boolean;
    wallet: {
      trialCreditsBalance: number;
      subscriptionCreditsBalance: number;
      purchasedCreditsBalance: number;
    } | null;
    activePlanCode: string | null;
    latestSubscriptionStatus: string;
    docCount: number;
    createdAt: string;
  }[];
  serials: {
    id: number;
    status: 'unused' | 'redeemed' | 'revoked' | 'expired';
  }[];
  auditLogs: {
    id: number;
    actorType: string;
    action: string;
    targetType: string | null;
    targetId: number | null;
    createdAt: string;
  }[];
}

interface AdminOverviewSectionProps {
  locale: LocaleCode;
  overview: AdminOverviewData;
  onNavigate: (tab: 'orders' | 'serials' | 'users' | 'catalog' | 'design' | 'storage') => void;
}

export function AdminOverviewSection({
  locale,
  overview,
  onNavigate,
}: AdminOverviewSectionProps) {
  const isAr = locale === 'ar';
  const { kpis, serialOrders, users, serials, plans, packages, auditLogs, salesSettings } = overview;

  const pendingOrders = serialOrders.filter((o) => o.status === 'pending');
  const pendingUsersCount = users.filter((u) => !u.hasActivatedSerial && u.status === 'active').length;
  const unusedCount = serials.filter((s) => s.status === 'unused').length;
  const redeemedCount = serials.filter((s) => s.status === 'redeemed').length;
  const otherSerialCount = Math.max(0, serials.length - unusedCount - redeemedCount);
  const serialTotal = Math.max(1, unusedCount + redeemedCount + otherSerialCount);

  // Donut chart geometry (r = 52 -> circumference ≈ 326.73)
  const r = 52;
  const circ = 2 * Math.PI * r;
  const unusedLen = (unusedCount / serialTotal) * circ;
  const redeemedLen = (redeemedCount / serialTotal) * circ;
  const otherLen = (otherSerialCount / serialTotal) * circ;

  const usdRevenueCents = kpis.revenueByCurrency?.USD ?? kpis.revenueCents;
  const iqdRevenueCents = kpis.revenueByCurrency?.IQD ?? 0;
  const hasUsd = usdRevenueCents > 0;
  const hasIqd = iqdRevenueCents > 0;
  const revenueFormatted =
    hasIqd && !hasUsd
      ? formatPrice(iqdRevenueCents, 'IQD', locale)
      : formatPrice(usdRevenueCents, 'USD', locale);
  const revenueSub =
    hasUsd && hasIqd
      ? `${formatPrice(iqdRevenueCents, 'IQD', locale)} · ${
          isAr ? `${kpis.activeSubscriptions} اشتراك نشط` : `${kpis.activeSubscriptions} active`
        }`
      : isAr
        ? `${kpis.activeSubscriptions} اشتراك نشط`
        : `${kpis.activeSubscriptions} active subscriptions`;

  const activePlansCount = plans.filter((p) => p.isActive).length;
  const activePkgsCount = packages.filter((p) => p.isActive).length;
  const landingThemeLabel =
    salesSettings.landingTheme === 'classic_light'
      ? isAr
        ? 'الكلاسيكي الفاتح'
        : 'Classic Light'
      : isAr
        ? 'أوبسيديان الذهبي'
        : 'Obsidian Gold';

  const recentOrders = serialOrders.slice(0, 4);
  const recentLogs = auditLogs.slice(0, 4);
  const recentUsers = users.slice(0, 6);

  return (
    <div className="space-y-5">
      {/* 1. Welcome / Action Banner */}
      <div
        className="rounded-xl px-5 sm:px-6 py-4 sm:py-5 flex flex-wrap items-center justify-between gap-4 border border-white/10"
        style={{
          backgroundImage:
            pendingOrders.length > 0
              ? 'linear-gradient(120deg, #b6235b 0%, #d4325f 52%, #e04c71 100%)'
              : 'linear-gradient(120deg, #0d5444 0%, #0a7a5c 52%, #00a859 100%)',
        }}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
            {pendingOrders.length > 0 ? (
              <ShoppingBag className="w-5 h-5 text-white" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-white" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-white leading-snug">
              {pendingOrders.length > 0
                ? isAr
                  ? `لديك ${pendingOrders.length} طلب شراء بانتظار المراجعة والتفعيل`
                  : `${pendingOrders.length} pending order(s) waiting for review`
                : isAr
                  ? 'المنصة تعمل بكفاءة — لا توجد طلبات معلّقة'
                  : 'All clear — no pending customer orders'}
            </h2>
            <p className="text-xs text-white/85 mt-0.5 tabular-nums">
              {isAr
                ? `${kpis.totalUsers} حساب مسجّل · ${kpis.activeSubscriptions} اشتراك نشط · ${kpis.totalDocuments} مستند PDF`
                : `${kpis.totalUsers} accounts · ${kpis.activeSubscriptions} active subscriptions · ${kpis.totalDocuments} hosted PDFs`}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate(pendingOrders.length > 0 ? 'orders' : 'serials')}
          className="px-4 py-2 rounded-full border border-white/70 text-white text-xs font-bold hover:bg-white hover:text-[#0F1015] transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {pendingOrders.length > 0
            ? isAr
              ? 'مراجعة الطلبات الآن'
              : 'Review Orders'
            : isAr
              ? 'توليد أرقام تسلسلية'
              : 'Generate Serials'}
        </button>
      </div>

      {/* 2. 4-Column Executive KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            label: isAr ? 'إجمالي الإيرادات' : 'Total Revenue',
            value: revenueFormatted,
            sub: revenueSub,
            badge: isAr ? 'مدفوع' : 'Live',
            positive: true,
            onClick: () => onNavigate('orders'),
          },
          {
            label: isAr ? 'الحسابات المسجّلة' : 'Registered Users',
            value: String(kpis.totalUsers),
            sub:
              pendingUsersCount > 0
                ? isAr
                  ? `${pendingUsersCount} بانتظار التفعيل`
                  : `${pendingUsersCount} pending activation`
                : isAr
                  ? 'جميع الحسابات مفعّلة'
                  : 'All accounts active',
            badge: pendingUsersCount > 0 ? `${pendingUsersCount} pending` : 'Active',
            positive: pendingUsersCount === 0,
            onClick: () => onNavigate('users'),
          },
          {
            label: isAr ? 'إجمالي المسحات (QR)' : 'Total QR Scans',
            value: kpis.totalScans.toLocaleString('en-US'),
            sub: isAr
              ? `${kpis.totalDocuments} ملف PDF مستضاف`
              : `${kpis.totalDocuments} hosted PDF docs`,
            badge: isAr ? 'تفاعلي' : 'Dynamic',
            positive: true,
            onClick: () => onNavigate('users'),
          },
          {
            label: isAr ? 'الأرقام التسلسلية المتاحة' : 'Unused Serials',
            value: String(kpis.unusedSerials),
            sub: isAr
              ? `${kpis.redeemedSerials} مفعّل ومستخدم`
              : `${kpis.redeemedSerials} redeemed licenses`,
            badge: kpis.unusedSerials > 0 ? (isAr ? 'متوفر' : 'Stocked') : isAr ? 'منخفض' : 'Low',
            positive: kpis.unusedSerials > 0,
            onClick: () => onNavigate('serials'),
          },
        ].map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="text-start bg-[#191C24] border border-[#2C2E33] hover:border-[#3d424d] rounded-xl p-5 transition-colors cursor-pointer group"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-bold text-white font-mono tabular-nums tracking-tight">
                    {card.value}
                  </span>
                  <span
                    className={`text-xs font-semibold tabular-nums ${
                      card.positive ? 'text-[#00D25B]' : 'text-[#FC424A]'
                    }`}
                  >
                    {card.badge}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-medium text-[#9EA6B8] truncate">{card.label}</p>
                <p className="mt-0.5 text-xs text-[#6C7293] truncate tabular-nums">{card.sub}</p>
              </div>
              <span
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                  card.positive
                    ? 'bg-[#00D25B]/12 text-[#00D25B]'
                    : 'bg-[#FC424A]/12 text-[#FC424A]'
                }`}
              >
                {card.positive ? (
                  <ArrowUpRight className="w-4 h-4" />
                ) : (
                  <ArrowDownRight className="w-4 h-4" />
                )}
              </span>
            </div>
          </button>
        ))}
      </div>

      {/* 3. Donut Chart (Serial Inventory) + Recent Orders / Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Serial Inventory Donut */}
        <div className="xl:col-span-5 bg-[#191C24] border border-[#2C2E33] rounded-xl p-5 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-white">
              {isAr ? 'توزيع الأرقام التسلسلية' : 'Serial License Inventory'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('serials')}
              className="text-xs font-medium text-[#0090E7] hover:text-[#38a8ff] cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'إدارة السيريالات' : 'Manage'}
            </button>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg viewBox="0 0 132 132" className="w-full h-full -rotate-90">
                <circle
                  cx="66"
                  cy="66"
                  r={r}
                  fill="none"
                  stroke="#0F1015"
                  strokeWidth="16"
                />
                {unusedCount > 0 && (
                  <circle
                    cx="66"
                    cy="66"
                    r={r}
                    fill="none"
                    stroke="#00D25B"
                    strokeWidth="16"
                    strokeDasharray={`${unusedLen} ${circ}`}
                    strokeDashoffset={0}
                  />
                )}
                {redeemedCount > 0 && (
                  <circle
                    cx="66"
                    cy="66"
                    r={r}
                    fill="none"
                    stroke="#0090E7"
                    strokeWidth="16"
                    strokeDasharray={`${redeemedLen} ${circ}`}
                    strokeDashoffset={-unusedLen}
                  />
                )}
                {otherSerialCount > 0 && (
                  <circle
                    cx="66"
                    cy="66"
                    r={r}
                    fill="none"
                    stroke="#FC424A"
                    strokeWidth="16"
                    strokeDasharray={`${otherLen} ${circ}`}
                    strokeDashoffset={-(unusedLen + redeemedLen)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-bold text-white font-mono tabular-nums">
                  {serials.length}
                </span>
                <span className="text-[11px] text-[#6C7293]">
                  {isAr ? 'إجمالي الأكواد' : 'Total Codes'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="bg-[#0F1015] border border-[#2C2E33] rounded-lg px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#00D25B] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {isAr ? 'جاهزة للاستخدام' : 'Unused & Available'}
                  </div>
                  <div className="text-[11px] text-[#6C7293]">
                    {isAr ? 'بانتظار التفعيل من العملاء' : 'Ready for customer redemption'}
                  </div>
                </div>
              </div>
              <span className="text-sm font-bold text-white font-mono tabular-nums shrink-0">
                {unusedCount}
              </span>
            </div>

            <div className="bg-[#0F1015] border border-[#2C2E33] rounded-lg px-4 py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0090E7] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    {isAr ? 'مستخدمة ومفعّلة' : 'Redeemed Licenses'}
                  </div>
                  <div className="text-[11px] text-[#6C7293]">
                    {isAr
                      ? `${otherSerialCount} ملغي أو منتهي الصلاحية`
                      : `${otherSerialCount} revoked or expired`}
                  </div>
                </div>
              </div>
              <span className="text-sm font-bold text-white font-mono tabular-nums shrink-0">
                {redeemedCount}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Recent Orders & Audit Activity */}
        <div className="xl:col-span-7 bg-[#191C24] border border-[#2C2E33] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#2C2E33]">
            <h3 className="text-base font-bold text-white">
              {recentOrders.length > 0
                ? isAr
                  ? 'أحدث طلبات الشراء'
                  : 'Recent Purchase Orders'
                : isAr
                  ? 'أحدث نشاطات النظام'
                  : 'Recent Admin Activity'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate(recentOrders.length > 0 ? 'orders' : 'storage')}
              className="text-xs font-medium text-[#6C7293] hover:text-white cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'عرض الكل' : 'View all'}
            </button>
          </div>

          <div className="divide-y divide-[#2C2E33] flex-1">
            {recentOrders.length > 0 ? (
              recentOrders.map((ord) => {
                const isPending = ord.status === 'pending';
                const isDone = ord.status === 'fulfilled';
                const iconBg = isPending
                  ? '#FFAB00'
                  : isDone
                    ? '#00D25B'
                    : '#FC424A';
                return (
                  <div
                    key={ord.id}
                    className="py-3.5 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: iconBg }}
                      >
                        <ShoppingBag className="w-4 h-4 text-[#0B1221]" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white truncate">
                          {isAr ? ord.itemTitleAr : ord.itemTitleEn}
                        </div>
                        <div className="text-xs text-[#6C7293] truncate">
                          {ord.userFullName || ord.userEmail} ·{' '}
                          <span className="font-mono" dir="ltr">
                            {ord.orderCode}
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="text-xs font-bold text-white font-mono tabular-nums">
                        {formatPrice(ord.amountCents, ord.currency, locale)}
                      </div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 text-[10px] font-semibold rounded border ${
                          isPending
                            ? 'border-[#FFAB00]/60 text-[#FFAB00]'
                            : isDone
                              ? 'border-[#00D25B]/60 text-[#00D25B]'
                              : 'border-[#FC424A]/60 text-[#FC424A]'
                        }`}
                      >
                        {isPending
                          ? isAr
                            ? 'قيد الانتظار'
                            : 'Pending'
                          : isDone
                            ? isAr
                              ? 'مكتمل'
                              : 'Fulfilled'
                            : isAr
                              ? 'ملغي'
                              : 'Cancelled'}
                      </span>
                    </div>
                  </div>
                );
              })
            ) : recentLogs.length > 0 ? (
              recentLogs.map((log, idx) => {
                const bgColors = ['#0090E7', '#00D25B', '#8F5FE8', '#FFAB00'];
                return (
                  <div key={log.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                        style={{ backgroundColor: bgColors[idx % bgColors.length] }}
                      >
                        <Shield className="w-4 h-4 text-white" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-white font-mono truncate">
                          {log.action}
                        </div>
                        <div className="text-xs text-[#6C7293] truncate">
                          {log.actorType}
                          {log.targetType ? ` · ${log.targetType}#${log.targetId ?? ''}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-[#6C7293] shrink-0">
                      {new Date(log.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                );
              })
            ) : (
              <div className="py-12 text-center text-xs text-[#6C7293]">
                {isAr ? 'لا توجد نشاطات حديثة بعد.' : 'No recent orders or activity yet.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 4. 3-Column Platform Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('catalog')}
          className="text-start bg-[#191C24] border border-[#2C2E33] hover:border-[#3d424d] rounded-xl p-5 flex items-center justify-between gap-4 cursor-pointer transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#9EA6B8]">
              {isAr ? 'الخطط والباقات النشطة' : 'Active Plans & Packs'}
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white font-mono tabular-nums">
                {activePlansCount + activePkgsCount}
              </span>
              <span className="text-xs font-semibold text-[#00D25B] tabular-nums">
                {activePlansCount} / {activePkgsCount}
              </span>
            </div>
            <div className="mt-1 text-xs text-[#6C7293]">
              {isAr
                ? `${activePlansCount} باقة اشتراك · ${activePkgsCount} حزمة رصيد`
                : `${activePlansCount} subscriptions · ${activePkgsCount} credit packs`}
            </div>
          </div>
          <Layers className="w-10 h-10 text-[#0090E7] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('storage')}
          className="text-start bg-[#191C24] border border-[#2C2E33] hover:border-[#3d424d] rounded-xl p-5 flex items-center justify-between gap-4 cursor-pointer transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#9EA6B8]">
              {isAr ? 'حالة تخزين الملفات' : 'Media & PDF Storage'}
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-white">
                {overview.hostingerStorage?.enabled ? 'External' : 'Server'}
              </span>
              <span className="text-xs font-semibold text-[#00D25B]">
                {isAr ? 'جاهز' : 'Online'}
              </span>
            </div>
            <div className="mt-1 text-xs text-[#6C7293] tabular-nums">
              {isAr
                ? `${kpis.totalDocuments} ملف PDF محفوظ`
                : `${kpis.totalDocuments} PDFs currently stored`}
            </div>
          </div>
          <Database className="w-10 h-10 text-[#00D25B] shrink-0" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('design')}
          className="text-start bg-[#191C24] border border-[#2C2E33] hover:border-[#3d424d] rounded-xl p-5 flex items-center justify-between gap-4 cursor-pointer transition-colors"
        >
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#9EA6B8]">
              {isAr ? 'تصميم الصفحة الرئيسية' : 'Landing Page Design'}
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-xl font-bold text-white truncate">
                {landingThemeLabel}
              </span>
            </div>
            <div className="mt-1 text-xs text-[#6C7293]">
              {isAr ? 'انقر للتبديل بين القالبين فوراً' : 'Click to switch active theme'}
            </div>
          </div>
          <Palette className="w-10 h-10 text-[#D9AE57] shrink-0" />
        </button>
      </div>

      {/* 5. Recent Users Status Table */}
      <div className="bg-[#191C24] border border-[#2C2E33] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2C2E33] flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">
            {isAr ? 'أحدث الحسابات المسجّلة' : 'Recent Customer Accounts'}
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('users')}
            className="text-xs font-semibold text-[#00D25B] hover:text-[#2ee57d] cursor-pointer whitespace-nowrap"
          >
            {isAr ? 'إدارة جميع المستخدمين' : 'Manage all users'}
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[#2C2E33] text-[#6C7293]">
                <th className="px-5 py-3 text-start font-semibold">
                  {isAr ? 'المستخدم' : 'Customer'}
                </th>
                <th className="px-4 py-3 text-start font-semibold">
                  {isAr ? 'الباقة' : 'Plan'}
                </th>
                <th className="px-4 py-3 text-start font-semibold">
                  {isAr ? 'الرصيد المتاح' : 'Credits'}
                </th>
                <th className="px-4 py-3 text-start font-semibold">
                  {isAr ? 'الملفات' : 'PDFs'}
                </th>
                <th className="px-4 py-3 text-start font-semibold">
                  {isAr ? 'تاريخ الانضمام' : 'Joined'}
                </th>
                <th className="px-5 py-3 text-end font-semibold">
                  {isAr ? 'الحالة' : 'Status'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2C2E33]">
              {recentUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-[#6C7293]">
                    {isAr ? 'لا يوجد مستخدمون مسجّلون بعد.' : 'No registered accounts yet.'}
                  </td>
                </tr>
              ) : (
                recentUsers.map((u) => {
                  const totalCredits = u.wallet
                    ? u.wallet.trialCreditsBalance +
                      u.wallet.subscriptionCreditsBalance +
                      u.wallet.purchasedCreditsBalance
                    : 0;
                  const initials = (u.fullName || u.email || 'U')
                    .trim()
                    .split(/\s+/)
                    .slice(0, 2)
                    .map((s) => s[0]?.toUpperCase() || '')
                    .join('');
                  const isSuspended = u.status === 'suspended';
                  const isPending = !isSuspended && !u.hasActivatedSerial;
                  return (
                    <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-[#2A3038] border border-[#3d424d] text-[#D9AE57] font-bold text-[11px] flex items-center justify-center shrink-0">
                            {initials}
                          </span>
                          <div className="min-w-0">
                            <div className="font-semibold text-white truncate max-w-[180px]">
                              {u.fullName || '—'}
                            </div>
                            <div className="text-[11px] text-[#6C7293] font-mono truncate max-w-[200px]" dir="ltr">
                              {u.email}
                            </div>
                            {u.bioHandle && (
                              <a
                                href={`/@${u.bioHandle}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                dir="ltr"
                                className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-mono font-semibold text-[#0090E7] hover:text-[#38a8ff] hover:underline"
                              >
                                <span>@{u.bioHandle}</span>
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[#C5CFDE] font-mono">
                        {u.activePlanCode || '—'}
                      </td>
                      <td className="px-4 py-3.5 text-white font-mono font-semibold tabular-nums">
                        {totalCredits}
                      </td>
                      <td className="px-4 py-3.5 text-[#C5CFDE] font-mono tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <FileText className="w-3.5 h-3.5 text-[#6C7293]" />
                          {u.docCount}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-[#9EA6B8] font-mono tabular-nums whitespace-nowrap">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="px-5 py-3.5 text-end whitespace-nowrap">
                        <span
                          className={`inline-block px-2.5 py-1 text-[11px] font-semibold rounded border ${
                            isSuspended
                              ? 'border-[#FC424A]/65 text-[#FC424A]'
                              : isPending
                                ? 'border-[#FFAB00]/65 text-[#FFAB00]'
                                : 'border-[#00D25B]/65 text-[#00D25B]'
                          }`}
                        >
                          {isSuspended
                            ? isAr
                              ? 'موقوف'
                              : 'Suspended'
                            : isPending
                              ? isAr
                                ? 'بانتظار التفعيل'
                                : 'Pending'
                              : isAr
                                ? 'نشط'
                                : 'Active'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quick Action Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            label: isAr ? 'توليد دفعة سيريالات' : 'Generate Serial Batch',
            icon: KeyRound,
            color: '#00D25B',
            onClick: () => onNavigate('serials'),
          },
          {
            label: isAr ? 'مراجعة طلبات الواتساب' : 'WhatsApp & Orders',
            icon: QrCode,
            color: '#0090E7',
            onClick: () => onNavigate('orders'),
          },
          {
            label: isAr ? 'إدارة الحسابات والصلاحيات' : 'Manage Accounts',
            icon: Users,
            color: '#8F5FE8',
            onClick: () => onNavigate('users'),
          },
        ].map((action) => {
          const Icon = action.icon;
          return (
            <button
              key={action.label}
              type="button"
              onClick={action.onClick}
              className="bg-[#191C24] border border-[#2C2E33] hover:border-[#3d424d] rounded-xl px-4 py-3.5 flex items-center gap-3 cursor-pointer transition-colors"
            >
              <span
                className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                style={{ backgroundColor: `${action.color}20`, color: action.color }}
              >
                <Icon className="w-4 h-4" />
              </span>
              <span className="text-xs font-semibold text-white truncate">{action.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
