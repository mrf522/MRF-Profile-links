import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import {
  Activity,
  BarChart3,
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Fingerprint,
  Globe,
  KeyRound,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Pause,
  Play,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  Sliders,
  Trash2,
  Upload,
  UserSquare2,
  X,
} from 'lucide-react';
import type {
  AnalyticsRange,
  CreditPackage,
  CreditTransactionItem,
  LocaleCode,
  OrderItem,
  PdfDocumentItem,
  QrAnalyticsData,
  SalesSettings,
  SerialActivationItem,
  SerialOrderRequestItem,
  SubscriptionPlan,
  UserSummary,
} from '../types';
import { getCopy } from '../i18n/translations';
import { apiRequest, ApiError } from '../lib/api';
import { formatPrice } from '../lib/currency';
import { buildTelegramUrl, buildWhatsAppUrl } from '../lib/whatsapp';
import { downloadCsvFile } from '../lib/csvExport';
import { QrPreviewImage } from './QrPreviewSvg';
import { BioBuilderStudio } from './BioBuilderStudio';
import { PasskeySecurityPanel } from './PasskeySecurityPanel';
import { AnalyticsTrendChart } from './AnalyticsTrendChart';
import { QrPosterStudioModal } from './QrPosterStudioModal';
import { DashboardOverview } from './DashboardOverview';
import {
  EmptyDocsArtwork,
  MrfQrBrandLogo,
  PdfToQrEmblem,
  SerialLicenseEmblem,
} from './BrandEmblems';

type DashboardTab =
  | 'overview'
  | 'qr_studio'
  | 'bio_hub'
  | 'bio_share'
  | 'bio_analytics'
  | 'documents'
  | 'upload'
  | 'billing'
  | 'serial'
  | 'ledger'
  | 'security';

interface UserDashboardProps {
  locale: LocaleCode;
  token: string;
  summary: UserSummary;
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  salesSettings: SalesSettings;
  onRefreshSummary: (next?: UserSummary) => void;
  onToggleLocale?: () => void;
  onLogout?: () => void;
  onGoHome?: () => void;
}

export function UserDashboard({
  locale,
  token,
  summary,
  plans,
  packages,
  salesSettings,
  onRefreshSummary,
  onToggleLocale,
  onLogout,
  onGoHome,
}: UserDashboardProps) {
  const t = getCopy(locale);
  const [tab, setTab] = useState<DashboardTab>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [docSearch, setDocSearch] = useState('');
  const [documents, setDocuments] = useState<PdfDocumentItem[]>([]);
  const [transactions, setTransactions] = useState<CreditTransactionItem[]>([]);
  const [activations, setActivations] = useState<SerialActivationItem[]>([]);
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [serialOrders, setSerialOrders] = useState<SerialOrderRequestItem[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedDocId, setCopiedDocId] = useState<number | null>(null);

  // Upload studio state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadPassword, setUploadPassword] = useState('');
  const [uploading, setUploading] = useState(false);

  // Replace PDF modal
  const [replaceTarget, setReplaceTarget] = useState<PdfDocumentItem | null>(null);
  const [replaceFile, setReplaceFile] = useState<File | null>(null);
  const [replacing, setReplacing] = useState(false);

  // QR & Password settings modal
  const [settingsTarget, setSettingsTarget] = useState<PdfDocumentItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editFg, setEditFg] = useState('#1E293B');
  const [editBg, setEditBg] = useState('#FFFFFF');
  const [editEcc, setEditEcc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [editPassword, setEditPassword] = useState('');
  const [removePassword, setRemovePassword] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Analytics modal
  const [analyticsTarget, setAnalyticsTarget] = useState<PdfDocumentItem | null>(null);
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30d');
  const [analyticsData, setAnalyticsData] = useState<QrAnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Branded QR Poster Studio modal
  const [posterTarget, setPosterTarget] = useState<PdfDocumentItem | null>(null);

  // Serial purchase request & redemption
  const [selectedOrderTarget, setSelectedOrderTarget] = useState<string>('');
  const [orderNote, setOrderNote] = useState('');
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [serialInput, setSerialInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  useEffect(() => {
    const prevBg = document.body.style.backgroundColor;
    const prevColor = document.body.style.color;
    document.body.style.backgroundColor = '#000000';
    document.body.style.color = '#e6ebf2';
    return () => {
      document.body.style.backgroundColor = prevBg;
      document.body.style.color = prevColor;
    };
  }, []);

  useEffect(() => {
    if (!selectedOrderTarget) {
      if (plans.length > 0) {
        setSelectedOrderTarget(`plan:${plans[0].id}`);
      } else if (packages.length > 0) {
        setSelectedOrderTarget(`pkg:${packages[0].id}`);
      }
    }
  }, [plans, packages, selectedOrderTarget]);

  const loadData = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const [docsRes, walletRes, serialOrdersRes] = await Promise.all([
        apiRequest<{ documents: PdfDocumentItem[] }>('/api/pdfs', { token }),
        apiRequest<
          UserSummary & {
            transactions: CreditTransactionItem[];
            activations: SerialActivationItem[];
            orders: OrderItem[];
          }
        >('/api/wallet', { token }),
        apiRequest<{ orders: SerialOrderRequestItem[] }>('/api/serial-orders/mine', { token }),
      ]);
      setDocuments(Array.isArray(docsRes?.documents) ? docsRes.documents : []);
      setTransactions(Array.isArray(walletRes?.transactions) ? walletRes.transactions : []);
      setActivations(Array.isArray(walletRes?.activations) ? walletRes.activations : []);
      setOrders(Array.isArray(walletRes?.orders) ? walletRes.orders : []);
      setSerialOrders(Array.isArray(serialOrdersRes?.orders) ? serialOrdersRes.orders : []);
      onRefreshSummary(walletRes);
    } catch (err) {
      if (err instanceof ApiError) {
        setFeedback({ type: 'err', text: err.message });
      }
    } finally {
      setLoadingDocs(false);
    }
  }, [token, onRefreshSummary]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const totalScans = useMemo(
    () => documents.reduce((acc, d) => acc + (d.qr?.totalScans ?? 0), 0),
    [documents]
  );

  const hasActivatedSerial = Boolean(summary.hasActivatedSerial);
  const isExpiredWithoutActiveSub =
    !summary.activeSubscription && summary.latestSubscription?.status === 'expired';

  const handleCopyUrl = async (doc: PdfDocumentItem) => {
    if (!doc.qr) return;
    try {
      await navigator.clipboard.writeText(doc.qr.publicUrl);
      setCopiedDocId(doc.id);
      window.setTimeout(() => setCopiedDocId(null), 1600);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleDownloadQr = async (doc: PdfDocumentItem, format: 'svg' | 'png') => {
    try {
      const res = await fetch(`/api/pdfs/${doc.id}/qr?format=${format}&download=1`, {
        headers: token && token !== 'cookie' ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mrfqr-${doc.documentToken}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setFeedback({
        type: 'err',
        text: locale === 'ar' ? 'تعذر تحميل رمز QR' : 'Unable to download QR image',
      });
    }
  };

  const handleDropPdf = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setUploadFile(dropped);
    }
  };

  const handleUploadSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!uploadFile) return;
    setFeedback(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', uploadFile);
      if (uploadTitle.trim()) fd.append('title', uploadTitle.trim());
      if (uploadPassword.trim()) fd.append('accessPassword', uploadPassword.trim());

      await apiRequest('/api/pdfs', {
        method: 'POST',
        token,
        formData: fd,
      });

      setUploadFile(null);
      setUploadTitle('');
      setUploadPassword('');
      setFeedback({
        type: 'ok',
        text:
          locale === 'ar'
            ? 'تم رفع الملف وإنشاء رمز QR الدائم بنجاح.'
            : 'PDF uploaded and permanent Dynamic QR Code created.',
      });
      await loadData();
      setTab('documents');
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Upload failed',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleReplaceSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!replaceTarget || !replaceFile) return;
    setReplacing(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('file', replaceFile);
      await apiRequest(`/api/pdfs/${replaceTarget.id}/replace`, {
        method: 'POST',
        token,
        formData: fd,
      });
      setReplaceTarget(null);
      setReplaceFile(null);
      setFeedback({
        type: 'ok',
        text:
          locale === 'ar'
            ? 'تم تحديث ملف PDF بنجاح مع بقاء رابط QR كما هو.'
            : 'PDF file replaced while preserving the exact same QR URL.',
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Replace failed',
      });
    } finally {
      setReplacing(false);
    }
  };

  const openSettingsModal = (doc: PdfDocumentItem) => {
    setSettingsTarget(doc);
    setEditTitle(doc.title);
    setEditFg(doc.qr?.foregroundHex || '#1E293B');
    setEditBg(doc.qr?.backgroundHex || '#FFFFFF');
    setEditEcc(doc.qr?.errorCorrection || 'M');
    setEditPassword('');
    setRemovePassword(false);
  };

  const handleSaveSettings = async (e: FormEvent) => {
    e.preventDefault();
    if (!settingsTarget) return;
    setSavingSettings(true);
    try {
      await apiRequest(`/api/pdfs/${settingsTarget.id}`, {
        method: 'PATCH',
        token,
        body: {
          title: editTitle,
          foregroundHex: editFg,
          backgroundHex: editBg,
          errorCorrection: editEcc,
          accessPassword: editPassword.trim() || undefined,
          removePassword,
        },
      });
      setSettingsTarget(null);
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to save settings',
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const handleToggleStatus = async (doc: PdfDocumentItem) => {
    const nextStatus = doc.status === 'active' ? 'disabled_by_user' : 'active';
    try {
      await apiRequest(`/api/pdfs/${doc.id}`, {
        method: 'PATCH',
        token,
        body: { status: nextStatus },
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Status update failed',
      });
    }
  };

  const handleDeleteDoc = async (doc: PdfDocumentItem) => {
    try {
      await apiRequest(`/api/pdfs/${doc.id}`, {
        method: 'DELETE',
        token,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Delete failed',
      });
    }
  };

  const fetchPdfAnalytics = async (doc: PdfDocumentItem, range: AnalyticsRange) => {
    setLoadingAnalytics(true);
    try {
      const data = await apiRequest<QrAnalyticsData>(
        `/api/pdfs/${doc.id}/analytics?range=${range}`,
        { token }
      );
      setAnalyticsData(data);
    } catch {
      setAnalyticsData({
        range,
        totalScans: 0,
        uniqueVisitors: 0,
        devices: {},
        osCounts: {},
        browserCounts: {},
        refererCounts: {},
        timeSeries: [],
        peakHours: [],
        recentEvents: [],
      });
    } finally {
      setLoadingAnalytics(false);
    }
  };

  const openAnalytics = async (doc: PdfDocumentItem) => {
    setAnalyticsTarget(doc);
    setAnalyticsData(null);
    await fetchPdfAnalytics(doc, analyticsRange);
  };

  const handlePdfRangeChange = async (nextRange: AnalyticsRange) => {
    setAnalyticsRange(nextRange);
    if (analyticsTarget) {
      await fetchPdfAnalytics(analyticsTarget, nextRange);
    }
  };

  const handleExportPdfCsv = () => {
    if (!analyticsTarget || !analyticsData) return;
    const rows = (analyticsData.timeSeries || []).map((pt) => [pt.date, pt.scans]);
    downloadCsvFile(
      `mrfqr-pdf-${analyticsTarget.documentToken}-${analyticsRange}`,
      ['Date (UTC)', 'Scans'],
      rows
    );
  };

  const parsedSelectedTarget = useMemo(() => {
    const [kind, idStr] = selectedOrderTarget.split(':');
    const numericId = Number(idStr);
    if (kind === 'pkg') {
      const pkg = packages.find((p) => p.id === numericId) || null;
      return pkg
        ? {
            itemType: 'credit_package' as const,
            itemId: pkg.id,
            titleAr: pkg.nameAr,
            titleEn: pkg.nameEn,
            priceCents: pkg.priceCents,
            currency: pkg.currency,
          }
        : null;
    }
    const plan = plans.find((p) => p.id === numericId) || plans[0] || null;
    return plan
      ? {
          itemType: 'plan' as const,
          itemId: plan.id,
          titleAr: plan.nameAr,
          titleEn: plan.nameEn,
          priceCents: plan.priceCents,
          currency: plan.currency,
        }
      : null;
  }, [selectedOrderTarget, plans, packages]);

  const selectCatalogItemAndGoToSerial = (
    itemType: 'plan' | 'credit_package',
    itemId: number
  ) => {
    setSelectedOrderTarget(itemType === 'plan' ? `plan:${itemId}` : `pkg:${itemId}`);
    setTab('serial');
  };

  const handleCreateSerialOrder = async (e: FormEvent) => {
    e.preventDefault();
    if (!parsedSelectedTarget) return;
    setSubmittingOrder(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ order: SerialOrderRequestItem }>('/api/serial-orders', {
        method: 'POST',
        token,
        body: {
          itemType: parsedSelectedTarget.itemType,
          itemId: parsedSelectedTarget.itemId,
          note: orderNote.trim(),
        },
      });
      setOrderNote('');
      setFeedback({
        type: 'ok',
        text:
          locale === 'ar'
            ? `تم تسجيل طلبك رقم ${res.order.orderCode} بنجاح. يمكنك متابعة الشراء عبر واتساب لتسريع التفعيل.`
            : `Serial request ${res.order.orderCode} submitted. You can message us on WhatsApp to expedite activation.`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Order request failed',
      });
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleRedeemSerial = async (e: FormEvent) => {
    e.preventDefault();
    setRedeeming(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        grantedCredits: number;
        grantedSubscriptionId: number | null;
      }>('/api/serials/redeem', {
        method: 'POST',
        token,
        body: { code: serialInput },
      });
      setSerialInput('');
      setFeedback({
        type: 'ok',
        text:
          locale === 'ar'
            ? `تم تفعيل الرقم التسلسلي بنجاح (+${res.grantedCredits} رصيد).`
            : `Serial number activated successfully (+${res.grantedCredits} credits).`,
      });
      await loadData();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Serial redemption failed',
      });
    } finally {
      setRedeeming(false);
    }
  };

  const latestPendingOrder = useMemo(
    () => serialOrders.find((o) => o.status === 'pending') || null,
    [serialOrders]
  );

  const whatsappContactUrl = useMemo(() => {
    const itemTitle = parsedSelectedTarget
      ? locale === 'ar'
        ? parsedSelectedTarget.titleAr
        : parsedSelectedTarget.titleEn
      : 'MRF-QR Plan';
    const itemPrice = parsedSelectedTarget
      ? formatPrice(parsedSelectedTarget.priceCents, parsedSelectedTarget.currency, locale)
      : '';
    const customerName = summary.profile?.fullName || summary.user?.email || '';
    const customerEmail = summary.user?.email || '';
    const customerPhone = summary.profile?.phoneNumber || '';
    const lines =
      locale === 'ar'
        ? [
            'مرحباً، أرغب بشراء وتفعيل رقم تسلسلي (Serial Number) لمنصة MRF-QR:',
            `الباقة المختارة: ${itemTitle} (${itemPrice})`,
            latestPendingOrder ? `رقم الطلب: ${latestPendingOrder.orderCode}` : '',
            `الاسم: ${customerName}`,
            `البريد الإلكتروني: ${customerEmail}`,
            customerPhone ? `الموبايل: ${customerPhone}` : '',
          ]
        : [
            'Hello, I would like to purchase a Serial Number for MRF-QR:',
            `Selected Plan: ${itemTitle} (${itemPrice})`,
            latestPendingOrder ? `Order Ref: ${latestPendingOrder.orderCode}` : '',
            `Name: ${customerName}`,
            `Email: ${customerEmail}`,
            customerPhone ? `Mobile: ${customerPhone}` : '',
          ];
    return buildWhatsAppUrl(salesSettings.whatsappNumber || '07729298910', lines.filter(Boolean).join('\n'));
  }, [parsedSelectedTarget, locale, summary, latestPendingOrder, salesSettings.whatsappNumber]);

  const telegramContactUrl = useMemo(
    () => buildTelegramUrl(salesSettings.telegramHandle || ''),
    [salesSettings.telegramHandle]
  );

  const wallet = summary.wallet;

  const navGroups = [
    {
      heading: locale === 'ar' ? 'التنقل' : 'Navigation',
      items: [
        {
          id: 'overview' as DashboardTab,
          label: locale === 'ar' ? 'لوحة المتابعة' : 'Dashboard',
          icon: LayoutDashboard,
          color: 'text-[#8F5FE8]',
          ring: 'bg-[#8F5FE8]/15',
        },
        {
          id: 'documents' as DashboardTab,
          label: t.tabDocuments,
          icon: FileText,
          color: 'text-[#0090E7]',
          ring: 'bg-[#0090E7]/15',
        },
        {
          id: 'upload' as DashboardTab,
          label: t.tabUpload,
          icon: Upload,
          color: 'text-[#00D25B]',
          ring: 'bg-[#00D25B]/15',
        },
        {
          id: 'qr_studio' as DashboardTab,
          label: locale === 'ar' ? 'إنشاء رمز QR' : 'Create QR Code',
          icon: QrCode,
          color: 'text-[#D9AE57]',
          ring: 'bg-[#D9AE57]/15',
        },
        {
          id: 'bio_hub' as DashboardTab,
          label: t.tabBioHub,
          icon: Link2,
          color: 'text-[#FFAB00]',
          ring: 'bg-[#FFAB00]/15',
        },
        {
          id: 'bio_share' as DashboardTab,
          label: t.tabBioShare,
          icon: UserSquare2,
          color: 'text-[#00D25B]',
          ring: 'bg-[#00D25B]/15',
        },
        {
          id: 'bio_analytics' as DashboardTab,
          label: t.tabBioAnalytics,
          icon: Activity,
          color: 'text-[#FC424A]',
          ring: 'bg-[#FC424A]/15',
        },
      ],
    },
    {
      heading: locale === 'ar' ? 'الحساب والأمان' : 'Account',
      items: [
        {
          id: 'serial' as DashboardTab,
          label: t.tabSerial,
          icon: KeyRound,
          color: 'text-[#FFAB00]',
          ring: 'bg-[#FFAB00]/15',
        },
        {
          id: 'billing' as DashboardTab,
          label: t.tabBilling,
          icon: CreditCard,
          color: 'text-[#0090E7]',
          ring: 'bg-[#0090E7]/15',
        },
        {
          id: 'ledger' as DashboardTab,
          label: t.tabLedger,
          icon: BarChart3,
          color: 'text-[#8F5FE8]',
          ring: 'bg-[#8F5FE8]/15',
        },
        {
          id: 'security' as DashboardTab,
          label: locale === 'ar' ? 'الأمان والبصمة' : 'Passkeys & Security',
          icon: Fingerprint,
          color: 'text-[#00D25B]',
          ring: 'bg-[#00D25B]/15',
        },
      ],
    },
  ];

  const activePlanName = summary.activeSubscription
    ? locale === 'ar'
      ? summary.activeSubscription.plan.nameAr
      : summary.activeSubscription.plan.nameEn
    : isExpiredWithoutActiveSub
    ? t.subExpired
    : t.subNone;

  const userDisplayName = summary.profile?.fullName || summary.user?.email || 'MRF Member';
  const userInitials = userDisplayName
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('') || 'M';

  const filteredDocuments = docSearch.trim()
    ? documents.filter(
        (d) =>
          d.title.toLowerCase().includes(docSearch.trim().toLowerCase()) ||
          d.documentToken.toLowerCase().includes(docSearch.trim().toLowerCase())
      )
    : documents;

  const handleSelectTab = (next: DashboardTab) => {
    setTab(next);
    setMobileNavOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-[#191C24] text-[#9EA6B8] select-none">
      {/* Brand Wordmark */}
      <div className="h-[68px] px-5 flex items-center justify-between border-b border-[#2C2E33] shrink-0">
        <button
          type="button"
          onClick={() => {
            setTab('overview');
            onGoHome?.();
          }}
          className="inline-flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
          style={{ fontFamily: "'Outfit', 'Tajawal', sans-serif" }}
        >
          <MrfQrBrandLogo size={28} variant="gold" />
          <span className="text-lg font-extrabold tracking-[0.14em] text-white">
            MRF<span className="text-[#D9AE57]">-QR</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-[#9EA6B8] hover:text-white hover:bg-[#2A3038] cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* User Profile Tile */}
      <div className="px-4 py-4 border-b border-[#2C2E33]/70 shrink-0">
        <div className="flex items-center gap-3">
          <div className="relative shrink-0">
            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#D9AE57] to-[#966B1D] text-[#0B1221] font-extrabold text-sm flex items-center justify-center">
              {userInitials}
            </div>
            <span className="absolute -bottom-0.5 -end-0.5 w-3 h-3 rounded-full bg-[#00D25B] border-2 border-[#191C24]" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">{userDisplayName}</div>
            <div className="text-[11px] text-[#6C7293] truncate">{activePlanName}</div>
          </div>
        </div>
      </div>

      {/* Grouped Navigation */}
      <div className="flex-1 overflow-y-auto py-4 px-2 space-y-5">
        {navGroups.map((group) => (
          <div key={group.heading} className="space-y-1">
            <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6C7293]">
              {group.heading}
            </div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectTab(item.id)}
                  className={`relative w-full flex items-center gap-3 px-3 py-2 text-[13px] font-medium transition-colors cursor-pointer whitespace-nowrap rounded-e-full rounded-s-md ${
                    active
                      ? 'bg-[#0F1015] text-white font-semibold'
                      : 'text-[#8D94A5] hover:bg-[#0F1015]/60 hover:text-white'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute start-0 top-1.5 bottom-1.5 w-[3px] rounded-full bg-[#0090E7]"
                    />
                  )}
                  <span
                    className={`w-8 h-8 rounded-full ${item.ring} ${item.color} flex items-center justify-center shrink-0`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* Compact Wallet Summary Footer */}
      <div className="p-4 border-t border-[#2C2E33] bg-[#141720] space-y-2 text-xs shrink-0">
        <div className="flex items-center justify-between text-[#6C7293]">
          <span>{t.subscriptionCredits}</span>
          <span className="font-mono font-bold tabular-nums text-[#00D25B]">
            {wallet?.subscriptionCreditsBalance ?? 0}
          </span>
        </div>
        <div className="flex items-center justify-between text-[#6C7293]">
          <span>{t.purchasedCredits}</span>
          <span className="font-mono font-bold tabular-nums text-[#FFAB00]">
            {wallet?.purchasedCreditsBalance ?? 0}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mrf-dash-dark min-h-screen flex bg-[#000000] text-[#E6EBF2]">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 border-e border-[#2C2E33] sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-[264px] max-w-[85vw] h-full border-e border-[#2C2E33] shadow-2xl">
            {renderSidebarContent()}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Sticky Topbar */}
        <header className="h-[68px] shrink-0 sticky top-0 z-30 bg-[#191C24] border-b border-[#2C2E33] px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 flex-1 min-w-0 max-w-lg">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 rounded-lg text-[#9EA6B8] hover:text-white hover:bg-[#2A3038] cursor-pointer shrink-0"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="relative flex-1 max-w-md hidden sm:block">
              <Search className="w-4 h-4 text-[#6C7293] absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={docSearch}
                onChange={(e) => {
                  setDocSearch(e.target.value);
                  if (tab !== 'documents' && e.target.value.trim()) {
                    setTab('documents');
                  }
                }}
                placeholder={
                  locale === 'ar' ? 'ابحث في المستندات أو الرموز...' : 'Search documents or tokens...'
                }
                className="w-full ps-9 pe-3 py-2 text-xs rounded-lg bg-[#0F1015] border border-[#2C2E33] text-white placeholder-[#6C7293] focus:outline-none focus:border-[#0090E7]"
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => handleSelectTab(hasActivatedSerial ? 'upload' : 'serial')}
              className="inline-flex items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs font-bold text-[#051B0E] bg-[#00D25B] hover:bg-[#00B850] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden sm:inline">
                {hasActivatedSerial
                  ? locale === 'ar'
                    ? 'رفع PDF جديد'
                    : 'Upload New PDF'
                  : locale === 'ar'
                    ? 'تفعيل سيريال'
                    : 'Activate Serial'}
              </span>
            </button>

            {onToggleLocale && (
              <button
                type="button"
                onClick={onToggleLocale}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#C5CFDE] bg-[#0F1015] border border-[#2C2E33] hover:border-[#3D424D] hover:text-white rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Globe className="w-3.5 h-3.5 text-[#D9AE57]" />
                <span className="hidden md:inline">{t.switchLang}</span>
              </button>
            )}

            <div className="hidden md:flex items-center gap-2 ps-2 border-s border-[#2C2E33]">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#D9AE57] to-[#966B1D] text-[#0B1221] font-extrabold text-xs flex items-center justify-center shrink-0">
                {userInitials}
              </div>
              <span className="text-xs font-semibold text-white max-w-[120px] truncate">
                {userDisplayName}
              </span>
            </div>

            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                title={t.signOut}
                className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-[#FC424A] bg-[#FC424A]/10 border border-[#FC424A]/30 hover:bg-[#FC424A]/20 rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t.signOut}</span>
              </button>
            )}
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 p-4 sm:p-6 space-y-5 max-w-[1480px] w-full mx-auto">
          {feedback && (
            <div
              className={`rounded-xl px-4 py-3 text-xs border flex items-center justify-between gap-3 ${
                feedback.type === 'ok'
                  ? 'bg-[#00D25B]/10 border-[#00D25B]/40 text-[#2EE57D]'
                  : 'bg-[#FC424A]/10 border-[#FC424A]/40 text-[#FF6B72]'
              }`}
            >
              <span>{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                className="p-0.5 opacity-80 hover:opacity-100 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* TAB: OVERVIEW HOME (Corona-inspired Obsidian Dashboard) */}
          {tab === 'overview' && (
            <DashboardOverview
              locale={locale}
              summary={summary}
              documents={documents}
              transactions={transactions}
              serialOrders={serialOrders}
              hasActivatedSerial={hasActivatedSerial}
              isExpiredWithoutActiveSub={isExpiredWithoutActiveSub}
              totalScans={totalScans}
              activePlanName={activePlanName}
              onNavigate={handleSelectTab}
              onOpenPoster={(doc) => setPosterTarget(doc)}
            />
          )}

          {/* Scoped Dark Theme Wrapper for all existing functional tabs */}
          <div className={tab === 'overview' ? 'hidden' : 'mrf-dash-workspace space-y-5'}>
            {!hasActivatedSerial && !tab.startsWith('bio_') && tab !== 'qr_studio' && (
              <div className="bg-[#191C24] text-[#F5F2EB] border border-[#FFAB00]/50 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <SerialLicenseEmblem />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-[#FFBC33]">
                      {t.serialRequiredBannerTitle}
                    </div>
                    <p className="mt-1 text-xs text-[#9EA6B8] leading-relaxed max-w-2xl">
                      {t.serialRequiredBannerBody}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setTab('serial')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0B1221] bg-[#FFAB00] hover:bg-[#FFB726] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>{t.goToSerialBtn}</span>
                </button>
              </div>
            )}

            {isExpiredWithoutActiveSub && !tab.startsWith('bio_') && tab !== 'qr_studio' && (
              <div className="bg-[#FC424A]/10 border border-[#FC424A]/40 rounded-xl p-4 sm:p-5 text-[#FF6B72]">
                <div className="text-sm font-bold">{t.expiredBannerTitle}</div>
                <p className="mt-1 text-xs text-[#FFA8AC] leading-relaxed">{t.expiredBannerBody}</p>
              </div>
            )}

            {/* BIO & QR STUDIO TABS */}
            {(tab === 'bio_hub' ||
              tab === 'bio_share' ||
              tab === 'qr_studio' ||
              tab === 'bio_analytics') && (
              <BioBuilderStudio mode={tab} locale={locale} token={token} />
            )}

          {/* TAB 1: Documents & Dynamic QR Codes */}
          {tab === 'documents' && (
            <section className="space-y-4">
              {loadingDocs ? (
                <div className="bg-white border border-[#DFDCD2] rounded-xl p-10 text-center text-xs text-slate-500">
                  {locale === 'ar' ? 'جارٍ تحميل المستندات...' : 'Loading documents...'}
                </div>
              ) : documents.length === 0 ? (
                <div className="bg-white border border-[#DFDCD2] rounded-xl p-10 sm:p-12 text-center">
                  <EmptyDocsArtwork />
                  <h3 className="mt-4 text-base font-bold text-[#0B1221]">{t.noDocsTitle}</h3>
                  <p className="mt-2 text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                    {hasActivatedSerial ? t.noDocsBody : t.serialRequiredBannerBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab(hasActivatedSerial ? 'upload' : 'serial')}
                    className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {hasActivatedSerial ? (
                      <>
                        <Upload className="w-3.5 h-3.5 text-[#D9AE57]" />
                        <span>{t.tabUpload}</span>
                      </>
                    ) : (
                      <>
                        <KeyRound className="w-3.5 h-3.5 text-[#D9AE57]" />
                        <span>{t.goToSerialBtn}</span>
                      </>
                    )}
                  </button>
                </div>
              ) : filteredDocuments.length === 0 ? (
                <div className="bg-white border border-[#DFDCD2] rounded-xl p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-slate-600">
                    {locale === 'ar' ? 'لا توجد مستندات مطابقة للبحث.' : 'No documents match your search.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setDocSearch('')}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#DFDCD2] text-slate-700 hover:bg-[#F8F7F4] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{locale === 'ar' ? 'مسح البحث' : 'Clear search'}</span>
                  </button>
                </div>
              ) : (
                filteredDocuments.map((doc) => (
                  <div
                    key={doc.id}
                    className="bg-white border border-[#DFDCD2] rounded-xl p-5 flex flex-col xl:flex-row xl:items-center justify-between gap-5"
                  >
                    <div className="flex flex-col sm:flex-row items-start gap-4 min-w-0">
                      {doc.qr && (
                        <div className="p-2.5 bg-[#F8F7F4] border border-[#DFDCD2] rounded-lg shrink-0">
                          <QrPreviewImage
                            url={doc.qr.publicUrl}
                            foregroundHex={doc.qr.foregroundHex}
                            backgroundHex={doc.qr.backgroundHex}
                            errorCorrection={doc.qr.errorCorrection}
                            title={doc.title}
                            size={100}
                          />
                        </div>
                      )}

                      <div className="min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <h3 className="text-base font-bold text-[#0B1221] truncate">
                            {doc.title}
                          </h3>
                          <span className="text-slate-300">·</span>
                          <span
                            className={
                              doc.status === 'active'
                                ? 'font-semibold text-emerald-700'
                                : 'font-semibold text-slate-500'
                            }
                          >
                            {doc.status === 'active' ? t.activeLabel : t.disabledLabel}
                          </span>
                          {doc.isPasswordProtected && (
                            <>
                              <span className="text-slate-300">·</span>
                              <span className="inline-flex items-center gap-1 text-slate-600">
                                <Lock className="w-3 h-3 text-[#966B1D]" /> {t.protectedLabel}
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                          <span>{doc.originalFilename}</span>
                          <span>·</span>
                          <span>{(doc.fileSizeBytes / 1024).toFixed(1)} KB</span>
                          <span>·</span>
                          <span>
                            {t.versionLabel}
                            {doc.versionNumber}
                          </span>
                          <span>·</span>
                          <span className="font-semibold text-[#0B1221]">
                            {doc.qr?.totalScans ?? 0} {t.scansLabel}
                          </span>
                        </div>

                        {doc.qr && (
                          <div className="pt-0.5 flex flex-wrap items-center gap-2" dir="ltr">
                            <code className="text-xs bg-[#F8F7F4] border border-[#DFDCD2] px-2.5 py-1 rounded-lg text-slate-700 truncate max-w-sm">
                              {doc.qr.publicUrl}
                            </code>
                            <button
                              type="button"
                              onClick={() => handleCopyUrl(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] cursor-pointer whitespace-nowrap"
                            >
                              {copiedDocId === doc.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>{t.copied}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>{t.copyLink}</span>
                                </>
                              )}
                            </button>
                            <a
                              href={doc.qr.publicUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] whitespace-nowrap"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{t.openLink}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action Toolbar */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDownloadQr(doc, 'svg')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5 text-[#D9AE57]" />
                        <span>{t.downloadSvg}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownloadQr(doc, 'png')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-[#ECEAE3] border border-[#DFDCD2] rounded-lg hover:bg-[#E2DFD5] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.downloadPng}</span>
                      </button>
                      {doc.qr ? (
                        <button
                          type="button"
                          onClick={() => setPosterTarget(doc)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#7A5412] bg-[#FBF6EB] border border-[#E7CFA0] rounded-lg hover:bg-[#F5EBD4] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>{locale === 'ar' ? 'ملصق QR' : 'Poster Studio'}</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          setReplaceTarget(doc);
                          setReplaceFile(null);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{t.replacePdf}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAnalytics(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5" />
                        <span>{t.analytics}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openSettingsModal(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Sliders className="w-3.5 h-3.5" />
                        <span>{t.qrSettings}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {doc.status === 'active' ? (
                          <>
                            <Pause className="w-3.5 h-3.5" />
                            <span>{t.disableDoc}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5" />
                            <span>{t.enableDoc}</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(doc)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{t.deleteDoc}</span>
                      </button>
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {/* TAB 2: Upload New PDF */}
          {tab === 'upload' && (
            <section className="bg-white border border-[#DFDCD2] rounded-xl p-6 sm:p-8 max-w-2xl">
              <div className="flex items-start gap-3.5">
                <PdfToQrEmblem />
                <div>
                  <h2 className="text-lg font-bold text-[#0B1221]">{t.uploadTitle}</h2>
                  <p className="mt-1 text-xs text-slate-500">{t.uploadRuleNote}</p>
                </div>
              </div>

              {!hasActivatedSerial ? (
                <div className="mt-6 p-7 bg-[#0B1221] text-[#F5F2EB] border border-[#C69749]/60 rounded-xl text-center space-y-4">
                  <div className="flex justify-center">
                    <SerialLicenseEmblem />
                  </div>
                  <h3 className="text-sm font-bold text-[#D9AE57]">
                    {t.serialRequiredBannerTitle}
                  </h3>
                  <p className="text-xs text-slate-300 max-w-md mx-auto leading-relaxed">
                    {t.serialRequiredBannerBody}
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('serial')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{t.goToSerialBtn}</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleUploadSubmit} className="mt-6 space-y-5">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragActive(true);
                    }}
                    onDragLeave={() => setDragActive(false)}
                    onDrop={handleDropPdf}
                    onClick={() => fileInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
                      dragActive
                        ? 'border-[#C69749] bg-[#FAF6EC]'
                        : 'border-[#D4D0C5] hover:border-[#0B1221] bg-[#F8F7F4]'
                    }`}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,application/pdf"
                      onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                      className="hidden"
                    />
                    <Upload className="w-6 h-6 text-[#966B1D] mx-auto" />
                    {uploadFile ? (
                      <div className="mt-3">
                        <div className="text-sm font-semibold text-[#0B1221]">{uploadFile.name}</div>
                        <div className="mt-1 text-xs font-mono text-[#966B1D] tabular-nums">
                          {(uploadFile.size / 1024).toFixed(1)} KB
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-slate-600">{t.dropzoneHint}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.docTitleLabel}
                    </label>
                    <input
                      type="text"
                      value={uploadTitle}
                      onChange={(e) => setUploadTitle(e.target.value)}
                      placeholder={t.docTitlePlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {t.docPasswordLabel}
                    </label>
                    <input
                      type="password"
                      value={uploadPassword}
                      onChange={(e) => setUploadPassword(e.target.value)}
                      placeholder={t.docPasswordPlaceholder}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={uploading || !uploadFile}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4 text-[#D9AE57]" />
                    <span>{uploading ? t.uploading : t.uploadSubmit}</span>
                  </button>
                </form>
              )}
            </section>
          )}

          {/* TAB 3: Plans & Credit Packages */}
          {tab === 'billing' && (
            <section className="space-y-6">
              <div>
                <h2 className="text-base font-bold text-[#0B1221] mb-3">{t.plansHeading}</h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {plans.map((plan, idx) => {
                    const isFeatured = idx === 1;
                    const planTitle = locale === 'ar' ? plan.nameAr : plan.nameEn;
                    return (
                      <div
                        key={plan.id}
                        className={`rounded-xl p-6 flex flex-col justify-between border ${
                          isFeatured
                            ? 'bg-[#0B1221] text-[#F5F2EB] border-[#C69749]'
                            : 'bg-white text-slate-900 border-[#DFDCD2]'
                        }`}
                      >
                        <div>
                          <div
                            className={`text-base font-bold ${
                              isFeatured ? 'text-[#F8F7F4]' : 'text-[#0B1221]'
                            }`}
                          >
                            {planTitle}
                          </div>
                          <p
                            className={`mt-1 text-xs ${
                              isFeatured ? 'text-slate-300' : 'text-slate-600'
                            }`}
                          >
                            {locale === 'ar' ? plan.descriptionAr : plan.descriptionEn}
                          </p>
                          <div className="mt-4">
                            <div className="flex items-baseline gap-1 font-mono tabular-nums">
                              <span
                                className={`font-bold ${
                                  String(plan.currency || 'USD').toUpperCase() === 'IQD'
                                    ? 'text-2xl'
                                    : 'text-3xl'
                                } ${isFeatured ? 'text-[#D9AE57]' : 'text-[#0B1221]'}`}
                              >
                                {formatPrice(plan.priceCents, plan.currency, locale, {
                                  compact: true,
                                })}
                              </span>
                              <span
                                className={`text-xs ${
                                  isFeatured ? 'text-slate-400' : 'text-slate-500'
                                }`}
                              >
                                {plan.billingInterval === 'annual'
                                  ? locale === 'ar'
                                    ? '/ سنة'
                                    : '/ year'
                                  : plan.billingInterval === 'custom'
                                  ? locale === 'ar'
                                    ? `/ ${plan.durationDays} يوم`
                                    : `/ ${plan.durationDays}d`
                                  : t.perMonth}
                              </span>
                            </div>
                          </div>
                          <div
                            className={`mt-4 pt-3 border-t text-xs space-y-1.5 font-mono tabular-nums ${
                              isFeatured
                                ? 'border-[#1E2C47] text-slate-300'
                                : 'border-[#ECEAE3] text-slate-600'
                            }`}
                          >
                            <div>
                              {plan.creditsPerCycle} {t.creditsUnit} / {plan.durationDays}d
                            </div>
                            <div>
                              {t.maxFileSize}: {plan.maxPdfSizeMb} MB
                            </div>
                          </div>
                        </div>

                        <div className="mt-5">
                          <button
                            type="button"
                            onClick={() => selectCatalogItemAndGoToSerial('plan', plan.id)}
                            className={`w-full py-2.5 px-3 text-xs font-bold rounded-lg cursor-pointer transition-colors ${
                              isFeatured
                                ? 'bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221]'
                                : 'bg-[#0B1221] hover:bg-[#16223B] text-[#F5F2EB]'
                            }`}
                          >
                            {t.subscribeNow}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="bg-white border border-[#DFDCD2] rounded-xl p-6">
                <h2 className="text-base font-bold text-[#0B1221]">{t.packagesHeading}</h2>
                <p className="text-xs text-slate-500 mt-0.5 mb-4">{t.packagesSubnote}</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {packages.map((pkg) => {
                    const pkgTitle = locale === 'ar' ? pkg.nameAr : pkg.nameEn;
                    return (
                      <div
                        key={pkg.id}
                        className="bg-[#F8F7F4] border border-[#DFDCD2] rounded-lg p-4 flex flex-col justify-between"
                      >
                        <div>
                          <div className="text-sm font-bold text-[#0B1221]">{pkgTitle}</div>
                          <div className="mt-2.5 flex items-baseline justify-between font-mono tabular-nums">
                            <span className="text-xl font-bold text-[#0B1221]">
                              +{pkg.creditsAmount} {t.creditsUnit}
                            </span>
                            <div className="text-sm text-[#966B1D] font-bold whitespace-nowrap">
                              {formatPrice(pkg.priceCents, pkg.currency, locale, { compact: true })}
                            </div>
                          </div>
                        </div>
                        <div className="mt-4">
                          <button
                            type="button"
                            onClick={() => selectCatalogItemAndGoToSerial('credit_package', pkg.id)}
                            className="w-full py-2 px-3 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer"
                          >
                            {t.buyCreditsNow}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* TAB 4: 2-Step Serial Number Purchase & Activation Hub */}
          {tab === 'serial' && (
            <section className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Step 1: Request or Buy via WhatsApp */}
                <div className="bg-white border border-[#DFDCD2] rounded-xl p-6 sm:p-7 flex flex-col justify-between space-y-5">
                  <div>
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-lg bg-[#0B1221] border border-[#1E2C47] flex items-center justify-center text-[#D9AE57] shrink-0">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                      <div>
                        <h2 className="text-base font-bold text-[#0B1221]">{t.serialStep1Title}</h2>
                        <p className="mt-1 text-xs text-slate-600 leading-relaxed">
                          {locale === 'ar'
                            ? salesSettings.paymentInstructionsAr
                            : salesSettings.paymentInstructionsEn}
                        </p>
                      </div>
                    </div>

                    {salesSettings.merchantQrImageUrl && (
                      <div className="mt-4 bg-[#F8F7F4] border border-[#DFDCD2] rounded-xl p-4 flex flex-col sm:flex-row items-center gap-4">
                        <div className="mrf-qr-plate bg-white border border-[#DFDCD2] rounded-lg p-2 shrink-0">
                          <img
                            src={salesSettings.merchantQrImageUrl}
                            alt={
                              (locale === 'ar'
                                ? salesSettings.merchantQrLabelAr
                                : salesSettings.merchantQrLabelEn) ||
                              (locale === 'ar' ? 'رمز الدفع QR' : 'Merchant Payment QR')
                            }
                            className="w-36 h-36 object-contain"
                          />
                        </div>
                        <div className="flex-1 min-w-0 text-center sm:text-start space-y-2">
                          <div className="text-xs font-bold text-[#0B1221]">
                            {(locale === 'ar'
                              ? salesSettings.merchantQrLabelAr
                              : salesSettings.merchantQrLabelEn) ||
                              (locale === 'ar'
                                ? 'امسح رمز QR للدفع المباشر'
                                : 'Scan Merchant QR Code to Pay')}
                          </div>
                          <p className="text-[11px] text-slate-600 leading-relaxed">
                            {locale === 'ar'
                              ? 'امسح الرمز عبر تطبيق QiCard أو المحفظة الإلكترونية، ثم أرسل طلبك أو أرسل إشعار الدفع عبر واتساب.'
                              : 'Scan with your QiCard / mobile banking app, then submit your order request or send the payment receipt on WhatsApp.'}
                          </p>
                          <a
                            href={salesSettings.merchantQrImageUrl}
                            download="mrfqr-merchant-payment-qr.png"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1221] bg-white border border-[#D4D0C5] hover:bg-[#ECEAE3] rounded-lg whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>{locale === 'ar' ? 'تنزيل رمز الدفع QR' : 'Download Payment QR'}</span>
                          </a>
                        </div>
                      </div>
                    )}

                    <form onSubmit={handleCreateSerialOrder} className="mt-5 space-y-4">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {t.selectPlanOrPack}
                        </label>
                        <select
                          value={selectedOrderTarget}
                          onChange={(e) => setSelectedOrderTarget(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                        >
                          <optgroup label={t.plansHeading}>
                            {plans.map((p) => (
                              <option key={`plan:${p.id}`} value={`plan:${p.id}`}>
                                {(locale === 'ar' ? p.nameAr : p.nameEn)} —{' '}
                                {formatPrice(p.priceCents, p.currency, locale, { compact: true })} (
                                {p.creditsPerCycle} {t.creditsUnit})
                              </option>
                            ))}
                          </optgroup>
                          {packages.length > 0 && (
                            <optgroup label={t.packagesHeading}>
                              {packages.map((pkg) => (
                                <option key={`pkg:${pkg.id}`} value={`pkg:${pkg.id}`}>
                                  {(locale === 'ar' ? pkg.nameAr : pkg.nameEn)} —{' '}
                                  {formatPrice(pkg.priceCents, pkg.currency, locale, { compact: true })}{' '}
                                  (+{pkg.creditsAmount} {t.creditsUnit})
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                          {t.orderNoteLabel}
                        </label>
                        <input
                          type="text"
                          value={orderNote}
                          onChange={(e) => setOrderNote(e.target.value)}
                          placeholder={t.orderNotePlaceholder}
                          maxLength={280}
                          className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 pt-1">
                        <button
                          type="submit"
                          disabled={submittingOrder || !parsedSelectedTarget}
                          className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
                        >
                          <Send className="w-4 h-4 text-[#D9AE57]" />
                          <span>{submittingOrder ? t.submittingOrder : t.submitSerialOrder}</span>
                        </button>

                        {whatsappContactUrl && (
                          <a
                            href={whatsappContactUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-teal-900 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg whitespace-nowrap"
                          >
                            <MessageCircle className="w-4 h-4" />
                            <span>{t.contactWhatsappBtn}</span>
                          </a>
                        )}

                        {telegramContactUrl && (
                          <a
                            href={telegramContactUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-[#ECEAE3] border border-[#DFDCD2] hover:bg-[#E2DFD5] rounded-lg whitespace-nowrap"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{t.contactTelegramBtn}</span>
                          </a>
                        )}
                      </div>
                    </form>
                  </div>

                  {salesSettings.whatsappNumber && (
                    <div className="pt-3 border-t border-[#ECEAE3] flex items-center justify-between text-xs text-slate-500">
                      <span>{locale === 'ar' ? 'رقم مبيعات واتساب:' : 'Sales WhatsApp:'}</span>
                      <span className="font-mono font-semibold text-teal-800 tabular-nums" dir="ltr">
                        {salesSettings.whatsappNumber}
                      </span>
                    </div>
                  )}
                </div>

                {/* Step 2: Redeem Received Serial Number */}
                <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden flex flex-col justify-between">
                  <div className="p-6 sm:p-7">
                    <div className="flex items-start gap-3">
                      <SerialLicenseEmblem />
                      <div>
                        <h2 className="text-base font-bold text-[#0B1221]">{t.serialStep2Title}</h2>
                        <p className="mt-1 text-xs text-slate-500 leading-relaxed">{t.serialNote}</p>
                      </div>
                    </div>

                    <form onSubmit={handleRedeemSerial} className="mt-5 space-y-4">
                      <input
                        type="text"
                        required
                        dir="ltr"
                        value={serialInput}
                        onChange={(e) => setSerialInput(e.target.value)}
                        placeholder={t.serialPlaceholder}
                        className="w-full px-4 py-3 text-sm font-mono uppercase tracking-wider bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                      />
                      <button
                        type="submit"
                        disabled={redeeming || !serialInput.trim()}
                        className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
                      >
                        <KeyRound className="w-4 h-4" />
                        <span>{redeeming ? '...' : t.serialActivateBtn}</span>
                      </button>
                    </form>
                  </div>

                  <div className="h-36 bg-[#0B1221] border-t border-[#DFDCD2]">
                    <img
                      src="/src/assets/images/executive_serial_keycard_1796690337965.jpg"
                      referrerPolicy="no-referrer"
                      alt="MRF-QR Serial License Card"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* My Serial Requests Table */}
              <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4]">
                  <h3 className="text-sm font-bold text-[#0B1221]">{t.myOrdersHeading}</h3>
                </div>
                {serialOrders.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">{t.noOrdersYet}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-start">
                      <thead className="bg-[#F8F7F4] border-b border-[#DFDCD2] text-slate-600">
                        <tr>
                          <th className="py-2.5 px-4 text-start font-semibold">
                            {locale === 'ar' ? 'رقم الطلب' : 'Order Ref'}
                          </th>
                          <th className="py-2.5 px-4 text-start font-semibold">
                            {locale === 'ar' ? 'الباقة' : 'Plan / Pack'}
                          </th>
                          <th className="py-2.5 px-4 text-end font-semibold">
                            {locale === 'ar' ? 'السعر' : 'Amount'}
                          </th>
                          <th className="py-2.5 px-4 text-start font-semibold">
                            {locale === 'ar' ? 'الحالة' : 'Status'}
                          </th>
                          <th className="py-2.5 px-4 text-start font-semibold">
                            {locale === 'ar' ? 'السيريال / الملاحظة' : 'Serial / Note'}
                          </th>
                          <th className="py-2.5 px-4 text-end font-semibold">
                            {locale === 'ar' ? 'التاريخ' : 'Date'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#ECEAE3]">
                        {serialOrders.map((ord) => (
                          <tr key={ord.id} className="hover:bg-[#F8F7F4]">
                            <td className="py-3 px-4 font-mono font-semibold text-[#0B1221] whitespace-nowrap" dir="ltr">
                              {ord.orderCode}
                            </td>
                            <td className="py-3 px-4 text-slate-800 font-medium">
                              {locale === 'ar' ? ord.itemTitleAr : ord.itemTitleEn}
                            </td>
                            <td className="py-3 px-4 text-end font-mono tabular-nums font-semibold text-[#0B1221] whitespace-nowrap">
                              {formatPrice(ord.amountCents, ord.currency, locale)}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  ord.status === 'fulfilled'
                                    ? 'text-emerald-700'
                                    : ord.status === 'cancelled'
                                    ? 'text-red-700'
                                    : 'text-[#966B1D]'
                                }`}
                              >
                                {ord.status === 'fulfilled'
                                  ? t.statusFulfilled
                                  : ord.status === 'cancelled'
                                  ? t.statusCancelled
                                  : t.statusPending}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {ord.issuedSerialHint && (
                                <div className="font-mono text-[#0B1221]" dir="ltr">
                                  {ord.issuedSerialHint}
                                  {ord.fulfillmentMode === 'activate_directly'
                                    ? locale === 'ar'
                                      ? ' (تفعيل مباشر)'
                                      : ' (Direct)'
                                    : ''}
                                </div>
                              )}
                              {ord.adminNote && (
                                <div className="text-[11px] text-slate-500">{ord.adminNote}</div>
                              )}
                              {!ord.issuedSerialHint && !ord.adminNote && (ord.note || '—')}
                            </td>
                            <td className="py-3 px-4 text-end font-mono tabular-nums text-slate-500 whitespace-nowrap">
                              {new Date(ord.createdAt).toLocaleDateString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* TAB 5: Credit Ledger, Activations & Orders */}
          {tab === 'ledger' && (
            <section className="space-y-6">
              <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4]">
                  <h3 className="text-sm font-bold text-[#0B1221]">{t.ledgerHeading}</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#F8F7F4] border-b border-[#DFDCD2] text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 text-start font-semibold">Date</th>
                        <th className="py-2.5 px-4 text-start font-semibold">Bucket</th>
                        <th className="py-2.5 px-4 text-start font-semibold">Type</th>
                        <th className="py-2.5 px-4 text-end font-semibold">Delta</th>
                        <th className="py-2.5 px-4 text-end font-semibold">Balance</th>
                        <th className="py-2.5 px-4 text-start font-semibold">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE3]">
                      {transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-[#F8F7F4]">
                          <td className="py-2.5 px-4 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                            {new Date(tx.createdAt).toLocaleString()}
                          </td>
                          <td className="py-2.5 px-4">
                            {tx.walletBucket === 'trial'
                              ? t.bucketTrial
                              : tx.walletBucket === 'subscription'
                              ? t.bucketSubscription
                              : t.bucketPurchased}
                          </td>
                          <td className="py-2.5 px-4 font-mono text-slate-700">{tx.transactionType}</td>
                          <td
                            className={`py-2.5 px-4 text-end font-mono tabular-nums font-semibold ${
                              tx.amountDelta > 0 ? 'text-[#966B1D]' : 'text-[#0B1221]'
                            }`}
                          >
                            {tx.amountDelta > 0 ? `+${tx.amountDelta}` : tx.amountDelta}
                          </td>
                          <td className="py-2.5 px-4 text-end font-mono tabular-nums text-slate-700">
                            {tx.balanceAfter}
                          </td>
                          <td className="py-2.5 px-4 text-slate-600">{tx.note || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4]">
                    <h3 className="text-sm font-bold text-[#0B1221]">{t.activationsHeading}</h3>
                  </div>
                  <div className="divide-y divide-[#ECEAE3] text-xs">
                    {activations.length === 0 ? (
                      <p className="p-4 text-slate-400">—</p>
                    ) : (
                      activations.map((a) => (
                        <div key={a.id} className="p-3.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-semibold text-[#0B1221]">{a.maskedHint}</div>
                            <div className="text-[11px] text-slate-500">
                              {a.serialType} · {new Date(a.activatedAt).toLocaleDateString()}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-[#966B1D]">
                            +{a.grantedCredits}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4]">
                    <h3 className="text-sm font-bold text-[#0B1221]">{t.ordersHeading}</h3>
                  </div>
                  <div className="divide-y divide-[#ECEAE3] text-xs">
                    {orders.length === 0 ? (
                      <p className="p-4 text-slate-400">—</p>
                    ) : (
                      orders.map((o) => (
                        <div key={o.id} className="p-3.5 flex items-center justify-between gap-2">
                          <div>
                            <div className="font-mono font-semibold text-[#0B1221]" dir="ltr">
                              {o.orderNumber}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {o.orderType} · {new Date(o.createdAt).toLocaleDateString()}
                            </div>
                          </div>
                          <span className="font-mono tabular-nums font-semibold text-[#0B1221] whitespace-nowrap">
                            {formatPrice(o.amountCents, o.currency, locale)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* TAB: Passkeys, Phone OTP & Biometric Security */}
          {tab === 'security' && (
            <PasskeySecurityPanel
              locale={locale}
              token={token}
              profile={summary.profile}
              onProfileUpdated={loadData}
            />
          )}
          </div>
        </main>

        {/* Subtle Dark Footer */}
        <footer className="border-t border-[#2C2E33] bg-[#0D0E12] px-6 py-4 text-[11px] text-[#6C7293] flex flex-wrap items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} MRF-QR</span>
          <span>
            {locale === 'ar'
              ? 'منصة الروابط الموحدة ورموز QR الديناميكية'
              : 'Dynamic PDF-to-QR & Digital Identity Workspace'}
          </span>
        </footer>
      </div>

      {/* MODAL: Replace PDF */}
      {replaceTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="mrf-dash-workspace bg-white border border-[#DFDCD2] rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#0B1221]">{t.replaceModalTitle}</h3>
            <p className="mt-1 text-xs text-slate-500">{t.replaceModalHint}</p>
            <form onSubmit={handleReplaceSubmit} className="mt-4 space-y-4">
              <input
                type="file"
                accept=".pdf,application/pdf"
                required
                onChange={(e) => setReplaceFile(e.target.files?.[0] || null)}
                className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border file:border-[#D4D0C5] file:text-xs file:font-semibold file:bg-[#F8F7F4]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReplaceTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-[#DFDCD2] rounded-lg cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={replacing || !replaceFile}
                  className="px-4 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] rounded-lg hover:bg-[#16223B] disabled:opacity-50 cursor-pointer"
                >
                  {replacing ? '...' : t.confirmReplace}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: QR Settings & Password Protection */}
      {settingsTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="mrf-dash-workspace bg-white border border-[#DFDCD2] rounded-xl max-w-md w-full p-6 shadow-xl">
            <h3 className="text-base font-bold text-[#0B1221]">{t.qrSettings}</h3>
            <form onSubmit={handleSaveSettings} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.docTitleLabel}
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.fgColor}
                  </label>
                  <input
                    type="color"
                    value={editFg}
                    onChange={(e) => setEditFg(e.target.value)}
                    className="w-full h-9 border border-[#D4D0C5] rounded-lg cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.bgColor}
                  </label>
                  <input
                    type="color"
                    value={editBg}
                    onChange={(e) => setEditBg(e.target.value)}
                    className="w-full h-9 border border-[#D4D0C5] rounded-lg cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.eccLevel}
                  </label>
                  <select
                    value={editEcc}
                    onChange={(e) => setEditEcc(e.target.value as 'L' | 'M' | 'Q' | 'H')}
                    className="w-full h-9 px-2 text-xs border border-[#D4D0C5] rounded-lg bg-white"
                  >
                    <option value="L">L (7%)</option>
                    <option value="M">M (15%)</option>
                    <option value="Q">Q (25%)</option>
                    <option value="H">H (30%)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.newPasswordOptional}
                </label>
                <input
                  type="password"
                  value={editPassword}
                  onChange={(e) => setEditPassword(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                />
              </div>
              {settingsTarget.isPasswordProtected && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={removePassword}
                    onChange={(e) => setRemovePassword(e.target.checked)}
                  />
                  <span>{t.removePasswordLabel}</span>
                </label>
              )}
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSettingsTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-[#DFDCD2] rounded-lg cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-4 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] rounded-lg hover:bg-[#16223B] cursor-pointer"
                >
                  {savingSettings ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Scan Analytics */}
      {analyticsTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="mrf-dash-workspace bg-white border border-[#DFDCD2] rounded-xl max-w-3xl w-full p-6 max-h-[88vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-bold text-[#0B1221] truncate">
                {t.analytics} · {analyticsTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => setAnalyticsTarget(null)}
                className="p-1 text-slate-500 hover:text-[#0B1221] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!analyticsData && loadingAnalytics ? (
              <p className="text-xs text-slate-500 py-6 text-center">Loading...</p>
            ) : analyticsData ? (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-[#F8F7F4] border border-[#DFDCD2] rounded-lg p-3.5">
                    <div className="text-xs text-slate-500">{t.totalScans}</div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#0B1221]">
                      {analyticsData.totalScans}
                    </div>
                  </div>
                  <div className="bg-[#F8F7F4] border border-[#DFDCD2] rounded-lg p-3.5">
                    <div className="text-xs text-slate-500">{t.uniqueVisitors}</div>
                    <div className="mt-1 text-xl font-bold font-mono tabular-nums text-[#966B1D]">
                      {analyticsData.uniqueVisitors}
                    </div>
                  </div>
                </div>

                <AnalyticsTrendChart
                  locale={locale}
                  range={analyticsRange}
                  onRangeChange={(next) => void handlePdfRangeChange(next)}
                  title={locale === 'ar' ? 'مسحات المستند اليومية' : 'Daily Document Scans'}
                  points={(analyticsData.timeSeries || []).map((pt) => ({
                    date: pt.date,
                    scans: pt.scans,
                  }))}
                  series={[
                    {
                      key: 'scans',
                      label: locale === 'ar' ? 'مسحات QR' : 'QR Scans',
                      color: '#38A8FF',
                    },
                  ]}
                  peakHours={analyticsData.peakHours || []}
                  onExportCsv={handleExportPdfCsv}
                  loading={loadingAnalytics}
                />

                <div className="grid sm:grid-cols-3 gap-3 text-xs">
                  <div className="border border-[#DFDCD2] rounded-lg p-3.5">
                    <div className="font-semibold text-[#0B1221] mb-2">{t.devicesBreakdown}</div>
                    {Object.keys(analyticsData.devices).length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      Object.entries(analyticsData.devices).map(([k, v]) => (
                        <div key={k} className="flex justify-between py-0.5">
                          <span className="text-slate-600 capitalize">{k}</span>
                          <span className="font-mono tabular-nums font-semibold">{v}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="border border-[#DFDCD2] rounded-lg p-3.5">
                    <div className="font-semibold text-[#0B1221] mb-2">{t.osBreakdown}</div>
                    {Object.keys(analyticsData.osCounts).length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      Object.entries(analyticsData.osCounts).map(([k, v]) => (
                        <div key={k} className="flex justify-between py-0.5">
                          <span className="text-slate-600">{k}</span>
                          <span className="font-mono tabular-nums font-semibold">{v}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="border border-[#DFDCD2] rounded-lg p-3.5">
                    <div className="font-semibold text-[#0B1221] mb-2">
                      {locale === 'ar' ? 'المتصفحات' : 'Browsers'}
                    </div>
                    {Object.keys(analyticsData.browserCounts || {}).length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      Object.entries(analyticsData.browserCounts || {}).map(([k, v]) => (
                        <div key={k} className="flex justify-between py-0.5">
                          <span className="text-slate-600">{k}</span>
                          <span className="font-mono tabular-nums font-semibold">{v}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-[#0B1221] mb-2">{t.recentScans}</div>
                  {analyticsData.recentEvents.length === 0 ? (
                    <p className="text-xs text-slate-400">—</p>
                  ) : (
                    <div className="border border-[#DFDCD2] rounded-lg divide-y divide-[#ECEAE3] text-xs">
                      {analyticsData.recentEvents.map((ev) => (
                        <div key={ev.id} className="px-3 py-2 flex items-center justify-between gap-2">
                          <span className="text-slate-700">
                            {ev.deviceType} · {ev.osFamily} · {ev.browserFamily}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {new Date(ev.scannedAt).toLocaleString()}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* MODAL: Branded QR Poster Studio for PDF Document */}
      {posterTarget && posterTarget.qr && (
        <QrPosterStudioModal
          isOpen={Boolean(posterTarget)}
          onClose={() => setPosterTarget(null)}
          locale={locale}
          targetUrl={posterTarget.qr.publicUrl}
          defaultTitle={posterTarget.title}
          defaultSubtitle={
            locale === 'ar'
              ? 'امسح الرمز لفتح المستند مباشرة'
              : 'Scan to open the PDF document'
          }
          defaultFgHex={posterTarget.qr.foregroundHex}
          defaultBgHex={posterTarget.qr.backgroundHex}
          fileSlug={posterTarget.documentToken}
        />
      )}
    </div>
  );
}
