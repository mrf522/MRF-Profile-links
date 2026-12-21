import { motion, useReducedMotion } from 'motion/react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Box,
  FileText,
  KeyRound,
  Link2,
  QrCode,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import type {
  CreditTransactionItem,
  LocaleCode,
  PdfDocumentItem,
  SerialOrderRequestItem,
  UserSummary,
} from '../types';
import { formatPrice } from '../lib/currency';

interface DashboardOverviewProps {
  locale: LocaleCode;
  summary: UserSummary;
  documents: PdfDocumentItem[];
  transactions: CreditTransactionItem[];
  serialOrders: SerialOrderRequestItem[];
  hasActivatedSerial: boolean;
  isExpiredWithoutActiveSub: boolean;
  totalScans: number;
  activePlanName: string;
  onNavigate: (tab: 'qr_studio' | 'bio_hub' | 'bio_share' | 'bio_analytics' | 'documents' | 'upload' | 'serial' | 'billing' | 'ledger' | 'security') => void;
  onOpenPoster: (doc: PdfDocumentItem) => void;
}

const DOC_BADGE_COLORS = [
  { bg: 'bg-[#0090E7]', shadow: 'shadow-[0_6px_16px_rgba(0,144,231,0.3)]' },
  { bg: 'bg-[#00D25B]', shadow: 'shadow-[0_6px_16px_rgba(0,210,91,0.28)]' },
  { bg: 'bg-[#8F5FE8]', shadow: 'shadow-[0_6px_16px_rgba(143,95,232,0.3)]' },
  { bg: 'bg-[#FC424A]', shadow: 'shadow-[0_6px_16px_rgba(252,66,74,0.28)]' },
  { bg: 'bg-[#FFAB00]', shadow: 'shadow-[0_6px_16px_rgba(255,171,0,0.28)]' },
];

export function DashboardOverview({
  locale,
  summary,
  documents,
  transactions,
  serialOrders,
  hasActivatedSerial,
  isExpiredWithoutActiveSub,
  totalScans,
  activePlanName,
  onNavigate,
  onOpenPoster,
}: DashboardOverviewProps) {
  const isAr = locale === 'ar';
  const prefersReducedMotion = useReducedMotion();

  const wallet = summary.wallet;
  const subCredits = wallet?.subscriptionCreditsBalance ?? 0;
  const purchasedCredits = wallet?.purchasedCreditsBalance ?? 0;
  const trialCredits = wallet?.trialCreditsBalance ?? 0;
  const consumedCredits = wallet?.lifetimeCreditsConsumed ?? 0;
  const availableCredits = subCredits + purchasedCredits + trialCredits;
  const activeDocsCount = documents.filter((d) => d.status === 'active').length;
  const protectedDocsCount = documents.filter((d) => d.isPasswordProtected).length;

  // Donut chart math (real credit balances)
  const ringRadius = 64;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const donutTotal = Math.max(1, subCredits + purchasedCredits + consumedCredits);
  const subDash = (subCredits / donutTotal) * ringCircumference;
  const purchasedDash = (purchasedCredits / donutTotal) * ringCircumference;
  const consumedDash = (consumedCredits / donutTotal) * ringCircumference;

  const kpiCards = [
    {
      value: availableCredits,
      delta: hasActivatedSerial ? (isAr ? 'متاح' : 'Ready') : isAr ? 'مقفل' : 'Locked',
      positive: hasActivatedSerial && availableCredits > 0,
      label: isAr ? 'إجمالي الأرصدة المتاحة' : 'Total Available Credits',
      action: () => onNavigate(hasActivatedSerial ? 'upload' : 'serial'),
    },
    {
      value: subCredits,
      delta: summary.activeSubscription ? (isAr ? 'نشط' : 'Active') : isAr ? 'غير مفعل' : 'None',
      positive: Boolean(summary.activeSubscription),
      label: isAr ? 'رصيد الاشتراك الشهري' : 'Subscription Credits',
      action: () => onNavigate('billing'),
    },
    {
      value: purchasedCredits,
      delta: purchasedCredits > 0 ? `+${purchasedCredits}` : '0',
      positive: purchasedCredits >= 0,
      label: isAr ? 'الأرصدة المشتراة' : 'Purchased Credits',
      action: () => onNavigate('billing'),
    },
    {
      value: totalScans,
      delta: documents.length > 0 ? `${documents.length} PDF` : '0 PDF',
      positive: totalScans > 0 || documents.length > 0,
      label: isAr ? 'إجمالي مسحات QR' : 'Total QR Scans',
      action: () => onNavigate('documents'),
    },
  ];

  // Combine recent docs or orders cleanly for the bottom table
  const recentRows =
    documents.length > 0
      ? documents.slice(0, 6).map((doc) => ({
          id: `doc-${doc.id}`,
          title: doc.title,
          ref: doc.documentToken.slice(0, 8),
          metric: `${doc.qr?.totalScans ?? 0} ${isAr ? 'مسحة' : 'scans'}`,
          category: `v${doc.versionNumber}`,
          mode: doc.isPasswordProtected ? (isAr ? 'محمي برمز' : 'Password') : isAr ? 'عام' : 'Public',
          date: new Date(doc.updatedAt || doc.createdAt).toLocaleDateString(
            isAr ? 'ar-IQ' : 'en-US',
            { day: '2-digit', month: 'short', year: 'numeric' }
          ),
          status: doc.status === 'active' ? 'active' : 'disabled',
          statusLabel: doc.status === 'active' ? (isAr ? 'نشط' : 'Active') : isAr ? 'متوقف' : 'Disabled',
          onClick: () => (doc.qr ? onOpenPoster(doc) : onNavigate('documents')),
        }))
      : serialOrders.slice(0, 6).map((ord) => ({
          id: `ord-${ord.id}`,
          title: isAr ? ord.itemTitleAr : ord.itemTitleEn,
          ref: ord.orderCode,
          metric: formatPrice(ord.amountCents, ord.currency, locale),
          category: ord.itemType === 'plan' ? (isAr ? 'اشتراك' : 'Plan') : isAr ? 'أرصدة' : 'Credits',
          mode: isAr ? 'طلب سيريال' : 'Serial Order',
          date: new Date(ord.createdAt).toLocaleDateString(isAr ? 'ar-IQ' : 'en-US', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          status:
            ord.status === 'fulfilled'
              ? 'active'
              : ord.status === 'pending'
                ? 'pending'
                : 'disabled',
          statusLabel:
            ord.status === 'fulfilled'
              ? isAr
                ? 'مكتمل'
                : 'Approved'
              : ord.status === 'pending'
                ? isAr
                  ? 'قيد الانتظار'
                  : 'Pending'
                : isAr
                  ? 'ملغي'
                  : 'Cancelled',
          onClick: () => onNavigate('serial'),
        }));

  const recentTx = transactions.slice(0, 2);

  return (
    <div className="space-y-5">
      {/* Row 1: Gradient Welcome / Action Banner (Corona-inspired rose/magenta highlight) */}
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
        className="rounded-xl p-5 flex flex-wrap items-center justify-between gap-4 border border-white/10"
        style={{
          background: !hasActivatedSerial
            ? 'linear-gradient(100deg, #D4145A 0%, #B83167 48%, #73348A 100%)'
            : isExpiredWithoutActiveSub
              ? 'linear-gradient(100deg, #C0264C 0%, #8C234B 55%, #4A1B3E 100%)'
              : 'linear-gradient(100deg, #0E4B68 0%, #0F3457 52%, #192441 100%)',
        }}
      >
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
            {!hasActivatedSerial || isExpiredWithoutActiveSub ? (
              <KeyRound className="w-6 h-6 text-white" />
            ) : (
              <Sparkles className="w-6 h-6 text-[#FFD86F]" />
            )}
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-extrabold text-white leading-snug truncate">
              {!hasActivatedSerial
                ? isAr
                  ? 'فعّل حسابك الآن وابدأ رفع ملفات PDF'
                  : 'Activate your Serial License to unlock PDF QR codes'
                : isExpiredWithoutActiveSub
                  ? isAr
                    ? 'انتهت صلاحية اشتراكك الحالي'
                    : 'Renew your subscription to upload new files'
                  : isAr
                    ? `أهلاً بك، ${summary.profile?.fullName || 'عضو MRF-QR'}`
                    : `Welcome back, ${summary.profile?.fullName || 'MRF-QR Member'}`}
            </h2>
            <p className="text-xs text-white/85 mt-0.5 max-w-2xl">
              {!hasActivatedSerial
                ? isAr
                  ? 'صفحة الروابط Link-in-Bio وبطاقة vCard جاهزة الآن، ويمكنك تفعيل الرقم التسلسلي لإنشاء رموز PDF ديناميكية.'
                  : 'Your Link-in-Bio page and vCard are ready right away — activate a Serial License to host permanent PDF QR codes.'
                : isAr
                  ? 'كل روابطك، بطاقة أعمالك الرقمية، وملفات PDF ورموز QR تحت سيطرتك من لوحة واحدة.'
                  : 'Manage your Link-in-Bio hub, digital vCard, dynamic PDF swaps, and scan analytics from one workspace.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() =>
            onNavigate(
              !hasActivatedSerial || isExpiredWithoutActiveSub ? 'serial' : 'bio_hub'
            )
          }
          className="px-5 py-2.5 rounded-full text-xs font-bold text-white border border-white/55 bg-white/10 hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {!hasActivatedSerial || isExpiredWithoutActiveSub
            ? isAr
              ? 'تفعيل السيريال'
              : 'Activate Serial'
            : isAr
              ? 'تخصيص صفحة الروابط'
              : 'Open Bio Studio'}
        </button>
      </motion.div>

      {/* Row 2: 4-Column KPI Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        {kpiCards.map((card, idx) => (
          <motion.button
            key={card.label}
            type="button"
            onClick={card.action}
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: idx * 0.05, ease: [0.22, 1, 0.36, 1] }}
            className="text-start rounded-xl bg-[#191C24] border border-[#2C2E33] hover:border-[#3D424D] p-5 transition-colors cursor-pointer group"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2 flex-wrap">
                  <span className="text-2xl font-extrabold text-white tabular-nums tracking-tight">
                    {card.value.toLocaleString()}
                  </span>
                  <span
                    className={`text-xs font-bold tabular-nums ${
                      card.positive ? 'text-[#00D25B]' : 'text-[#FC424A]'
                    }`}
                  >
                    {card.delta}
                  </span>
                </div>
                <div className="mt-2 text-xs text-[#6C7293] font-medium truncate">{card.label}</div>
              </div>
              <div
                className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                  card.positive
                    ? 'bg-[#00D25B]/15 text-[#00D25B]'
                    : 'bg-[#FC424A]/15 text-[#FC424A]'
                }`}
              >
                {card.positive ? (
                  <ArrowUpRight className="w-5 h-5" />
                ) : (
                  <ArrowDownLeft className="w-5 h-5" />
                )}
              </div>
            </div>
          </motion.button>
        ))}
      </div>

      {/* Row 3: Credit Allocation Donut + Recent PDF Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left: Donut Chart Card ("Transaction History" inspired) */}
        <div className="lg:col-span-4 rounded-xl bg-[#191C24] border border-[#2C2E33] p-5 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-white">
              {isAr ? 'ملخص الأرصدة' : 'Credit Summary'}
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('ledger')}
              className="text-xs font-medium text-[#6C7293] hover:text-[#0090E7] transition-colors cursor-pointer"
            >
              {isAr ? 'السجل الكامل' : 'View ledger'}
            </button>
          </div>

          <div className="flex items-center justify-center py-2">
            <div className="relative w-44 h-44 flex items-center justify-center">
              <svg className="w-full h-full -rotate-90" viewBox="0 0 160 160">
                <circle
                  cx="80"
                  cy="80"
                  r={ringRadius}
                  fill="none"
                  stroke="#0F1015"
                  strokeWidth="16"
                />
                {subCredits > 0 && (
                  <circle
                    cx="80"
                    cy="80"
                    r={ringRadius}
                    fill="none"
                    stroke="#00D25B"
                    strokeWidth="16"
                    strokeDasharray={`${subDash} ${ringCircumference}`}
                    strokeDashoffset={0}
                  />
                )}
                {purchasedCredits > 0 && (
                  <circle
                    cx="80"
                    cy="80"
                    r={ringRadius}
                    fill="none"
                    stroke="#FFAB00"
                    strokeWidth="16"
                    strokeDasharray={`${purchasedDash} ${ringCircumference}`}
                    strokeDashoffset={-subDash}
                  />
                )}
                {consumedCredits > 0 && (
                  <circle
                    cx="80"
                    cy="80"
                    r={ringRadius}
                    fill="none"
                    stroke="#0090E7"
                    strokeWidth="16"
                    strokeDasharray={`${consumedDash} ${ringCircumference}`}
                    strokeDashoffset={-(subDash + purchasedDash)}
                  />
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-extrabold text-white tabular-nums">
                  {availableCredits}
                </span>
                <span className="text-[11px] text-[#6C7293] mt-0.5">
                  {isAr ? 'رصيد متاح' : 'Available'}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="rounded-lg bg-[#0F1015] border border-[#242731] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#00D25B] shrink-0" />
                  <span className="truncate">
                    {isAr ? 'رصيد الاشتراك' : 'Subscription Balance'}
                  </span>
                </div>
                <div className="text-[11px] text-[#6C7293] mt-0.5 truncate">
                  {activePlanName}
                </div>
              </div>
              <span className="text-sm font-extrabold font-mono text-white tabular-nums shrink-0">
                {subCredits}
              </span>
            </div>

            <div className="rounded-lg bg-[#0F1015] border border-[#242731] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs font-bold text-white">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FFAB00] shrink-0" />
                  <span className="truncate">
                    {isAr ? 'الأرصدة المشتراة والمستخدمة' : 'Purchased / Consumed'}
                  </span>
                </div>
                <div className="text-[11px] text-[#6C7293] mt-0.5 truncate">
                  {recentTx[0]
                    ? recentTx[0].transactionType
                    : isAr
                      ? `مستخدم كلياً: ${consumedCredits}`
                      : `Lifetime used: ${consumedCredits}`}
                </div>
              </div>
              <span className="text-sm font-extrabold font-mono text-white tabular-nums shrink-0">
                {purchasedCredits}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Recent PDF Documents ("Open Projects" inspired) */}
        <div className="lg:col-span-8 rounded-xl bg-[#191C24] border border-[#2C2E33] p-5 flex flex-col">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#2C2E33]">
            <div>
              <h3 className="text-base font-bold text-white">
                {isAr ? 'أحدث المستندات ورموز QR' : 'Recent Documents & QR Codes'}
              </h3>
              <p className="text-[11px] text-[#6C7293] mt-0.5">
                {isAr ? 'محدثة لحظياً من حسابك' : 'Live dynamic PDF routing status'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('documents')}
              className="text-xs font-semibold text-[#6C7293] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {isAr ? 'عرض الكل' : 'View all'}
            </button>
          </div>

          {documents.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-[#0090E7]/15 text-[#0090E7] flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">
                  {isAr ? 'لا توجد ملفات PDF مرفوعة بعد' : 'No PDF documents yet'}
                </p>
                <p className="text-xs text-[#6C7293] max-w-sm">
                  {isAr
                    ? 'ارفع أول مستند PDF للحصول على رابط دائم ورمز QR جاهز للطباعة.'
                    : 'Upload your first PDF to generate a permanent dynamic QR code.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate(hasActivatedSerial ? 'upload' : 'serial')}
                className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-[#051B0E] bg-[#00D25B] hover:bg-[#00B850] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {hasActivatedSerial
                    ? isAr
                      ? 'رفع PDF جديد'
                      : 'Upload PDF'
                    : isAr
                      ? 'تفعيل رقم تسلسلي'
                      : 'Activate Serial'}
                </span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#2C2E33]">
              {documents.slice(0, 5).map((doc, idx) => {
                const badge = DOC_BADGE_COLORS[idx % DOC_BADGE_COLORS.length];
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => (doc.qr ? onOpenPoster(doc) : onNavigate('documents'))}
                    className="w-full py-3.5 flex items-center justify-between gap-4 text-start hover:bg-white/[0.02] px-2 -mx-2 rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-lg ${badge.bg} ${badge.shadow} text-white flex items-center justify-center shrink-0`}
                      >
                        <FileText className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-white truncate">{doc.title}</div>
                        <div className="text-[11px] text-[#6C7293] font-mono truncate mt-0.5" dir="ltr">
                          /d/{doc.documentToken.slice(0, 10)} · v{doc.versionNumber}
                        </div>
                      </div>
                    </div>

                    <div className="text-end shrink-0 space-y-0.5">
                      <div className="text-xs font-semibold text-white tabular-nums">
                        {doc.qr?.totalScans ?? 0} {isAr ? 'مسحة' : 'scans'}
                      </div>
                      <div className="text-[11px] text-[#6C7293] tabular-nums">
                        {new Date(doc.updatedAt || doc.createdAt).toLocaleDateString(
                          isAr ? 'ar-IQ' : 'en-US',
                          { month: 'short', day: 'numeric' }
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Row 4: 3-Column Platform Summary Cards ("Revenue / Sales / Purchase" inspired) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <button
          type="button"
          onClick={() => onNavigate('billing')}
          className="text-start rounded-xl bg-[#191C24] border border-[#2C2E33] hover:border-[#0090E7]/60 p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-semibold text-[#A8B0C2]">
              {isAr ? 'الخطة النشطة' : 'Active Plan'}
            </div>
            <div className="text-2xl font-extrabold text-white truncate">{activePlanName}</div>
            <div className="text-[11px] text-[#6C7293]">
              {summary.activeSubscription?.endsAt
                ? `${isAr ? 'ينتهي' : 'Ends'} ${new Date(summary.activeSubscription.endsAt).toLocaleDateString()}`
                : isAr
                  ? 'اضغط لعرض الباقات'
                  : 'Click to explore plans'}
            </div>
          </div>
          <Box className="w-12 h-12 text-[#0090E7] shrink-0" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('documents')}
          className="text-start rounded-xl bg-[#191C24] border border-[#2C2E33] hover:border-[#FC424A]/60 p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-semibold text-[#A8B0C2]">
              {isAr ? 'المستندات النشطة' : 'Hosted Documents'}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-white tabular-nums">
                {activeDocsCount}
              </span>
              <span className="text-xs font-bold text-[#00D25B] tabular-nums">
                / {documents.length}
              </span>
            </div>
            <div className="text-[11px] text-[#6C7293] tabular-nums">
              {isAr
                ? `${protectedDocsCount} محمي بكلمة مرور`
                : `${protectedDocsCount} password-protected`}
            </div>
          </div>
          <QrCode className="w-12 h-12 text-[#FC424A] shrink-0" strokeWidth={1.6} />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('security')}
          className="text-start rounded-xl bg-[#191C24] border border-[#2C2E33] hover:border-[#00D25B]/60 p-5 flex items-center justify-between gap-4 transition-colors cursor-pointer"
        >
          <div className="min-w-0 space-y-1.5">
            <div className="text-xs font-semibold text-[#A8B0C2]">
              {isAr ? 'أمان الحساب والبصمة' : 'Account & Bio Hub'}
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl font-extrabold text-white">
                {isAr ? 'مؤمّن' : 'Protected'}
              </span>
              <span className="text-xs font-bold text-[#00D25B]">Passkey</span>
            </div>
            <div className="text-[11px] text-[#6C7293]">
              {isAr ? 'إدارة أجهزة Face ID وبصمة اليد' : 'Manage Face ID & passkey devices'}
            </div>
          </div>
          <ShieldCheck className="w-12 h-12 text-[#00D25B] shrink-0" strokeWidth={1.6} />
        </button>
      </div>

      {/* Row 5: Dark Data Table ("Order Status" inspired) */}
      <div className="rounded-xl bg-[#191C24] border border-[#2C2E33] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#2C2E33] flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-white">
            {documents.length > 0
              ? isAr
                ? 'حالة المستندات والرموز'
                : 'Document & QR Status'
              : isAr
                ? 'حالة طلبات السيريال'
                : 'Serial Order Status'}
          </h3>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('bio_hub')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[11px] font-semibold text-[#A8B0C2] hover:text-white bg-[#0F1015] border border-[#2C2E33] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5 text-[#8F5FE8]" />
              <span>{isAr ? 'صفحة الروابط' : 'Bio Hub'}</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[#2C2E33] text-[#6C7293] text-start">
                <th className="py-3.5 px-5 font-semibold text-start whitespace-nowrap">
                  {isAr ? 'العنصر' : 'Name'}
                </th>
                <th className="py-3.5 px-4 font-semibold text-start whitespace-nowrap">
                  {isAr ? 'المرجع' : 'Reference'}
                </th>
                <th className="py-3.5 px-4 font-semibold text-start whitespace-nowrap">
                  {documents.length > 0
                    ? isAr
                      ? 'المسحات'
                      : 'Scans'
                    : isAr
                      ? 'المبلغ'
                      : 'Amount'}
                </th>
                <th className="py-3.5 px-4 font-semibold text-start whitespace-nowrap">
                  {isAr ? 'النوع' : 'Category'}
                </th>
                <th className="py-3.5 px-4 font-semibold text-start whitespace-nowrap">
                  {isAr ? 'الوصول' : 'Access'}
                </th>
                <th className="py-3.5 px-4 font-semibold text-start whitespace-nowrap">
                  {isAr ? 'التاريخ' : 'Updated'}
                </th>
                <th className="py-3.5 px-5 font-semibold text-end whitespace-nowrap">
                  {isAr ? 'الحالة' : 'Status'}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#2C2E33]">
              {recentRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 px-5 text-center text-[#6C7293]">
                    {isAr
                      ? 'لا توجد سجلات حالياً. ابدأ برفع أول ملف PDF أو إنشاء طلب رقم تسلسلي.'
                      : 'No activity yet. Upload your first PDF or request a Serial License to get started.'}
                  </td>
                </tr>
              ) : (
                recentRows.map((row) => (
                  <tr
                    key={row.id}
                    onClick={row.onClick}
                    className="hover:bg-white/[0.025] transition-colors cursor-pointer"
                  >
                    <td className="py-3.5 px-5 font-semibold text-white whitespace-nowrap max-w-[240px] truncate">
                      {row.title}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[#9EA6B8] whitespace-nowrap" dir="ltr">
                      {row.ref}
                    </td>
                    <td className="py-3.5 px-4 font-mono tabular-nums text-white whitespace-nowrap">
                      {row.metric}
                    </td>
                    <td className="py-3.5 px-4 text-[#9EA6B8] whitespace-nowrap">
                      {row.category}
                    </td>
                    <td className="py-3.5 px-4 text-[#9EA6B8] whitespace-nowrap">
                      {row.mode}
                    </td>
                    <td className="py-3.5 px-4 text-[#6C7293] tabular-nums whitespace-nowrap">
                      {row.date}
                    </td>
                    <td className="py-3.5 px-5 text-end whitespace-nowrap">
                      <span
                        className={`inline-block px-2.5 py-1 rounded text-[11px] font-semibold border ${
                          row.status === 'active'
                            ? 'text-[#00D25B] border-[#00D25B]/70 bg-[#00D25B]/10'
                            : row.status === 'pending'
                              ? 'text-[#FFAB00] border-[#FFAB00]/70 bg-[#FFAB00]/10'
                              : 'text-[#FC424A] border-[#FC424A]/70 bg-[#FC424A]/10'
                        }`}
                      >
                        {row.statusLabel}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
