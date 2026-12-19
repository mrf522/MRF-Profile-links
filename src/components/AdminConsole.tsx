import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  HardDrive,
  KeyRound,
  LogOut,
  MessageCircle,
  Palette,
  Plus,
  QrCode,
  Search,
  Shield,
  ShoppingBag,
  Sliders,
  Trash2,
  Upload,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  CreditPackage,
  HostingerStorageStatus,
  LandingTheme,
  LocaleCode,
  SalesSettings,
  SerialOrderRequestItem,
  SubscriptionPlan,
} from '../types';
import { apiRequest, ApiError } from '../lib/api';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import { MrfQrBrandLogo, SerialLicenseEmblem } from './BrandEmblems';

interface AdminOverviewResponse {
  kpis: {
    totalUsers: number;
    activeSubscriptions: number;
    totalDocuments: number;
    totalScans: number;
    unusedSerials: number;
    redeemedSerials: number;
    revenueCents: number;
  };
  storageProviders: {
    id: number;
    code: string;
    driver: 'local' | 's3';
    displayName: string;
    isActiveForWrites: boolean;
    isReadable: boolean;
    usedBytes: number;
    quotaBytes: number;
  }[];
  hostingerStorage?: HostingerStorageStatus;
  salesSettings: SalesSettings;
  serialOrders: (SerialOrderRequestItem & {
    userEmail: string;
    userFullName: string;
    userPhoneNumber: string | null;
  })[];
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  users: {
    id: number;
    email: string;
    fullName: string;
    phoneNumber?: string | null;
    preferredLocale: string;
    status: 'active' | 'suspended';
    hasActivatedSerial: boolean;
    wallet: {
      trialCreditsBalance: number;
      subscriptionCreditsBalance: number;
      purchasedCreditsBalance: number;
    } | null;
    activePlanCode: string | null;
    latestSubscriptionStatus: string;
    latestSubscriptionEndsAt: string | null;
    docCount: number;
    createdAt: string;
  }[];
  serials: {
    id: number;
    maskedHint: string;
    serialType: string;
    status: 'unused' | 'redeemed' | 'revoked' | 'expired';
    expiresAt: string | null;
    activatedBy: string | null;
    activatedAt: string | null;
    createdAt: string;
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

interface AdminConsoleProps {
  locale: LocaleCode;
  adminToken: string | null;
  onAdminAuthenticated: (token: string) => void;
  onAdminLogout: () => void;
  onCatalogUpdated: () => void;
}

type AdminTab = 'orders' | 'serials' | 'users' | 'catalog' | 'design' | 'storage';

export function AdminConsole({
  locale,
  adminToken,
  onAdminAuthenticated,
  onAdminLogout,
  onCatalogUpdated,
}: AdminConsoleProps) {
  const [adminMode, setAdminMode] = useState<'loading' | 'unclaimed' | 'claimed' | 'env'>('loading');
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState<AdminTab>('orders');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Order fulfillment & merchant QR state
  const [busyOrderId, setBusyOrderId] = useState<number | null>(null);
  const [uploadingMerchantQr, setUploadingMerchantQr] = useState(false);
  const [switchingTheme, setSwitchingTheme] = useState<LandingTheme | null>(null);
  const [issuedOrderBanner, setIssuedOrderBanner] = useState<{
    orderCode: string;
    code: string;
    userFullName: string;
    userEmail: string;
    userPhoneNumber: string | null;
    itemTitle: string;
  } | null>(null);
  const [copiedIssuedCode, setCopiedIssuedCode] = useState(false);

  // Serial generation form
  const [serialType, setSerialType] = useState('monthly_subscription');
  const [quantity, setQuantity] = useState(5);
  const [label, setLabel] = useState('');
  const [targetPlanId, setTargetPlanId] = useState<number>(1);
  const [targetPackageId, setTargetPackageId] = useState<number>(1);
  const [customCredits, setCustomCredits] = useState('');
  const [customDurationDays, setCustomDurationDays] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [generating, setGenerating] = useState(false);
  const [oneTimeSerials, setOneTimeSerials] = useState<
    { id: number; code: string; maskedHint: string }[]
  >([]);

  // Users & Subscriptions management state
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'pending_activation' | 'active' | 'suspended'>('all');
  const [activateTarget, setActivateTarget] = useState<AdminOverviewResponse['users'][number] | null>(null);
  const [activateMode, setActivateMode] = useState<'plan' | 'account_only'>('plan');
  const [activatePlanId, setActivatePlanId] = useState<number>(1);
  const [activateCustomCredits, setActivateCustomCredits] = useState('');
  const [activateCustomDays, setActivateCustomDays] = useState('');
  const [activatingUser, setActivatingUser] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminOverviewResponse['users'][number] | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const res = await apiRequest<{ configured: boolean; mode: 'env' | 'claimed' | 'unclaimed' }>(
        '/api/admin/status'
      );
      setAdminMode(res.mode);
    } catch {
      setAdminMode('env');
    }
  }, []);

  const loadOverview = useCallback(async () => {
    if (!adminToken) return;
    try {
      const res = await apiRequest<AdminOverviewResponse>('/api/admin/overview', {
        token: adminToken,
      });
      setOverview(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onAdminLogout();
      }
    }
  }, [adminToken, onAdminLogout]);

  useEffect(() => {
    if (!adminToken) {
      loadStatus();
    } else {
      loadOverview();
    }
  }, [adminToken, loadStatus, loadOverview]);

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const endpoint = adminMode === 'unclaimed' ? '/api/admin/claim' : '/api/admin/login';
      const res = await apiRequest<{ token: string }>(endpoint, {
        method: 'POST',
        body: { passcode: passcodeInput },
      });
      setPasscodeInput('');
      onAdminAuthenticated(res.token);
    } catch (err) {
      setAuthError(err instanceof ApiError ? err.message : 'Authentication failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleGenerateSerials = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setGenerating(true);
    setMessage(null);
    try {
      const res = await apiRequest<{
        batch: { batchCode: string };
        oneTimePlaintextSerials: { id: number; code: string; maskedHint: string }[];
      }>('/api/admin/serials/generate', {
        method: 'POST',
        token: adminToken,
        body: {
          serialType,
          quantity,
          label,
          targetPlanId:
            serialType === 'monthly_subscription' ||
            serialType === 'annual_subscription' ||
            serialType === 'promotional'
              ? targetPlanId
              : null,
          targetPackageId: serialType === 'credit_package' ? targetPackageId : null,
          customCredits: customCredits ? Number(customCredits) : null,
          customDurationDays: customDurationDays ? Number(customDurationDays) : null,
          expiresAt: expiresAt || null,
        },
      });
      setOneTimeSerials(res.oneTimePlaintextSerials);
      setLabel('');
      setMessage(
        locale === 'ar'
          ? `تم إنشاء الدفعة ${res.batch.batchCode}. احفظ الأرقام الآن — لن تُعرض مجدداً.`
          : `Batch ${res.batch.batchCode} generated. Copy or export codes now — they are not stored in plaintext.`
      );
      await loadOverview();
    } catch (err) {
      setMessage(err instanceof ApiError ? err.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const downloadSerialsCsv = () => {
    if (oneTimeSerials.length === 0) return;
    const csv = ['id,serial_code,masked_hint', ...oneTimeSerials.map((s) => `${s.id},${s.code},${s.maskedHint}`)].join(
      '\n'
    );
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mrfqr-serials-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleRevokeSerial = async (id: number) => {
    if (!adminToken) return;
    await apiRequest(`/api/admin/serials/${id}/revoke`, {
      method: 'POST',
      token: adminToken,
      body: { reason: 'Revoked via Admin Console' },
    });
    await loadOverview();
  };

  const handleExpireUserSub = async (userId: number) => {
    if (!adminToken) return;
    await apiRequest(`/api/admin/users/${userId}/expire-subscription`, {
      method: 'POST',
      token: adminToken,
    });
    setMessage(
      locale === 'ar'
        ? 'تم إنهاء صلاحية الاشتراك لاختبار سلوك النظام (تبقى روابط QR الحالية تعمل).'
        : 'Subscription expired. User existing QR links remain active while new uploads are blocked.'
    );
    await loadOverview();
  };

  const handleAdjustCredits = async (
    userId: number,
    bucket: 'trial' | 'subscription' | 'purchased',
    delta: number
  ) => {
    if (!adminToken) return;
    await apiRequest(`/api/admin/users/${userId}/adjust-credits`, {
      method: 'POST',
      token: adminToken,
      body: { bucket, delta, note: 'Admin dashboard adjustment' },
    });
    await loadOverview();
  };

  const handleToggleUserStatus = async (userId: number, current: 'active' | 'suspended') => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/users/${userId}/status`, {
        method: 'PATCH',
        token: adminToken,
        body: { status: current === 'active' ? 'suspended' : 'active' },
      });
      setMessage(
        current === 'active'
          ? locale === 'ar'
            ? 'تم تعليق حساب المستخدم.'
            : 'User account suspended.'
          : locale === 'ar'
          ? 'تم إعادة تفعيل حساب المستخدم.'
          : 'User account re-enabled.'
      );
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to update user status');
    }
  };

  const openActivateUserModal = (user: AdminOverviewResponse['users'][number]) => {
    const firstPlan = overview?.plans.find((p) => p.isActive) || overview?.plans[0];
    setActivateTarget(user);
    setActivateMode('plan');
    if (firstPlan) {
      setActivatePlanId(firstPlan.id);
    }
    setActivateCustomCredits('');
    setActivateCustomDays('');
  };

  const handleActivateUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!adminToken || !activateTarget) return;
    setActivatingUser(true);
    setErrorMessage(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        activatedPlanCode: string | null;
        grantedCredits: number;
      }>(`/api/admin/users/${activateTarget.id}/activate`, {
        method: 'POST',
        token: adminToken,
        body: {
          mode: activateMode,
          planId: activatePlanId,
          customCredits: activateCustomCredits.trim() ? Number(activateCustomCredits) : null,
          customDurationDays: activateCustomDays.trim() ? Number(activateCustomDays) : null,
        },
      });
      const email = activateTarget.email;
      setActivateTarget(null);
      setMessage(
        activateMode === 'account_only'
          ? locale === 'ar'
            ? `تم تفعيل حالة الحساب للمستخدم ${email}.`
            : `Account status activated for ${email}.`
          : locale === 'ar'
          ? `تم تفعيل المستخدم ${email} على باقة (${res.activatedPlanCode || 'plan'}) ومنحه ${res.grantedCredits} رصيد.`
          : `Activated ${email} on ${res.activatedPlanCode || 'plan'} (+${res.grantedCredits} credits).`
      );
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to activate user');
    } finally {
      setActivatingUser(false);
    }
  };

  const handleDeleteUser = async () => {
    if (!adminToken || !deleteTarget) return;
    setDeletingUser(true);
    setErrorMessage(null);
    setMessage(null);
    try {
      const res = await apiRequest<{ deletedEmail: string }>(
        `/api/admin/users/${deleteTarget.id}`,
        {
          method: 'DELETE',
          token: adminToken,
        }
      );
      setDeleteTarget(null);
      setMessage(
        locale === 'ar'
          ? `تم حذف المستخدم ${res.deletedEmail} وجميع مستنداته وروابطه نهائياً.`
          : `User ${res.deletedEmail} and all associated PDFs, QR codes, and Bio Hub data were permanently deleted.`
      );
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to delete user');
    } finally {
      setDeletingUser(false);
    }
  };

  const handleUpdatePlan = async (
    planId: number,
    patch: Partial<
      Pick<
        SubscriptionPlan,
        | 'nameAr'
        | 'nameEn'
        | 'descriptionAr'
        | 'descriptionEn'
        | 'billingInterval'
        | 'durationDays'
        | 'priceCents'
        | 'creditsPerCycle'
        | 'maxPdfSizeMb'
        | 'isActive'
      >
    >
  ) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/plans/${planId}`, {
        method: 'PATCH',
        token: adminToken,
        body: patch,
      });
      setMessage(
        locale === 'ar'
          ? 'تم تحديث باقة الاشتراك وأسعارها وتطبيقها فوراً على المنصة.'
          : 'Subscription plan and pricing updated live across the platform.'
      );
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to update plan');
    }
  };

  const handleCreatePlan = async (payload: {
    code: string;
    nameAr: string;
    nameEn: string;
    descriptionAr: string;
    descriptionEn: string;
    billingInterval: 'monthly' | 'annual' | 'custom';
    durationDays: number;
    priceCents: number;
    creditsPerCycle: number;
    maxPdfSizeMb: number;
  }) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/plans', {
        method: 'POST',
        token: adminToken,
        body: payload,
      });
      setMessage(
        locale === 'ar'
          ? 'تم إنشاء باقة الاشتراك الجديدة وإظهارها للمستخدمين.'
          : 'New subscription plan created and published.'
      );
      onCatalogUpdated();
      await loadOverview();
      return true;
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to create plan');
      return false;
    }
  };

  const handleDeletePlan = async (planId: number) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/plans/${planId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setMessage(locale === 'ar' ? 'تم حذف الباقة.' : 'Plan deleted.');
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? locale === 'ar' && err.code === 'PLAN_IN_USE'
            ? 'لا يمكن حذف هذه الباقة لارتباطها باشتراكات أو أرقام تسلسلية؛ يمكنك إخفاؤها بدلاً من ذلك.'
            : err.message
          : 'Failed to delete plan'
      );
    }
  };

  const handleUpdatePackage = async (
    pkgId: number,
    patch: Partial<Pick<CreditPackage, 'nameAr' | 'nameEn' | 'priceCents' | 'creditsAmount' | 'isActive'>>
  ) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/packages/${pkgId}`, {
        method: 'PATCH',
        token: adminToken,
        body: patch,
      });
      setMessage(
        locale === 'ar'
          ? 'تم تحديث حزمة الرصيد وسعرها بنجاح.'
          : 'Credit package and pricing updated live.'
      );
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to update credit package');
    }
  };

  const handleCreatePackage = async (payload: {
    code: string;
    nameAr: string;
    nameEn: string;
    priceCents: number;
    creditsAmount: number;
  }) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/packages', {
        method: 'POST',
        token: adminToken,
        body: payload,
      });
      setMessage(
        locale === 'ar'
          ? 'تمت إضافة حزمة الرصيد الجديدة بنجاح.'
          : 'New credit package created and published.'
      );
      onCatalogUpdated();
      await loadOverview();
      return true;
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to create credit package');
      return false;
    }
  };

  const handleDeletePackage = async (pkgId: number) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/packages/${pkgId}`, {
        method: 'DELETE',
        token: adminToken,
      });
      setMessage(locale === 'ar' ? 'تم حذف حزمة الرصيد.' : 'Credit package deleted.');
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? locale === 'ar' && err.code === 'PACKAGE_IN_USE'
            ? 'لا يمكن حذف الحزمة لارتباطها بأرقام تسلسلية؛ يمكنك إخفاؤها بدلاً من ذلك.'
            : err.message
          : 'Failed to delete package'
      );
    }
  };

  const handleSaveSalesSettings = async (payload: SalesSettings) => {
    if (!adminToken) return;
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/sales-settings', {
        method: 'PATCH',
        token: adminToken,
        body: payload,
      });
      setMessage(
        locale === 'ar'
          ? 'تم حفظ إعدادات المبيعات وباركود الدفع وتحديثها لجميع العملاء.'
          : 'Sales settings and payment details saved across the platform.'
      );
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to save sales settings');
    }
  };

  const handleSwitchLandingTheme = async (nextTheme: LandingTheme) => {
    if (!adminToken || switchingTheme) return;
    setSwitchingTheme(nextTheme);
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/sales-settings', {
        method: 'PATCH',
        token: adminToken,
        body: { landingTheme: nextTheme },
      });
      setMessage(
        nextTheme === 'classic_light'
          ? locale === 'ar'
            ? 'تم تفعيل التصميم الكلاسيكي الفاتح (الواجهة السابقة) للزوار فوراً.'
            : 'Classic Light (previous UI) is now live for visitors.'
          : locale === 'ar'
            ? 'تم تفعيل تصميم Obsidian Gold (الواجهة الجديدة) للزوار فوراً.'
            : 'Obsidian Gold (new dark UI) is now live for visitors.'
      );
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to switch landing design');
    } finally {
      setSwitchingTheme(null);
    }
  };

  const handleUploadMerchantQr = async (file: File) => {
    if (!adminToken) return;
    setUploadingMerchantQr(true);
    setErrorMessage(null);
    setMessage(null);
    try {
      const fd = new FormData();
      fd.append('qrImage', file);
      await apiRequest('/api/admin/sales-settings/merchant-qr', {
        method: 'POST',
        token: adminToken,
        formData: fd,
      });
      setMessage(
        locale === 'ar'
          ? 'تم رفع صورة QR الدفع للتاجر وعرضها للعملاء.'
          : 'Merchant payment QR image uploaded and published to customers.'
      );
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to upload QR image');
    } finally {
      setUploadingMerchantQr(false);
    }
  };

  const handleRemoveMerchantQr = async () => {
    if (!adminToken) return;
    setUploadingMerchantQr(true);
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest('/api/admin/sales-settings/merchant-qr', {
        method: 'DELETE',
        token: adminToken,
      });
      setMessage(
        locale === 'ar'
          ? 'تم حذف صورة QR الدفع.'
          : 'Merchant payment QR image removed.'
      );
      onCatalogUpdated();
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to remove QR image');
    } finally {
      setUploadingMerchantQr(false);
    }
  };

  const handleFulfillOrder = async (
    ord: AdminOverviewResponse['serialOrders'][number],
    mode: 'issue_code' | 'activate_directly'
  ) => {
    if (!adminToken) return;
    setBusyOrderId(ord.id);
    setErrorMessage(null);
    setMessage(null);
    try {
      const res = await apiRequest<{
        oneTimePlaintextSerial: string | null;
        maskedHint: string;
      }>(`/api/admin/serial-orders/${ord.id}/fulfill`, {
        method: 'POST',
        token: adminToken,
        body: { mode },
      });

      if (mode === 'issue_code' && res.oneTimePlaintextSerial) {
        setIssuedOrderBanner({
          orderCode: ord.orderCode,
          code: res.oneTimePlaintextSerial,
          userFullName: ord.userFullName,
          userEmail: ord.userEmail,
          userPhoneNumber: ord.userPhoneNumber,
          itemTitle: locale === 'ar' ? ord.itemTitleAr : ord.itemTitleEn,
        });
        setCopiedIssuedCode(false);
        setMessage(
          locale === 'ar'
            ? `تم إصدار السيريال للطلب ${ord.orderCode}. انسخه وأرسله للعميل الآن.`
            : `Serial issued for ${ord.orderCode}. Copy or send it to the customer now.`
        );
      } else {
        setMessage(
          locale === 'ar'
            ? `تم التفعيل الفوري لاشتراك/رصيد العميل للطلب ${ord.orderCode}.`
            : `Customer account activated directly for order ${ord.orderCode}.`
        );
      }
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to process order');
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    if (!adminToken) return;
    setBusyOrderId(orderId);
    setErrorMessage(null);
    setMessage(null);
    try {
      await apiRequest(`/api/admin/serial-orders/${orderId}/cancel`, {
        method: 'POST',
        token: adminToken,
        body: {},
      });
      setMessage(locale === 'ar' ? 'تم إلغاء الطلب.' : 'Order cancelled.');
      await loadOverview();
    } catch (err) {
      setErrorMessage(err instanceof ApiError ? err.message : 'Failed to cancel order');
    } finally {
      setBusyOrderId(null);
    }
  };

  const pendingOrdersCount =
    overview?.serialOrders.filter((o) => o.status === 'pending').length ?? 0;

  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto px-4 py-16">
        <div className="bg-[#0B1221] text-[#F5F2EB] border border-[#1E2C47] rounded-xl p-7 shadow-xl">
          <div className="flex items-center gap-3 pb-4 border-b border-[#1E2C47]">
            <MrfQrBrandLogo size={38} variant="gold" />
            <div>
              <div className="flex items-center gap-1.5 text-[#D9AE57] text-xs font-semibold">
                <Shield className="w-3.5 h-3.5" />
                <span>{locale === 'ar' ? 'الإدارة التنفيذية' : 'Executive Administration'}</span>
              </div>
              <h1 className="mt-0.5 text-lg font-bold text-[#F8F7F4]">
                {adminMode === 'unclaimed'
                  ? locale === 'ar'
                    ? 'إعداد كلمة مرور الإدارة لأول مرة'
                    : 'First-Run Admin Setup'
                  : locale === 'ar'
                  ? 'تسجيل دخول لوحة الإدارة'
                  : 'Admin Console Sign In'}
              </h1>
            </div>
          </div>
          <p className="mt-3 text-xs text-slate-300 leading-relaxed">
            {adminMode === 'unclaimed'
              ? locale === 'ar'
                ? 'اختر كلمة مرور إدارة قوية (8 أحرف على الأقل) لتأمين لوحة التحكم.'
                : 'Choose an initial admin passcode (min 8 chars) to lock and claim admin access.'
              : locale === 'ar'
              ? 'أدخل رمز المرور الإداري للوصول إلى إدارة المستخدمين، الخطط، والأرقام التسلسلية.'
              : 'Enter the admin passcode to manage users, plans, serial batches, and audit logs.'}
          </p>

          {authError && (
            <div className="mt-4 text-xs text-red-950 bg-red-50 border border-red-200 rounded-lg p-3">
              {authError}
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="mt-5 space-y-4">
            <input
              type="password"
              required
              minLength={8}
              dir="ltr"
              value={passcodeInput}
              onChange={(e) => setPasscodeInput(e.target.value)}
              placeholder={adminMode === 'unclaimed' ? 'New admin passcode (min 8 chars)' : 'Admin passcode'}
              className="w-full px-3.5 py-2.5 text-sm text-[#0B1221] bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#D9AE57]"
            />
            <button
              type="submit"
              disabled={authBusy || adminMode === 'loading'}
              className="w-full py-2.5 px-4 text-sm font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg disabled:opacity-50 transition-colors cursor-pointer"
            >
              {authBusy
                ? '...'
                : adminMode === 'unclaimed'
                ? locale === 'ar'
                  ? 'حفظ كلمة المرور والدخول'
                  : 'Claim Admin Access'
                : locale === 'ar'
                ? 'دخول الإدارة'
                : 'Sign In to Admin'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-[#0B1221] text-[#F5F2EB] border border-[#1E2C47] rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <MrfQrBrandLogo size={40} variant="gold" />
          <div>
            <div className="text-xs font-semibold text-[#D9AE57]">
              {locale === 'ar' ? 'الإدارة التنفيذية للمنصة' : 'Executive Administration'}
            </div>
            <h1 className="mt-0.5 text-xl font-bold text-[#F8F7F4]">
              {locale === 'ar' ? 'لوحة إدارة MRF-QR' : 'MRF-QR Administration Console'}
            </h1>
            <p className="mt-0.5 text-xs text-slate-300">
              {locale === 'ar'
                ? 'إدارة الأرقام التسلسلية المشفرة، الخطط، المستخدمين، ومزودي التخزين'
                : 'Manage hashed serial licenses, configurable pricing, users, storage, and audit logs'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onAdminLogout}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#F5F2EB] bg-[#131E35] border border-[#263759] hover:border-[#C69749] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-[#D9AE57]" />
          <span>{locale === 'ar' ? 'خروج الإدارة' : 'Lock Admin'}</span>
        </button>
      </div>

      {message && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-xs text-emerald-950">
          {message}
        </div>
      )}

      {errorMessage && (
        <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-950">
          {errorMessage}
        </div>
      )}

      {overview && (
        <>
          {/* Admin KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Users', val: overview.kpis.totalUsers },
              { label: 'Active Subs', val: overview.kpis.activeSubscriptions },
              { label: 'PDF Docs', val: overview.kpis.totalDocuments },
              { label: 'QR Scans', val: overview.kpis.totalScans },
              { label: 'Unused Serials', val: overview.kpis.unusedSerials },
              { label: 'Redeemed', val: overview.kpis.redeemedSerials },
              { label: 'Revenue', val: `$${(overview.kpis.revenueCents / 100).toFixed(2)}` },
            ].map((item, idx) => (
              <div key={item.label} className="bg-white border border-[#DFDCD2] rounded-xl p-4">
                <div className="text-[11px] text-slate-500">{item.label}</div>
                <div
                  className={`mt-1 text-lg font-bold font-mono tabular-nums ${
                    idx === 6 ? 'text-[#966B1D]' : 'text-[#0B1221]'
                  }`}
                >
                  {item.val}
                </div>
              </div>
            ))}
          </div>

          {/* Admin Tabs */}
          <div className="flex flex-wrap gap-1.5 p-1.5 bg-[#0B1221] border border-[#1E2C47] rounded-xl">
            {(
              [
                {
                  id: 'orders',
                  label:
                    locale === 'ar'
                      ? `طلبات الشراء والواتساب${pendingOrdersCount > 0 ? ` (${pendingOrdersCount})` : ''}`
                      : `Orders & WhatsApp${pendingOrdersCount > 0 ? ` (${pendingOrdersCount})` : ''}`,
                  icon: ShoppingBag,
                },
                { id: 'serials', label: locale === 'ar' ? 'الأرقام التسلسلية' : 'Serial Licenses', icon: KeyRound },
                { id: 'users', label: locale === 'ar' ? 'المستخدمون والاشتراكات' : 'Users & Subs', icon: Users },
                { id: 'catalog', label: locale === 'ar' ? 'الخطط والأسعار' : 'Plans & Packages', icon: Sliders },
                { id: 'design', label: locale === 'ar' ? 'تصميم الواجهة' : 'Site Design', icon: Palette },
                { id: 'storage', label: locale === 'ar' ? 'التخزين وسجل التدقيق' : 'Storage & Audit', icon: HardDrive },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    tab === item.id
                      ? 'bg-[#D9AE57] text-[#0B1221] font-bold'
                      : 'text-slate-300 hover:bg-[#131E35] hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* TAB: Customer Serial Orders, Merchant QR & WhatsApp Settings */}
          {tab === 'orders' && (
            <OrdersAndSalesSection
              locale={locale}
              salesSettings={overview.salesSettings}
              serialOrders={overview.serialOrders}
              busyOrderId={busyOrderId}
              uploadingMerchantQr={uploadingMerchantQr}
              issuedOrderBanner={issuedOrderBanner}
              copiedIssuedCode={copiedIssuedCode}
              onCopyIssuedCode={async (code) => {
                try {
                  await navigator.clipboard.writeText(code);
                  setCopiedIssuedCode(true);
                  window.setTimeout(() => setCopiedIssuedCode(false), 1800);
                } catch {
                  // ignore clipboard failure
                }
              }}
              onDismissBanner={() => setIssuedOrderBanner(null)}
              onSaveSettings={handleSaveSalesSettings}
              onUploadMerchantQr={handleUploadMerchantQr}
              onRemoveMerchantQr={handleRemoveMerchantQr}
              onFulfill={handleFulfillOrder}
              onCancel={handleCancelOrder}
            />
          )}

          {/* TAB: Serial Batch Generation & Revocation */}
          {tab === 'serials' && (
            <div className="space-y-6">
              <div className="bg-white border border-[#DFDCD2] rounded-xl p-6">
                <div className="flex items-center gap-3 mb-4">
                  <SerialLicenseEmblem />
                  <h2 className="text-sm font-bold text-[#0B1221]">
                    {locale === 'ar' ? 'توليد دفعة أرقام تسلسلية (HMAC-SHA256)' : 'Generate Serial Number Batch'}
                  </h2>
                </div>
                <form onSubmit={handleGenerateSerials} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Serial Type</label>
                    <select
                      value={serialType}
                      onChange={(e) => setSerialType(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                    >
                      <option value="monthly_subscription">Monthly Subscription</option>
                      <option value="annual_subscription">Annual Subscription</option>
                      <option value="credit_package">Credit Package</option>
                      <option value="promotional">Promotional License</option>
                      <option value="custom">Custom License</option>
                    </select>
                  </div>

                  {serialType === 'credit_package' ? (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Credit Package</label>
                      <select
                        value={targetPackageId}
                        onChange={(e) => setTargetPackageId(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                      >
                        {overview.packages.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nameEn} ({p.creditsAmount} credits)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Target Plan</label>
                      <select
                        value={targetPlanId}
                        onChange={(e) => setTargetPlanId(Number(e.target.value))}
                        className="w-full px-3 py-2 text-xs border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                      >
                        {overview.plans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nameEn} ({p.creditsPerCycle} credits)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Quantity (1-100)</label>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={quantity}
                      onChange={(e) => setQuantity(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs font-mono border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Campaign Label</label>
                    <input
                      type="text"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      placeholder="Reseller / Promo batch"
                      className="w-full px-3 py-2 text-xs border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Credits (Optional)</label>
                    <input
                      type="number"
                      min={0}
                      value={customCredits}
                      onChange={(e) => setCustomCredits(e.target.value)}
                      placeholder="Override plan credits"
                      className="w-full px-3 py-2 text-xs font-mono border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Custom Days (Optional)</label>
                    <input
                      type="number"
                      min={1}
                      value={customDurationDays}
                      onChange={(e) => setCustomDurationDays(e.target.value)}
                      placeholder="e.g. 30 or 365"
                      className="w-full px-3 py-2 text-xs font-mono border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Expires At (Optional)</label>
                    <input
                      type="date"
                      value={expiresAt}
                      onChange={(e) => setExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs font-mono border border-[#D4D0C5] rounded-lg bg-[#F8F7F4]"
                    />
                  </div>

                  <div className="flex items-end">
                    <button
                      type="submit"
                      disabled={generating}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#D9AE57]" />
                      <span>{generating ? '...' : 'Generate Batch'}</span>
                    </button>
                  </div>
                </form>

                {/* One-time plaintext reveal */}
                {oneTimeSerials.length > 0 && (
                  <div className="mt-5 border border-[#C69749] bg-[#FAF6EC] rounded-xl p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <div className="text-xs font-bold text-[#0B1221]">
                        One-Time Plaintext Serials (Not Stored in Database)
                      </div>
                      <button
                        type="button"
                        onClick={downloadSerialsCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#0B1221] bg-white border border-[#D4D0C5] rounded-lg hover:bg-[#ECEAE3] cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download CSV</span>
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2" dir="ltr">
                      {oneTimeSerials.map((s) => (
                        <code
                          key={s.id}
                          className="text-xs font-mono bg-white border border-[#D4D0C5] px-2.5 py-1.5 rounded-lg text-[#0B1221] select-all"
                        >
                          {s.code}
                        </code>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Existing Hashed Serials Table */}
              <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4]">
                  <h3 className="text-sm font-bold text-[#0B1221]">Issued Serial Registry (Masked Hints Only)</h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#F8F7F4] border-b border-[#DFDCD2] text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 text-start font-semibold">Masked Serial</th>
                        <th className="py-2.5 px-4 text-start font-semibold">Type</th>
                        <th className="py-2.5 px-4 text-start font-semibold">Status</th>
                        <th className="py-2.5 px-4 text-start font-semibold">Activated By</th>
                        <th className="py-2.5 px-4 text-end font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE3]">
                      {overview.serials.length === 0 ? (
                        <tr>
                          <td colSpan={5} className="py-6 text-center text-slate-400">
                            No serials generated yet.
                          </td>
                        </tr>
                      ) : (
                        overview.serials.map((s) => (
                          <tr key={s.id} className="hover:bg-[#F8F7F4]">
                            <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1221]">{s.maskedHint}</td>
                            <td className="py-2.5 px-4 font-mono text-slate-600">{s.serialType}</td>
                            <td className="py-2.5 px-4 font-medium">{s.status}</td>
                            <td className="py-2.5 px-4 text-slate-600">{s.activatedBy || '—'}</td>
                            <td className="py-2.5 px-4 text-end">
                              {s.status === 'unused' ? (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeSerial(s.id)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-red-700 border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                  <span>Revoke</span>
                                </button>
                              ) : (
                                <span className="text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB: Users & Subscriptions */}
          {tab === 'users' && (() => {
            const q = userSearch.trim().toLowerCase();
            const filteredUsers = overview.users.filter((u) => {
              if (userFilter === 'pending_activation' && u.hasActivatedSerial) return false;
              if (userFilter === 'active' && (u.status !== 'active' || !u.hasActivatedSerial)) return false;
              if (userFilter === 'suspended' && u.status !== 'suspended') return false;
              if (!q) return true;
              return (
                u.email.toLowerCase().includes(q) ||
                u.fullName.toLowerCase().includes(q) ||
                (u.phoneNumber || '').toLowerCase().includes(q)
              );
            });

            return (
              <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                <div className="p-4 border-b border-[#DFDCD2] bg-[#F8F7F4] flex flex-wrap items-center justify-between gap-3">
                  <div className="relative flex-1 min-w-[220px] max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder={
                        locale === 'ar'
                          ? 'ابحث بالاسم أو البريد أو الهاتف...'
                          : 'Search by name, email, or phone...'
                      }
                      className="w-full ps-8 pe-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg focus:outline-none focus:border-[#0B1221]"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex items-center gap-1 p-1 bg-white border border-[#D4D0C5] rounded-lg">
                      {(
                        [
                          { id: 'all', label: locale === 'ar' ? 'الكل' : 'All' },
                          {
                            id: 'pending_activation',
                            label: locale === 'ar' ? 'بانتظار التفعيل' : 'Needs Activation',
                          },
                          { id: 'active', label: locale === 'ar' ? 'مفعّل' : 'Activated' },
                          { id: 'suspended', label: locale === 'ar' ? 'معلّق' : 'Suspended' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setUserFilter(opt.id)}
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                            userFilter === opt.id
                              ? 'bg-[#0B1221] text-[#F5F2EB]'
                              : 'text-slate-600 hover:text-[#0B1221]'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500">
                      {filteredUsers.length} / {overview.users.length}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-start">
                    <thead className="bg-[#F8F7F4] border-b border-[#DFDCD2] text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 text-start font-semibold">
                          {locale === 'ar' ? 'المستخدم' : 'User'}
                        </th>
                        <th className="py-2.5 px-4 text-start font-semibold">
                          {locale === 'ar' ? 'الحالة والتفعيل' : 'Status & Access'}
                        </th>
                        <th className="py-2.5 px-4 text-start font-semibold">
                          {locale === 'ar' ? 'الرصيد (T / S / P)' : 'Wallet (T / S / P)'}
                        </th>
                        <th className="py-2.5 px-4 text-start font-semibold">
                          {locale === 'ar' ? 'الاشتراك' : 'Subscription'}
                        </th>
                        <th className="py-2.5 px-4 text-end font-semibold">
                          {locale === 'ar' ? 'المستندات' : 'Docs'}
                        </th>
                        <th className="py-2.5 px-4 text-end font-semibold">
                          {locale === 'ar' ? 'الإجراءات' : 'Controls'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#ECEAE3]">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 px-4 text-center text-xs text-slate-500">
                            {overview.users.length === 0
                              ? locale === 'ar'
                                ? 'لا يوجد مستخدمون مسجلون حتى الآن.'
                                : 'No registered users yet.'
                              : locale === 'ar'
                              ? 'لا توجد نتائج مطابقة لبحثك.'
                              : 'No users match your current filter.'}
                          </td>
                        </tr>
                      ) : (
                        filteredUsers.map((u) => {
                          const needsActivation =
                            !u.hasActivatedSerial || !u.activePlanCode || u.status === 'suspended';
                          return (
                            <tr key={u.id} className="hover:bg-[#F8F7F4]">
                              <td className="py-3 px-4">
                                <div className="font-semibold text-[#0B1221]">{u.fullName || '—'}</div>
                                <div className="font-mono text-slate-500" dir="ltr">
                                  {u.email}
                                </div>
                                {u.phoneNumber && (
                                  <div className="font-mono text-[11px] text-[#966B1D] mt-0.5" dir="ltr">
                                    {u.phoneNumber}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-mono text-slate-700">
                                  {u.preferredLocale} ·{' '}
                                  <span
                                    className={
                                      u.status === 'active'
                                        ? 'text-emerald-700 font-semibold'
                                        : 'text-red-700 font-semibold'
                                    }
                                  >
                                    {u.status}
                                  </span>
                                </div>
                                <div
                                  className={`mt-0.5 text-[11px] font-semibold ${
                                    u.hasActivatedSerial ? 'text-emerald-700' : 'text-amber-700'
                                  }`}
                                >
                                  {u.hasActivatedSerial
                                    ? locale === 'ar'
                                      ? 'حساب مفعّل'
                                      : 'Activated'
                                    : locale === 'ar'
                                    ? 'بانتظار التفعيل'
                                    : 'Pending activation'}
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono tabular-nums">
                                {u.wallet
                                  ? `${u.wallet.trialCreditsBalance} / ${u.wallet.subscriptionCreditsBalance} / ${u.wallet.purchasedCreditsBalance}`
                                  : '0 / 0 / 0'}
                              </td>
                              <td className="py-3 px-4 font-mono">
                                <div>
                                  {u.activePlanCode
                                    ? `${u.activePlanCode} (active)`
                                    : u.latestSubscriptionStatus}
                                </div>
                                {u.latestSubscriptionEndsAt && (
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    {locale === 'ar' ? 'حتى ' : 'Ends '}
                                    {new Date(u.latestSubscriptionEndsAt).toLocaleDateString()}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 text-end font-mono tabular-nums">
                                {u.docCount}
                              </td>
                              <td className="py-3 px-4 text-end">
                                <div className="inline-flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openActivateUserModal(u)}
                                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg cursor-pointer whitespace-nowrap shrink-0 font-semibold transition-colors ${
                                      needsActivation
                                        ? 'bg-[#D9AE57] hover:bg-[#E4BE70] text-[#0B1221]'
                                        : 'border border-[#D4D0C5] text-[#0B1221] hover:bg-[#ECEAE3]'
                                    }`}
                                  >
                                    <CheckCircle2 className="w-3 h-3" />
                                    <span>
                                      {needsActivation
                                        ? locale === 'ar'
                                          ? 'تفعيل'
                                          : 'Activate'
                                        : locale === 'ar'
                                        ? 'تغيير الباقة'
                                        : 'Grant Plan'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleAdjustCredits(u.id, 'purchased', 10)}
                                    className="px-2.5 py-1 border border-[#D4D0C5] rounded-lg hover:bg-[#ECEAE3] cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    +10 Credits
                                  </button>
                                  {u.activePlanCode && (
                                    <button
                                      type="button"
                                      onClick={() => handleExpireUserSub(u.id)}
                                      className="px-2.5 py-1 border border-[#C69749] text-[#966B1D] rounded-lg hover:bg-[#FAF6EC] cursor-pointer whitespace-nowrap shrink-0"
                                    >
                                      {locale === 'ar' ? 'إنهاء الاشتراك' : 'Expire Sub'}
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleUserStatus(u.id, u.status)}
                                    className="px-2.5 py-1 border border-[#D4D0C5] rounded-lg hover:bg-[#ECEAE3] cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    {u.status === 'active'
                                      ? locale === 'ar'
                                        ? 'تعليق'
                                        : 'Suspend'
                                      : locale === 'ar'
                                      ? 'إلغاء التعليق'
                                      : 'Unsuspend'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(u)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 border border-red-200 text-red-700 rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>{locale === 'ar' ? 'حذف' : 'Delete'}</span>
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()}

          {/* TAB: Configurable Plans & Credit Packages */}
          {tab === 'catalog' && (
            <CatalogManagerSection
              locale={locale}
              plans={overview.plans}
              packages={overview.packages}
              onUpdatePlan={handleUpdatePlan}
              onCreatePlan={handleCreatePlan}
              onDeletePlan={handleDeletePlan}
              onUpdatePackage={handleUpdatePackage}
              onCreatePackage={handleCreatePackage}
              onDeletePackage={handleDeletePackage}
            />
          )}

          {/* TAB: Site Design / Landing Page Theme Switcher */}
          {tab === 'design' && (
            <SiteDesignSection
              locale={locale}
              activeTheme={
                overview.salesSettings.landingTheme === 'classic_light'
                  ? 'classic_light'
                  : 'obsidian_gold'
              }
              switchingTheme={switchingTheme}
              onSelectTheme={handleSwitchLandingTheme}
            />
          )}

          {/* TAB: Storage Providers & Audit Logs */}
          {tab === 'storage' && (
            <div className="space-y-6">
              {overview.hostingerStorage && (
                <div className="bg-white border border-[#DFDCD2] rounded-xl p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-bold text-[#0B1221]">
                      {locale === 'ar'
                        ? 'تخزين صور وفيديو صفحة الروابط'
                        : 'Bio Hub Media Storage'}
                    </span>
                    <span className="text-xs font-mono font-semibold text-emerald-700">
                      {overview.hostingerStorage.enabled
                        ? `ACTIVE (${overview.hostingerStorage.mode.toUpperCase()})`
                        : 'BUILT-IN SERVER STORAGE'}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-600">
                    {overview.hostingerStorage.enabled
                      ? locale === 'ar'
                        ? `يتم رفع صور البروفايل والفيديو مباشرة إلى التخزين الخارجي${overview.hostingerStorage.publicHost ? ` (${overview.hostingerStorage.publicHost})` : ''}.`
                        : `Bio profile photos and videos upload directly to external storage${overview.hostingerStorage.publicHost ? ` (${overview.hostingerStorage.publicHost})` : ''}.`
                      : locale === 'ar'
                        ? 'يتم حفظ صور البروفايل والفيديو مباشرة على مساحة التخزين المدمجة في الخادم دون الحاجة لأي إعدادات إضافية.'
                        : 'Bio profile photos and videos are stored automatically on the built-in app server storage with no extra setup required.'}
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {overview.storageProviders.map((sp) => (
                  <div key={sp.id} className="bg-white border border-[#DFDCD2] rounded-xl p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-[#0B1221]">{sp.displayName}</span>
                      <span className="text-xs font-mono font-semibold text-[#966B1D]">{sp.driver}</span>
                    </div>
                    <div className="mt-2 text-xs text-slate-600 font-mono tabular-nums">
                      Code: {sp.code} · Write: {sp.isActiveForWrites ? 'ACTIVE' : 'STANDBY'} · Used:{' '}
                      {(sp.usedBytes / 1024).toFixed(1)} KB
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-[#DFDCD2] bg-[#F8F7F4]">
                  <h3 className="text-sm font-bold text-[#0B1221]">Immutable Audit Logs</h3>
                </div>
                <div className="divide-y divide-[#ECEAE3] text-xs max-h-96 overflow-y-auto">
                  {overview.auditLogs.map((log) => (
                    <div key={log.id} className="px-4 py-2.5 flex items-center justify-between gap-4">
                      <div>
                        <span className="font-mono font-semibold text-[#0B1221]">{log.action}</span>
                        <span className="text-slate-500">
                          {' '}
                          · {log.actorType}
                          {log.targetType ? ` · ${log.targetType}#${log.targetId ?? ''}` : ''}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums text-slate-500 whitespace-nowrap">
                        {new Date(log.createdAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* MODAL: Activate User & Grant Plan */}
      {activateTarget && overview && (
        <div className="fixed inset-0 z-50 bg-[#0B1221]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#DFDCD2] rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-[#0B1221]">
                  {locale === 'ar' ? 'تفعيل حساب المستخدم' : 'Activate User Account'}
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  {activateTarget.fullName ? `${activateTarget.fullName} · ` : ''}
                  <span className="font-mono" dir="ltr">
                    {activateTarget.email}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivateTarget(null)}
                className="p-1 text-slate-500 hover:text-[#0B1221] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleActivateUser} className="mt-5 space-y-4">
              <div className="grid grid-cols-2 gap-2 p-1 bg-[#F8F7F4] border border-[#DFDCD2] rounded-lg">
                <button
                  type="button"
                  onClick={() => setActivateMode('plan')}
                  className={`py-2 px-2.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    activateMode === 'plan'
                      ? 'bg-[#0B1221] text-[#F5F2EB]'
                      : 'text-slate-600 hover:text-[#0B1221]'
                  }`}
                >
                  {locale === 'ar' ? 'تفعيل مع باقة ورصيد' : 'Activate + Plan'}
                </button>
                <button
                  type="button"
                  onClick={() => setActivateMode('account_only')}
                  className={`py-2 px-2.5 text-xs font-semibold rounded-md cursor-pointer transition-colors ${
                    activateMode === 'account_only'
                      ? 'bg-[#0B1221] text-[#F5F2EB]'
                      : 'text-slate-600 hover:text-[#0B1221]'
                  }`}
                >
                  {locale === 'ar' ? 'إلغاء التعليق فقط' : 'Account Status Only'}
                </button>
              </div>

              {activateMode === 'plan' ? (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      {locale === 'ar' ? 'اختر الباقة' : 'Select Subscription Plan'}
                    </label>
                    <select
                      value={activatePlanId}
                      onChange={(e) => setActivatePlanId(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                    >
                      {overview.plans.map((p) => (
                        <option key={p.id} value={p.id}>
                          {(locale === 'ar' ? p.nameAr : p.nameEn)} — {p.creditsPerCycle}{' '}
                          {locale === 'ar' ? 'رصيد' : 'credits'} / {p.durationDays}d
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {locale === 'ar' ? 'رصيد مخصص (اختياري)' : 'Credits Override (Optional)'}
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={100000}
                        value={activateCustomCredits}
                        onChange={(e) => setActivateCustomCredits(e.target.value)}
                        placeholder={locale === 'ar' ? 'افتراضي الباقة' : 'Plan default'}
                        className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {locale === 'ar' ? 'المدة بالأيام (اختياري)' : 'Duration Days (Optional)'}
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={3650}
                        value={activateCustomDays}
                        onChange={(e) => setActivateCustomDays(e.target.value)}
                        placeholder={locale === 'ar' ? 'افتراضي الباقة' : 'Plan default'}
                        className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-600 leading-relaxed bg-[#F8F7F4] border border-[#DFDCD2] rounded-lg p-3">
                  {locale === 'ar'
                    ? 'سيتم تفعيل حالة تسجيل الدخول وإزالة أي تعليق أو قفل مؤقت دون تغيير الاشتراك أو الرصيد الحالي.'
                    : 'Re-enables login access and clears any suspension or lock without modifying the user’s current plan or credits.'}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActivateTarget(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-[#DFDCD2] rounded-lg cursor-pointer"
                >
                  {locale === 'ar' ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={activatingUser}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>
                    {activatingUser
                      ? '...'
                      : locale === 'ar'
                      ? 'تفعيل المستخدم الآن'
                      : 'Activate User'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Confirm Delete User */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-[#0B1221]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-red-200 rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-red-900">
                  {locale === 'ar' ? 'تأكيد حذف المستخدم نهائياً' : 'Delete User Permanently'}
                </h3>
                <p className="mt-1 text-xs font-mono text-slate-700" dir="ltr">
                  {deleteTarget.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 text-slate-500 hover:text-[#0B1221] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-3 text-xs text-slate-600 leading-relaxed">
              {locale === 'ar'
                ? `سيؤدي هذا الإجراء إلى حذف حساب المستخدم وجميع مستنداته (${deleteTarget.docCount}) ورموز QR وصفحة Bio Hub وسجل المعاملات بشكل نهائي ولا يمكن التراجع عنه.`
                : `This will permanently remove the user account, ${deleteTarget.docCount} PDF document(s), QR codes, Bio Hub profile/links, and session access. This action cannot be undone.`}
            </p>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deletingUser}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-[#DFDCD2] rounded-lg cursor-pointer"
              >
                {locale === 'ar' ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleDeleteUser}
                disabled={deletingUser}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-700 hover:bg-red-800 rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>
                  {deletingUser
                    ? '...'
                    : locale === 'ar'
                    ? 'تأكيد الحذف النهائي'
                    : 'Delete Permanently'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function OrdersAndSalesSection({
  locale,
  salesSettings,
  serialOrders,
  busyOrderId,
  uploadingMerchantQr,
  issuedOrderBanner,
  copiedIssuedCode,
  onCopyIssuedCode,
  onDismissBanner,
  onSaveSettings,
  onUploadMerchantQr,
  onRemoveMerchantQr,
  onFulfill,
  onCancel,
}: {
  locale: LocaleCode;
  salesSettings: SalesSettings;
  serialOrders: AdminOverviewResponse['serialOrders'];
  busyOrderId: number | null;
  uploadingMerchantQr: boolean;
  issuedOrderBanner: {
    orderCode: string;
    code: string;
    userFullName: string;
    userEmail: string;
    userPhoneNumber: string | null;
    itemTitle: string;
  } | null;
  copiedIssuedCode: boolean;
  onCopyIssuedCode: (code: string) => void;
  onDismissBanner: () => void;
  onSaveSettings: (payload: SalesSettings) => Promise<void>;
  onUploadMerchantQr: (file: File) => Promise<void>;
  onRemoveMerchantQr: () => Promise<void>;
  onFulfill: (
    ord: AdminOverviewResponse['serialOrders'][number],
    mode: 'issue_code' | 'activate_directly'
  ) => Promise<void>;
  onCancel: (orderId: number) => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [whatsappNumber, setWhatsappNumber] = useState(salesSettings.whatsappNumber);
  const [telegramHandle, setTelegramHandle] = useState(salesSettings.telegramHandle);
  const [paymentInstructionsAr, setPaymentInstructionsAr] = useState(
    salesSettings.paymentInstructionsAr
  );
  const [paymentInstructionsEn, setPaymentInstructionsEn] = useState(
    salesSettings.paymentInstructionsEn
  );
  const [merchantQrLabelAr, setMerchantQrLabelAr] = useState(
    salesSettings.merchantQrLabelAr || ''
  );
  const [merchantQrLabelEn, setMerchantQrLabelEn] = useState(
    salesSettings.merchantQrLabelEn || ''
  );
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    setWhatsappNumber(salesSettings.whatsappNumber);
    setTelegramHandle(salesSettings.telegramHandle);
    setPaymentInstructionsAr(salesSettings.paymentInstructionsAr);
    setPaymentInstructionsEn(salesSettings.paymentInstructionsEn);
    setMerchantQrLabelAr(salesSettings.merchantQrLabelAr || '');
    setMerchantQrLabelEn(salesSettings.merchantQrLabelEn || '');
  }, [salesSettings]);

  const handleSubmitSettings = async (e: FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await onSaveSettings({
        whatsappNumber,
        telegramHandle,
        paymentInstructionsAr,
        paymentInstructionsEn,
        merchantQrLabelAr,
        merchantQrLabelEn,
      });
    } finally {
      setSavingSettings(false);
    }
  };

  const issuedCustomerWhatsAppUrl = issuedOrderBanner?.userPhoneNumber
    ? buildWhatsAppUrl(
        issuedOrderBanner.userPhoneNumber,
        isAr
          ? `مرحباً ${issuedOrderBanner.userFullName}، تم تجهيز الرقم التسلسلي لطلبك (${issuedOrderBanner.orderCode} - ${issuedOrderBanner.itemTitle}):\n${issuedOrderBanner.code}\nأدخله في تبويب تفعيل سيريال داخل حسابك.`
          : `Hello ${issuedOrderBanner.userFullName}, your MRF-QR serial for order ${issuedOrderBanner.orderCode} (${issuedOrderBanner.itemTitle}) is ready:\n${issuedOrderBanner.code}\nRedeem it in your workspace.`
      )
    : null;

  return (
    <div className="space-y-6">
      {/* One-time Issued Serial Reveal */}
      {issuedOrderBanner && (
        <div className="bg-[#0B1221] text-[#F5F2EB] border border-[#C69749] rounded-xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-sm font-bold text-[#D9AE57]">
                {isAr
                  ? `كود السيريال للطلب ${issuedOrderBanner.orderCode} (${issuedOrderBanner.userFullName})`
                  : `Issued Serial for ${issuedOrderBanner.orderCode} (${issuedOrderBanner.userFullName})`}
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {isAr
                  ? 'احفظ الكود أو أرسله للعميل الآن — يُعرض لمرة واحدة فقط ولا يُخزن بصيغته النصية.'
                  : 'Copy or send this code now — shown once only and never stored in plaintext.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onDismissBanner}
              className="text-xs font-medium text-slate-300 hover:text-white hover:underline cursor-pointer"
            >
              {isAr ? 'إخفاء' : 'Dismiss'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <code
              dir="ltr"
              className="px-3.5 py-2 text-sm font-mono font-bold bg-[#131E35] border border-[#28395C] rounded-lg text-[#D9AE57] select-all"
            >
              {issuedOrderBanner.code}
            </code>

            <button
              type="button"
              onClick={() => onCopyIssuedCode(issuedOrderBanner.code)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg cursor-pointer whitespace-nowrap"
            >
              {copiedIssuedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedIssuedCode ? (isAr ? 'تم النسخ' : 'Copied') : isAr ? 'نسخ السيريال' : 'Copy Serial'}</span>
            </button>

            {issuedCustomerWhatsAppUrl && (
              <a
                href={issuedCustomerWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-900 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-lg whitespace-nowrap"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{isAr ? 'إرسال عبر واتساب للعميل' : 'Send via WhatsApp'}</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Customer Serial Requests Table */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#DFDCD2] bg-[#F8F7F4] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-[#0B1221]">
              {isAr ? 'طلبات العملاء لشراء وتفعيل الأرقام التسلسلية' : 'Customer Serial Order Requests'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isAr
                ? 'أصدر كوداً لإرساله للعميل عبر واتساب، أو فعّل اشتراكه مباشرة بضغطة واحدة بعد استلام المبلغ.'
                : 'Issue a one-time serial code to send over WhatsApp, or activate the customer immediately after payment.'}
            </p>
          </div>
        </div>

        {serialOrders.length === 0 ? (
          <p className="p-8 text-center text-xs text-slate-500">
            {isAr ? 'لا توجد طلبات أرقام تسلسلية حتى الآن.' : 'No customer serial orders yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-start">
              <thead className="bg-[#F8F7F4] border-b border-[#DFDCD2] text-slate-600">
                <tr>
                  <th className="py-2.5 px-4 text-start font-semibold">{isAr ? 'رقم الطلب' : 'Order'}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{isAr ? 'العميل' : 'Customer'}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{isAr ? 'الباقة / السعر' : 'Item / Price'}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{isAr ? 'ملاحظة العميل' : 'Note'}</th>
                  <th className="py-2.5 px-4 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-2.5 px-4 text-end font-semibold">{isAr ? 'الإجراء' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECEAE3]">
                {serialOrders.map((ord) => {
                  const custWaUrl = ord.userPhoneNumber
                    ? buildWhatsAppUrl(
                        ord.userPhoneNumber,
                        isAr
                          ? `مرحباً ${ord.userFullName}، بخصوص طلبك (${ord.orderCode}) لباقة ${ord.itemTitleAr} في منصة MRF-QR:`
                          : `Hello ${ord.userFullName}, regarding your MRF-QR request ${ord.orderCode} (${ord.itemTitleEn}):`
                      )
                    : null;
                  const busy = busyOrderId === ord.id;
                  return (
                    <tr key={ord.id} className="hover:bg-[#F8F7F4]">
                      <td className="py-3 px-4 font-mono font-semibold text-[#0B1221] whitespace-nowrap" dir="ltr">
                        <div>{ord.orderCode}</div>
                        <div className="text-[11px] font-normal text-slate-400">
                          {new Date(ord.createdAt).toLocaleDateString()}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0B1221]">{ord.userFullName}</div>
                        <div className="font-mono text-slate-500">{ord.userEmail}</div>
                        {ord.userPhoneNumber && (
                          <div className="mt-1 flex items-center gap-2">
                            <span className="font-mono text-[11px] text-[#966B1D]" dir="ltr">
                              {ord.userPhoneNumber}
                            </span>
                            {custWaUrl && (
                              <a
                                href={custWaUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 hover:underline whitespace-nowrap"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>{isAr ? 'واتساب' : 'WhatsApp'}</span>
                              </a>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#0B1221]">
                          {isAr ? ord.itemTitleAr : ord.itemTitleEn}
                        </div>
                        <div className="font-mono tabular-nums text-[#966B1D] font-bold mt-0.5">
                          ${(ord.amountCents / 100).toFixed(2)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs">{ord.note || '—'}</td>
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
                            ? isAr
                              ? 'مكتمل'
                              : 'Fulfilled'
                            : ord.status === 'cancelled'
                            ? isAr
                              ? 'ملغى'
                              : 'Cancelled'
                            : isAr
                            ? 'قيد الانتظار'
                            : 'Pending'}
                        </span>
                        {ord.issuedSerialHint && (
                          <div className="text-[11px] font-mono text-slate-500 mt-0.5" dir="ltr">
                            {ord.issuedSerialHint}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-end">
                        {ord.status === 'pending' ? (
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onFulfill(ord, 'issue_code')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <KeyRound className="w-3 h-3 text-[#D9AE57]" />
                              <span>{isAr ? 'إصدار سيريال' : 'Issue Serial'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onFulfill(ord, 'activate_directly')}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <Zap className="w-3 h-3" />
                              <span>{isAr ? 'تفعيل فوري' : 'Activate Now'}</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => onCancel(ord.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
                            >
                              <Ban className="w-3 h-3" />
                              <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Merchant Payment QR Upload Card */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0B1221] border border-[#1E2C47] flex items-center justify-center text-[#D9AE57] shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0B1221]">
                {isAr
                  ? 'رمز QR لحساب التاجر (QiCard / الدفع بالمسح)'
                  : 'Merchant Payment QR Code (QiCard Merchant)'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
                {isAr
                  ? 'ارفع صورة باركود التاجر (PNG / JPG / WebP) ليظهر مباشرة للعملاء عند طلب الاشتراك أو شراء الرصيد للدفع الفوري بالمسح.'
                  : 'Upload your QiCard merchant QR image (PNG / JPG / WebP) so customers can scan and pay directly during checkout.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5 text-[#D9AE57]" />
              <span>
                {uploadingMerchantQr
                  ? '...'
                  : salesSettings.merchantQrImageUrl
                  ? isAr
                    ? 'تغيير صورة QR'
                    : 'Replace QR Image'
                  : isAr
                  ? 'رفع صورة QR التاجر'
                  : 'Upload Merchant QR'}
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                disabled={uploadingMerchantQr}
                className="sr-only"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) onUploadMerchantQr(file);
                }}
              />
            </label>

            {salesSettings.merchantQrImageUrl && (
              <button
                type="button"
                disabled={uploadingMerchantQr}
                onClick={onRemoveMerchantQr}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'حذف الصورة' : 'Remove QR'}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 bg-[#F8F7F4] border border-[#DFDCD2] rounded-xl p-4">
          {salesSettings.merchantQrImageUrl ? (
            <>
              <div className="w-36 h-36 bg-white border border-[#DFDCD2] rounded-lg p-2 flex items-center justify-center shrink-0">
                <img
                  src={salesSettings.merchantQrImageUrl}
                  alt="Merchant Payment QR Code"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="space-y-1 text-xs">
                <div className="font-bold text-emerald-700">
                  {isAr ? 'باركود التاجر نشط وظاهر للعملاء' : 'Merchant QR is live for customers'}
                </div>
                <div className="text-slate-600">
                  {isAr
                    ? 'سيظهر هذا الباركود في صفحة شراء وتفعيل السيريال مع إمكانية تنزيله أو مسحه مباشرة.'
                    : 'Displayed on the Serial Purchase & Activation page for direct scan-to-pay.'}
                </div>
              </div>
            </>
          ) : (
            <div className="text-xs text-slate-500">
              {isAr
                ? 'لم يتم رفع صورة باركود التاجر بعد. ارفع صورة QR من حساب التاجر الخاص بك لإتاحتها للعملاء.'
                : 'No merchant payment QR uploaded yet. Upload your merchant QR image above to enable scan-to-pay.'}
            </div>
          )}
        </div>
      </div>

      {/* WhatsApp & Sales Settings Form */}
      <form
        onSubmit={handleSubmitSettings}
        className="bg-white border border-[#DFDCD2] rounded-xl p-6 space-y-5"
      >
        <div>
          <h3 className="text-sm font-bold text-[#0B1221]">
            {isAr
              ? 'إعدادات واتساب وتعليمات الدفع للعملاء'
              : 'WhatsApp & Customer Sales Settings'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {isAr
              ? 'تظهر هذه البيانات وتعليمات باركود التاجر في صفحة تفعيل السيريال لجميع العملاء.'
              : 'Displayed alongside the Merchant QR on the Serial Purchase & Activation tab.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'عنوان باركود الدفع (عربي)' : 'Merchant QR Caption (Arabic)'}
            </label>
            <input
              type="text"
              value={merchantQrLabelAr}
              onChange={(e) => setMerchantQrLabelAr(e.target.value)}
              placeholder="امسح رمز QR للدفع المباشر (QiCard / المحافظ الإلكترونية)"
              className="w-full px-3.5 py-2 text-xs bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'عنوان باركود الدفع (إنجليزي)' : 'Merchant QR Caption (English)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={merchantQrLabelEn}
              onChange={(e) => setMerchantQrLabelEn(e.target.value)}
              placeholder="Scan Merchant QR Code to Pay (QiCard)"
              className="w-full px-3.5 py-2 text-xs bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'رقم واتساب للمبيعات' : 'Sales WhatsApp Number'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="07729298910"
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'معرّف تيليجرام (اختياري)' : 'Telegram Username (Optional)'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={telegramHandle}
              onChange={(e) => setTelegramHandle(e.target.value)}
              placeholder="@mrfqr_sales"
              className="w-full px-3.5 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'تعليمات الشراء والدفع (عربي)' : 'Payment Instructions (Arabic)'}
            </label>
            <textarea
              rows={3}
              value={paymentInstructionsAr}
              onChange={(e) => setPaymentInstructionsAr(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isAr ? 'تعليمات الشراء والدفع (إنجليزي)' : 'Payment Instructions (English)'}
            </label>
            <textarea
              rows={3}
              dir="ltr"
              value={paymentInstructionsEn}
              onChange={(e) => setPaymentInstructionsEn(e.target.value)}
              className="w-full px-3.5 py-2 text-xs bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5 text-[#D9AE57]" />
            <span>{savingSettings ? '...' : isAr ? 'حفظ إعدادات المبيعات' : 'Save Sales Settings'}</span>
          </button>
        </div>
      </form>
    </div>
  );
}

function CatalogManagerSection({
  locale,
  plans,
  packages,
  onUpdatePlan,
  onCreatePlan,
  onDeletePlan,
  onUpdatePackage,
  onCreatePackage,
  onDeletePackage,
}: {
  locale: LocaleCode;
  plans: SubscriptionPlan[];
  packages: CreditPackage[];
  onUpdatePlan: (
    planId: number,
    patch: Partial<
      Pick<
        SubscriptionPlan,
        | 'nameAr'
        | 'nameEn'
        | 'descriptionAr'
        | 'descriptionEn'
        | 'billingInterval'
        | 'durationDays'
        | 'priceCents'
        | 'creditsPerCycle'
        | 'maxPdfSizeMb'
        | 'isActive'
      >
    >
  ) => Promise<void>;
  onCreatePlan: (payload: {
    code: string;
    nameAr: string;
    nameEn: string;
    descriptionAr: string;
    descriptionEn: string;
    billingInterval: 'monthly' | 'annual' | 'custom';
    durationDays: number;
    priceCents: number;
    creditsPerCycle: number;
    maxPdfSizeMb: number;
  }) => Promise<boolean | undefined>;
  onDeletePlan: (planId: number) => Promise<void>;
  onUpdatePackage: (
    pkgId: number,
    patch: Partial<Pick<CreditPackage, 'nameAr' | 'nameEn' | 'priceCents' | 'creditsAmount' | 'isActive'>>
  ) => Promise<void>;
  onCreatePackage: (payload: {
    code: string;
    nameAr: string;
    nameEn: string;
    priceCents: number;
    creditsAmount: number;
  }) => Promise<boolean | undefined>;
  onDeletePackage: (pkgId: number) => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [showNewPlan, setShowNewPlan] = useState(false);
  const [newPlanCode, setNewPlanCode] = useState('');
  const [newPlanNameAr, setNewPlanNameAr] = useState('');
  const [newPlanNameEn, setNewPlanNameEn] = useState('');
  const [newPlanDescAr, setNewPlanDescAr] = useState('');
  const [newPlanDescEn, setNewPlanDescEn] = useState('');
  const [newPlanInterval, setNewPlanInterval] = useState<'monthly' | 'annual' | 'custom'>('monthly');
  const [newPlanDays, setNewPlanDays] = useState('30');
  const [newPlanPriceUsd, setNewPlanPriceUsd] = useState('10.00');
  const [newPlanCredits, setNewPlanCredits] = useState('150');
  const [newPlanMaxMb, setNewPlanMaxMb] = useState('35');
  const [creatingPlan, setCreatingPlan] = useState(false);

  const [showNewPkg, setShowNewPkg] = useState(false);
  const [newPkgCode, setNewPkgCode] = useState('');
  const [newPkgNameAr, setNewPkgNameAr] = useState('');
  const [newPkgNameEn, setNewPkgNameEn] = useState('');
  const [newPkgPriceUsd, setNewPkgPriceUsd] = useState('15.00');
  const [newPkgCredits, setNewPkgCredits] = useState('200');
  const [creatingPkg, setCreatingPkg] = useState(false);

  const submitNewPlan = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingPlan(true);
    try {
      const ok = await onCreatePlan({
        code: newPlanCode,
        nameAr: newPlanNameAr,
        nameEn: newPlanNameEn,
        descriptionAr: newPlanDescAr,
        descriptionEn: newPlanDescEn,
        billingInterval: newPlanInterval,
        durationDays: Math.max(1, Number(newPlanDays) || 30),
        priceCents: Math.max(0, Math.round(Number(newPlanPriceUsd) * 100)),
        creditsPerCycle: Math.max(0, Number(newPlanCredits) || 0),
        maxPdfSizeMb: Math.max(1, Number(newPlanMaxMb) || 20),
      });
      if (ok) {
        setShowNewPlan(false);
        setNewPlanCode('');
        setNewPlanNameAr('');
        setNewPlanNameEn('');
        setNewPlanDescAr('');
        setNewPlanDescEn('');
      }
    } finally {
      setCreatingPlan(false);
    }
  };

  const submitNewPackage = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingPkg(true);
    try {
      const ok = await onCreatePackage({
        code: newPkgCode,
        nameAr: newPkgNameAr,
        nameEn: newPkgNameEn,
        priceCents: Math.max(0, Math.round(Number(newPkgPriceUsd) * 100)),
        creditsAmount: Math.max(1, Number(newPkgCredits) || 1),
      });
      if (ok) {
        setShowNewPkg(false);
        setNewPkgCode('');
        setNewPkgNameAr('');
        setNewPkgNameEn('');
      }
    } finally {
      setCreatingPkg(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Subscription Plans Editor */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1221]">
              {isAr ? 'إدارة باقات الاشتراك والأسعار' : 'Subscription Plans & Pricing'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isAr
                ? 'عدّل الأسعار والأرصدة والمدة والأسماء أو أضف باقات جديدة لتظهر فوراً في الموقع ولوحة المستخدم.'
                : 'Modify prices, credits, duration, bilingual titles, or add new plans live across the platform.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewPlan((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#D9AE57]" />
            <span>{isAr ? 'إضافة باقة جديدة' : 'Add Subscription Plan'}</span>
          </button>
        </div>

        {showNewPlan && (
          <form
            onSubmit={submitNewPlan}
            className="bg-[#FAF6EC] border border-[#C69749]/60 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'المعرف (Code)' : 'Plan Code'}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={newPlanCode}
                onChange={(e) => setNewPlanCode(e.target.value)}
                placeholder="enterprise_yearly"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الاسم بالعربية' : 'Arabic Name'}
              </label>
              <input
                type="text"
                required
                value={newPlanNameAr}
                onChange={(e) => setNewPlanNameAr(e.target.value)}
                placeholder="الباقة السنوية"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الاسم بالإنجليزية' : 'English Name'}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={newPlanNameEn}
                onChange={(e) => setNewPlanNameEn(e.target.value)}
                placeholder="Annual Enterprise"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'دورة الفوترة' : 'Billing Interval'}
              </label>
              <select
                value={newPlanInterval}
                onChange={(e) => {
                  const val = e.target.value as 'monthly' | 'annual' | 'custom';
                  setNewPlanInterval(val);
                  if (val === 'annual') setNewPlanDays('365');
                  else if (val === 'monthly') setNewPlanDays('30');
                }}
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              >
                <option value="monthly">{isAr ? 'شهري' : 'Monthly'}</option>
                <option value="annual">{isAr ? 'سنوي' : 'Annual'}</option>
                <option value="custom">{isAr ? 'مخصص' : 'Custom'}</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'السعر (دولار)' : 'Price (USD)'}
              </label>
              <input
                type="number"
                step="0.50"
                min={0}
                required
                dir="ltr"
                value={newPlanPriceUsd}
                onChange={(e) => setNewPlanPriceUsd(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الأرصدة' : 'Credits'}
              </label>
              <input
                type="number"
                min={0}
                required
                dir="ltr"
                value={newPlanCredits}
                onChange={(e) => setNewPlanCredits(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'المدة (أيام)' : 'Duration (Days)'}
              </label>
              <input
                type="number"
                min={1}
                required
                dir="ltr"
                value={newPlanDays}
                onChange={(e) => setNewPlanDays(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'أقصى حجم PDF (MB)' : 'Max PDF Size (MB)'}
              </label>
              <input
                type="number"
                min={1}
                max={50}
                required
                dir="ltr"
                value={newPlanMaxMb}
                onChange={(e) => setNewPlanMaxMb(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الوصف بالعربية' : 'Arabic Description'}
              </label>
              <input
                type="text"
                value={newPlanDescAr}
                onChange={(e) => setNewPlanDescAr(e.target.value)}
                placeholder="وصف مختصر يظهر للمشتركين"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الوصف بالإنجليزية' : 'English Description'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={newPlanDescEn}
                onChange={(e) => setNewPlanDescEn(e.target.value)}
                placeholder="Short subtitle shown on pricing cards"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPlan(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-[#D4D0C5] rounded-lg hover:bg-[#F4F3EF] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={creatingPlan}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#D9AE57]" />
                <span>{creatingPlan ? '...' : isAr ? 'حفظ الباقة الجديدة' : 'Create Plan'}</span>
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          {plans.map((plan) => (
            <PlanEditorRow
              key={plan.id}
              locale={locale}
              plan={plan}
              onSave={onUpdatePlan}
              onDelete={onDeletePlan}
            />
          ))}
        </div>
      </div>

      {/* Credit Packages Editor */}
      <div className="bg-white border border-[#DFDCD2] rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0B1221]">
              {isAr ? 'حزم الأرصدة الإضافية وأسعارها' : 'Additional Credit Packages'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {isAr
                ? 'تحكم بعدد الأرصدة والسعر والتسمية لكل حزمة أرصدة.'
                : 'Configure credit amounts, prices, names, and visibility for add-on packs.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowNewPkg((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#0B1221] bg-[#FAF6EC] border border-[#C69749] hover:bg-[#F3E9CE] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#966B1D]" />
            <span>{isAr ? 'إضافة حزمة رصيد' : 'Add Credit Pack'}</span>
          </button>
        </div>

        {showNewPkg && (
          <form
            onSubmit={submitNewPackage}
            className="bg-[#FAF6EC] border border-[#C69749]/60 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'المعرف (Code)' : 'Pack Code'}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={newPkgCode}
                onChange={(e) => setNewPkgCode(e.target.value)}
                placeholder="pack_200"
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الاسم بالعربية' : 'Arabic Name'}
              </label>
              <input
                type="text"
                required
                value={newPkgNameAr}
                onChange={(e) => setNewPkgNameAr(e.target.value)}
                placeholder="حزمة 200 رصيد"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'الاسم بالإنجليزية' : 'English Name'}
              </label>
              <input
                type="text"
                required
                dir="ltr"
                value={newPkgNameEn}
                onChange={(e) => setNewPkgNameEn(e.target.value)}
                placeholder="200 Credits Pack"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'عدد الأرصدة' : 'Credits'}
              </label>
              <input
                type="number"
                min={1}
                required
                dir="ltr"
                value={newPkgCredits}
                onChange={(e) => setNewPkgCredits(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                {isAr ? 'السعر (دولار)' : 'Price (USD)'}
              </label>
              <input
                type="number"
                step="0.50"
                min={0}
                required
                dir="ltr"
                value={newPkgPriceUsd}
                onChange={(e) => setNewPkgPriceUsd(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-[#D4D0C5] rounded-lg"
              />
            </div>
            <div className="sm:col-span-2 lg:col-span-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewPkg(false)}
                className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-[#D4D0C5] rounded-lg hover:bg-[#F4F3EF] cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={creatingPkg}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#D9AE57]" />
                <span>{creatingPkg ? '...' : isAr ? 'حفظ الحزمة الجديدة' : 'Create Package'}</span>
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {packages.map((pkg) => (
            <PackageEditorRow
              key={pkg.id}
              locale={locale}
              pkg={pkg}
              onSave={onUpdatePackage}
              onDelete={onDeletePackage}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function PlanEditorRow({
  locale,
  plan,
  onSave,
  onDelete,
}: {
  locale: LocaleCode;
  plan: SubscriptionPlan;
  onSave: (
    planId: number,
    patch: Partial<
      Pick<
        SubscriptionPlan,
        | 'nameAr'
        | 'nameEn'
        | 'descriptionAr'
        | 'descriptionEn'
        | 'billingInterval'
        | 'durationDays'
        | 'priceCents'
        | 'creditsPerCycle'
        | 'maxPdfSizeMb'
        | 'isActive'
      >
    >
  ) => Promise<void>;
  onDelete: (planId: number) => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [nameAr, setNameAr] = useState(plan.nameAr);
  const [nameEn, setNameEn] = useState(plan.nameEn);
  const [descriptionAr, setDescriptionAr] = useState(plan.descriptionAr);
  const [descriptionEn, setDescriptionEn] = useState(plan.descriptionEn);
  const [billingInterval, setBillingInterval] = useState<'monthly' | 'annual' | 'custom'>(
    plan.billingInterval
  );
  const [durationDays, setDurationDays] = useState(String(plan.durationDays));
  const [priceUsd, setPriceUsd] = useState((plan.priceCents / 100).toFixed(2));
  const [credits, setCredits] = useState(String(plan.creditsPerCycle));
  const [maxMb, setMaxMb] = useState(String(plan.maxPdfSizeMb));
  const [isActive, setIsActive] = useState(plan.isActive);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNameAr(plan.nameAr);
    setNameEn(plan.nameEn);
    setDescriptionAr(plan.descriptionAr);
    setDescriptionEn(plan.descriptionEn);
    setBillingInterval(plan.billingInterval);
    setDurationDays(String(plan.durationDays));
    setPriceUsd((plan.priceCents / 100).toFixed(2));
    setCredits(String(plan.creditsPerCycle));
    setMaxMb(String(plan.maxPdfSizeMb));
    setIsActive(plan.isActive);
  }, [plan]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(plan.id, {
        nameAr,
        nameEn,
        descriptionAr,
        descriptionEn,
        billingInterval,
        durationDays: Math.max(1, Number(durationDays) || 30),
        priceCents: Math.max(0, Math.round(Number(priceUsd) * 100)),
        creditsPerCycle: Math.max(0, Number(credits) || 0),
        maxPdfSizeMb: Math.max(1, Math.min(50, Number(maxMb) || 20)),
        isActive,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`border rounded-xl p-4 sm:p-5 space-y-3.5 transition-colors ${
        isActive ? 'border-[#DFDCD2] bg-[#F8F7F4]' : 'border-[#DFDCD2] bg-[#ECEAE3] opacity-85'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-bold text-[#0B1221]">{isAr ? plan.nameAr : plan.nameEn}</span>
          <span className="text-slate-300">·</span>
          <span className="font-mono text-slate-500">{plan.code}</span>
          <span className="text-slate-300">·</span>
          <span className={isActive ? 'font-semibold text-emerald-700' : 'font-semibold text-slate-500'}>
            {isActive ? (isAr ? 'مفعّلة' : 'Active') : isAr ? 'مخفية' : 'Hidden'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsActive((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] cursor-pointer whitespace-nowrap"
          >
            {isActive ? <Eye className="w-3.5 h-3.5 text-[#966B1D]" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
            <span>{isActive ? (isAr ? 'ظاهرة' : 'Visible') : isAr ? 'مخفية' : 'Hidden'}</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(plan.id)}
            title={isAr ? 'حذف الباقة' : 'Delete Plan'}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'اسم الباقة (عربي)' : 'Name (Arabic)'}
          </label>
          <input
            type="text"
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'اسم الباقة (إنجليزي)' : 'Name (English)'}
          </label>
          <input
            type="text"
            dir="ltr"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'السعر (USD)' : 'Price (USD)'}
          </label>
          <input
            type="number"
            step="0.50"
            min={0}
            dir="ltr"
            value={priceUsd}
            onChange={(e) => setPriceUsd(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'الأرصدة' : 'Credits'}
          </label>
          <input
            type="number"
            min={0}
            dir="ltr"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>

        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}
          </label>
          <input
            type="text"
            value={descriptionAr}
            onChange={(e) => setDescriptionAr(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div className="lg:col-span-2">
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}
          </label>
          <input
            type="text"
            dir="ltr"
            value={descriptionEn}
            onChange={(e) => setDescriptionEn(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            {isAr ? 'الدورة / الأيام' : 'Interval / Days'}
          </label>
          <div className="flex gap-1.5">
            <select
              value={billingInterval}
              onChange={(e) => setBillingInterval(e.target.value as 'monthly' | 'annual' | 'custom')}
              className="w-1/2 px-1.5 py-1.5 text-[11px] bg-white border border-[#D4D0C5] rounded-lg"
            >
              <option value="monthly">{isAr ? 'شهري' : 'Mo'}</option>
              <option value="annual">{isAr ? 'سنوي' : 'Yr'}</option>
              <option value="custom">{isAr ? 'مخصص' : 'Cust'}</option>
            </select>
            <input
              type="number"
              min={1}
              dir="ltr"
              value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)}
              className="w-1/2 px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D0C5] rounded-lg"
            />
          </div>
        </div>
        <div className="flex items-end gap-2">
          <div className="w-20">
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              {isAr ? 'الحجم MB' : 'Max MB'}
            </label>
            <input
              type="number"
              min={1}
              max={50}
              dir="ltr"
              value={maxMb}
              onChange={(e) => setMaxMb(e.target.value)}
              className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D0C5] rounded-lg"
            />
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] rounded-lg hover:bg-[#16223B] cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5 text-[#D9AE57]" />
            <span>{saving ? '...' : isAr ? 'حفظ' : 'Save'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

function PackageEditorRow({
  locale,
  pkg,
  onSave,
  onDelete,
}: {
  locale: LocaleCode;
  pkg: CreditPackage;
  onSave: (
    pkgId: number,
    patch: Partial<Pick<CreditPackage, 'nameAr' | 'nameEn' | 'priceCents' | 'creditsAmount' | 'isActive'>>
  ) => Promise<void>;
  onDelete: (pkgId: number) => Promise<void>;
}) {
  const isAr = locale === 'ar';
  const [nameAr, setNameAr] = useState(pkg.nameAr);
  const [nameEn, setNameEn] = useState(pkg.nameEn);
  const [priceUsd, setPriceUsd] = useState((pkg.priceCents / 100).toFixed(2));
  const [credits, setCredits] = useState(String(pkg.creditsAmount));
  const [isActive, setIsActive] = useState(pkg.isActive);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setNameAr(pkg.nameAr);
    setNameEn(pkg.nameEn);
    setPriceUsd((pkg.priceCents / 100).toFixed(2));
    setCredits(String(pkg.creditsAmount));
    setIsActive(pkg.isActive);
  }, [pkg]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(pkg.id, {
        nameAr,
        nameEn,
        priceCents: Math.max(0, Math.round(Number(priceUsd) * 100)),
        creditsAmount: Math.max(1, Number(credits) || 1),
        isActive,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className={`border rounded-xl p-4 space-y-3 ${
        isActive ? 'border-[#DFDCD2] bg-[#F8F7F4]' : 'border-[#DFDCD2] bg-[#ECEAE3] opacity-85'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <span className="font-bold text-[#0B1221] truncate">{isAr ? pkg.nameAr : pkg.nameEn}</span>
          <span className="text-slate-300">·</span>
          <span className="font-mono text-slate-500">{pkg.code}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsActive((v) => !v)}
            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-white border border-[#DFDCD2] rounded-lg hover:bg-[#F4F3EF] cursor-pointer"
          >
            {isActive ? <Eye className="w-3 h-3 text-[#966B1D]" /> : <EyeOff className="w-3 h-3 text-slate-400" />}
            <span>{isActive ? (isAr ? 'مفعّلة' : 'Active') : isAr ? 'مخفية' : 'Hidden'}</span>
          </button>
          <button
            type="button"
            onClick={() => onDelete(pkg.id)}
            title={isAr ? 'حذف الحزمة' : 'Delete Package'}
            className="inline-flex items-center px-2 py-1 text-[11px] font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 items-end">
        <div className="col-span-2">
          <label className="block text-[11px] text-slate-600 mb-1">
            {isAr ? 'الاسم (عربي)' : 'Arabic Name'}
          </label>
          <input
            type="text"
            value={nameAr}
            onChange={(e) => setNameAr(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div className="col-span-2">
          <label className="block text-[11px] text-slate-600 mb-1">
            {isAr ? 'الاسم (إنجليزي)' : 'English Name'}
          </label>
          <input
            type="text"
            dir="ltr"
            value={nameEn}
            onChange={(e) => setNameEn(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-600 mb-1">
            {isAr ? 'السعر (USD)' : 'Price (USD)'}
          </label>
          <input
            type="number"
            step="0.50"
            min={0}
            dir="ltr"
            value={priceUsd}
            onChange={(e) => setPriceUsd(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div>
          <label className="block text-[11px] text-slate-600 mb-1">
            {isAr ? 'الأرصدة' : 'Credits'}
          </label>
          <input
            type="number"
            min={1}
            dir="ltr"
            value={credits}
            onChange={(e) => setCredits(e.target.value)}
            className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-[#D4D0C5] rounded-lg"
          />
        </div>
        <div className="col-span-2">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] rounded-lg hover:bg-[#16223B] cursor-pointer whitespace-nowrap"
          >
            <Check className="w-3.5 h-3.5 text-[#D9AE57]" />
            <span>{saving ? '...' : isAr ? 'حفظ التعديلات' : 'Save Changes'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface SiteDesignSectionProps {
  locale: LocaleCode;
  activeTheme: LandingTheme;
  switchingTheme: LandingTheme | null;
  onSelectTheme: (theme: LandingTheme) => void;
}

function SiteDesignSection({
  locale,
  activeTheme,
  switchingTheme,
  onSelectTheme,
}: SiteDesignSectionProps) {
  const isAr = locale === 'ar';

  const openHomePage = () => {
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const themes: {
    id: LandingTheme;
    title: string;
    subtitle: string;
    description: string;
    highlights: string[];
  }[] = [
    {
      id: 'obsidian_gold',
      title: isAr ? 'أوبسيديان جولد (التصميم الجديد)' : 'Obsidian Gold (New Design)',
      subtitle: isAr ? 'واجهة داكنة فاخرة بالذهبي والأزرق العميق' : 'Dark navy & gold flagship experience',
      description: isAr
        ? 'يتضمن شعار لاماسو، استوديو إطارات QR التفاعلي، معاينة هاتف @mrfcorb، ومعرض الاستخدامات المطبوعة مع قسم الأسئلة الشائعة.'
        : 'Features the Lamassu badge, interactive mini QR frame studio, @mrfcorb phone preview, print gallery, and FAQ conversion band.',
      highlights: isAr
        ? ['خلفية كحلية داكنة #09111D', 'استوديو إطارات QR تفاعلي', 'خطوط Outfit و Tajawal']
        : ['Deep obsidian #09111D canvas', 'Interactive mini QR frame studio', 'Outfit & Tajawal typography'],
    },
    {
      id: 'classic_light',
      title: isAr ? 'كلاسيك لايت (التصميم السابق)' : 'Classic Light (Previous UI)',
      subtitle: isAr ? 'واجهة فاتحة مؤسسية بالرمادي الدافئ والكحلي' : 'Light corporate canvas with navy & gold accents',
      description: isAr
        ? 'التصميم السابق الكامل مع بطاقة تسجيل الدخول المباشرة في الأعلى، 4 قدرات أساسية، جدول الباقات، وحزم الرصيد الإضافية.'
        : 'The previous light layout with an inline sign-in card in the hero, 4 core capabilities, licensing tiers, and add-on credit packs.',
      highlights: isAr
        ? ['خلفية فاتحة دافئة #F4F3EF', 'تسجيل دخول مباشر في الأعلى', 'نفس ميزة البصمة / Passkey']
        : ['Warm light #F4F3EF canvas', 'Inline hero sign-in card', 'Includes Passkey biometric login'],
    },
  ];

  return (
    <div className="space-y-5">
      <div className="bg-white border border-[#DFDCD2] rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-[#966B1D]" />
            <h2 className="text-base font-bold text-[#0B1221]">
              {isAr ? 'تصميم الصفحة الرئيسية' : 'Landing Page Design'}
            </h2>
          </div>
          <p className="text-xs text-slate-600 max-w-2xl">
            {isAr
              ? 'اختر الواجهة التي تظهر للزوار الجدد عند فتح الموقع. يتم تطبيق التغيير فوراً وحفظه لجميع المستخدمين دون التأثير على حساباتهم أو لوحة التحكم.'
              : 'Choose which design visitors see on the home page. Changes save immediately and apply globally without affecting user accounts or dashboards.'}
          </p>
        </div>

        <button
          type="button"
          onClick={openHomePage}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1221] bg-[#F4F3EF] hover:bg-[#ECEAE3] border border-[#D4D0C5] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ExternalLink className="w-3.5 h-3.5 text-[#966B1D]" />
          <span>{isAr ? 'معاينة الصفحة الرئيسية' : 'Preview Home Page'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {themes.map((item) => {
          const isActive = activeTheme === item.id;
          const isBusy = switchingTheme === item.id;
          const isDark = item.id === 'obsidian_gold';

          return (
            <div
              key={item.id}
              onClick={() => {
                if (!isActive && !switchingTheme) onSelectTheme(item.id);
              }}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isActive && !switchingTheme) {
                  e.preventDefault();
                  onSelectTheme(item.id);
                }
              }}
              className={`group rounded-2xl border-2 bg-white overflow-hidden transition-all cursor-pointer focus-visible:outline-2 focus-visible:outline-[#D9AE57] ${
                isActive
                  ? 'border-[#D9AE57] shadow-[0_8px_24px_rgba(11,18,33,0.08)]'
                  : 'border-[#DFDCD2] hover:border-[#B8B1A0]'
              }`}
            >
              {/* Visual Mini Mockup Preview */}
              <div
                className={`p-4 border-b border-[#DFDCD2] ${
                  isDark ? 'bg-[#09111D]' : 'bg-[#F4F3EF]'
                }`}
              >
                <div
                  className={`rounded-xl overflow-hidden border ${
                    isDark
                      ? 'bg-[#0E1828] border-white/10'
                      : 'bg-white border-[#DFDCD2]'
                  }`}
                >
                  {/* Mini Header */}
                  <div
                    className={`px-3 py-2 flex items-center justify-between border-b ${
                      isDark
                        ? 'bg-[#09111D] border-white/10'
                        : 'bg-[#0B1221] border-[#1E2C47]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-[#D9AE57]" />
                      <span className="text-[10px] font-bold text-white tracking-tight">
                        MRF-QR
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-6 h-1.5 rounded-full bg-white/25" />
                      <span className="w-6 h-1.5 rounded-full bg-white/25" />
                      <span
                        className={`w-8 h-3 rounded ${
                          isDark ? 'bg-[#4C82F7]' : 'bg-[#D9AE57]'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Mini Hero Body */}
                  <div className="p-4 grid grid-cols-12 gap-3 items-center min-h-[126px]">
                    <div className="col-span-7 space-y-2">
                      <div
                        className={`h-2.5 w-4/5 rounded ${
                          isDark ? 'bg-white/85' : 'bg-[#0B1221]/85'
                        }`}
                      />
                      <div
                        className={`h-2.5 w-3/5 rounded ${
                          isDark ? 'bg-[#D7B46A]' : 'bg-[#D9AE57]'
                        }`}
                      />
                      <div
                        className={`h-1.5 w-full rounded mt-2 ${
                          isDark ? 'bg-white/20' : 'bg-slate-300'
                        }`}
                      />
                      <div
                        className={`h-1.5 w-4/5 rounded ${
                          isDark ? 'bg-white/15' : 'bg-slate-200'
                        }`}
                      />
                      <div className="flex items-center gap-2 pt-2">
                        <span
                          className={`h-4 w-16 rounded ${
                            isDark ? 'bg-[#4C82F7]' : 'bg-[#0B1221]'
                          }`}
                        />
                        <span
                          className={`h-4 w-12 rounded border ${
                            isDark
                              ? 'border-white/20 bg-white/5'
                              : 'border-[#D4D0C5] bg-white'
                          }`}
                        />
                      </div>
                    </div>

                    <div className="col-span-5">
                      {isDark ? (
                        <div className="rounded-lg border border-[#D7B46A]/40 bg-[#121F33] p-2.5 space-y-2">
                          <div className="w-10 h-10 mx-auto rounded bg-white p-1 grid grid-cols-3 gap-0.5">
                            <span className="bg-[#0B1221]" />
                            <span className="bg-transparent" />
                            <span className="bg-[#0B1221]" />
                            <span className="bg-transparent" />
                            <span className="bg-[#0B1221]" />
                            <span className="bg-[#0B1221]" />
                            <span className="bg-[#0B1221]" />
                            <span className="bg-[#0B1221]" />
                            <span className="bg-transparent" />
                          </div>
                          <div className="h-2 w-14 mx-auto rounded bg-[#D7B46A]/80" />
                        </div>
                      ) : (
                        <div className="rounded-lg border border-[#DFDCD2] bg-[#FAF9F6] p-2.5 space-y-1.5">
                          <div className="h-2 w-12 rounded bg-[#0B1221]/80" />
                          <div className="h-3.5 w-full rounded bg-white border border-[#DFDCD2]" />
                          <div className="h-3.5 w-full rounded bg-white border border-[#DFDCD2]" />
                          <div className="h-4 w-full rounded bg-[#0B1221]" />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card Copy & Action */}
              <div className="p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-bold text-[#0B1221]">{item.title}</h3>
                      <p className="text-[11px] font-medium text-[#966B1D]">{item.subtitle}</p>
                    </div>
                    {isActive && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{isAr ? 'مُفعّل حالياً' : 'Active'}</span>
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">{item.description}</p>

                  <div className="pt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                    {item.highlights.map((h) => (
                      <span key={h} className="inline-flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#D9AE57]" />
                        <span>{h}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    disabled={isActive || Boolean(switchingTheme)}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectTheme(item.id);
                    }}
                    className={`w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-bold rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#F4F3EF] text-[#0B1221] border border-[#D4D0C5] cursor-default'
                        : 'bg-[#0B1221] text-[#F5F2EB] hover:bg-[#16223B] cursor-pointer'
                    }`}
                  >
                    {isActive ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{isAr ? 'هذا التصميم ظاهر الآن للزوار' : 'Currently Live for Visitors'}</span>
                      </>
                    ) : isBusy ? (
                      <span>{isAr ? 'جاري التبديل...' : 'Applying...'}</span>
                    ) : (
                      <span>
                        {isAr ? 'تفعيل هذا التصميم' : 'Activate This Design'}
                      </span>
                    )}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

