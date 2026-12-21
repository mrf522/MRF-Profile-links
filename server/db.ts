import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { RowDataPacket } from 'mysql2/promise';
import { PRIVATE_STORAGE_ROOT } from './storage.ts';
import {
  ensureMySqlSchema,
  getMySqlPool,
  isMySqlConfigured,
  isMySqlConnectionLimitError,
  loadStateFromMySql,
  persistDiffToMySql,
} from './mysql.ts';

export type LocaleCode = 'ar' | 'en';
export type SubscriptionStatus = 'active' | 'expired' | 'cancelled' | 'revoked';
export type WalletBucket = 'trial' | 'subscription' | 'purchased';
export type SerialType =
  | 'monthly_subscription'
  | 'annual_subscription'
  | 'credit_package'
  | 'promotional'
  | 'custom';
export type SerialStatus = 'unused' | 'redeemed' | 'revoked' | 'expired';

export interface UserRecord {
  id: number;
  uuid: string;
  email: string;
  passwordHash: string;
  status: 'active' | 'suspended';
  failedLoginAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface UserProfileRecord {
  userId: number;
  fullName: string;
  phoneNumber?: string | null;
  phoneVerifiedAt?: string | null;
  companyName: string | null;
  preferredLocale: LocaleCode;
  timezone: string;
  updatedAt: string;
}

export interface SubscriptionPlanRecord {
  id: number;
  code: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  billingInterval: 'monthly' | 'annual' | 'custom';
  durationDays: number;
  priceCents: number;
  currency: string;
  creditsPerCycle: number;
  maxPdfSizeMb: number;
  isActive: boolean;
  sortOrder: number;
}

export interface SubscriptionRecord {
  id: number;
  userId: number;
  planId: number;
  status: SubscriptionStatus;
  sourceType: 'payment' | 'serial' | 'admin_grant';
  sourceReferenceId: number | null;
  startsAt: string;
  endsAt: string;
  autoRenew: boolean;
  createdAt: string;
}

export interface CreditWalletRecord {
  userId: number;
  trialCreditsBalance: number;
  subscriptionCreditsBalance: number;
  purchasedCreditsBalance: number;
  lifetimeCreditsConsumed: number;
  version: number;
  updatedAt: string;
}

export interface CreditTransactionRecord {
  id: number;
  userId: number;
  walletBucket: WalletBucket;
  transactionType:
    | 'trial_grant'
    | 'subscription_grant'
    | 'subscription_cycle_reset'
    | 'package_purchase'
    | 'serial_grant'
    | 'pdf_consume'
    | 'refund'
    | 'admin_adjustment';
  amountDelta: number;
  balanceAfter: number;
  referenceType: string | null;
  referenceId: number | null;
  idempotencyKey: string;
  note: string | null;
  createdAt: string;
}

export interface CreditPackageRecord {
  id: number;
  code: string;
  nameAr: string;
  nameEn: string;
  creditsAmount: number;
  priceCents: number;
  currency: string;
  isActive: boolean;
  sortOrder: number;
}

export interface SerialBatchRecord {
  id: number;
  batchCode: string;
  serialType: SerialType;
  quantity: number;
  label: string;
  createdAt: string;
}

export interface SerialNumberRecord {
  id: number;
  batchId: number | null;
  serialHash: string;
  maskedHint: string;
  serialType: SerialType;
  targetPlanId: number | null;
  targetPackageId: number | null;
  customCredits: number | null;
  customDurationDays: number | null;
  status: SerialStatus;
  expiresAt: string | null;
  revokedAt: string | null;
  revocationReason: string | null;
  createdAt: string;
}

export interface SerialActivationRecord {
  id: number;
  serialId: number;
  userId: number;
  grantedSubscriptionId: number | null;
  grantedCredits: number;
  ipAddressHash: string;
  activatedAt: string;
}

export interface OrderRecord {
  id: number;
  orderNumber: string;
  userId: number;
  orderType: 'subscription' | 'credit_package';
  planId: number | null;
  creditPackageId: number | null;
  amountCents: number;
  currency: string;
  status: 'pending' | 'paid' | 'failed';
  fulfilledAt: string | null;
  createdAt: string;
}

export interface PaymentRecord {
  id: number;
  orderId: number;
  userId: number;
  provider: string;
  providerTransactionId: string;
  amountCents: number;
  currency: string;
  status: 'initiated' | 'succeeded' | 'failed';
  paidAt: string | null;
}

export interface PaymentWebhookEventRecord {
  id: number;
  provider: string;
  providerEventId: string;
  eventType: string;
  processingStatus: 'processed' | 'ignored';
  processedAt: string;
}

export interface StorageProviderRecord {
  id: number;
  code: string;
  driver: 'local' | 's3';
  displayName: string;
  isActiveForWrites: boolean;
  isReadable: boolean;
  usedBytes: number;
  quotaBytes: number;
}

export interface PdfDocumentRecord {
  id: number;
  userId: number;
  documentToken: string;
  title: string;
  originalFilename: string;
  storageProviderId: number;
  storageKey: string;
  mimeType: string;
  fileSizeBytes: number;
  sha256Hash: string;
  versionNumber: number;
  isPasswordProtected: boolean;
  accessPasswordHash: string | null;
  status: 'active' | 'disabled_by_user' | 'disabled_by_admin' | 'deleted';
  creditTransactionId: number | null;
  replacedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface QrCodeRecord {
  id: number;
  pdfDocumentId: number;
  targetPath: string;
  foregroundHex: string;
  backgroundHex: string;
  errorCorrection: 'L' | 'M' | 'Q' | 'H';
  totalScans: number;
  lastScannedAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface QrScanEventRecord {
  id: number;
  qrCodeId: number;
  pdfDocumentId: number;
  visitorIpHash: string;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  osFamily: string;
  browserFamily: string;
  refererHost: string | null;
  scannedAt: string;
}

export interface AuditLogRecord {
  id: number;
  actorType: 'admin' | 'user' | 'system' | 'webhook';
  actorId: number | null;
  action: string;
  targetType: string | null;
  targetId: number | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface RateLimitRecord {
  bucketKey: string;
  attempts: number;
  windowResetAt: string;
  blockedUntil: string | null;
}

export interface AdminConfigRecord {
  claimedPasscodeHash: string | null;
  claimedAt: string | null;
  preferredLocale: LocaleCode;
}

export type LandingTheme = 'obsidian_gold' | 'classic_light';
export type OtpProvider = 'whatsapp-sms' | 'whatsapp' | 'sms';

export interface SalesSettingsRecord {
  whatsappNumber: string;
  telegramHandle: string;
  paymentInstructionsAr: string;
  paymentInstructionsEn: string;
  merchantQrImageUrl: string | null;
  merchantQrLabelAr: string;
  merchantQrLabelEn: string;
  landingTheme: LandingTheme;
  otpProvider?: OtpProvider;
  requirePhoneOtpOnRegister?: boolean;
  updatedAt: string;
}

export interface SerialOrderRequestRecord {
  id: number;
  orderCode: string;
  userId: number;
  itemType: 'plan' | 'credit_package';
  itemId: number;
  itemCode: string;
  itemTitleAr: string;
  itemTitleEn: string;
  amountCents: number;
  currency: string;
  note: string;
  status: 'pending' | 'fulfilled' | 'cancelled';
  fulfillmentMode: 'issue_code' | 'activate_directly' | null;
  issuedSerialId: number | null;
  issuedSerialHint: string | null;
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export type BioThemePreset =
  | 'dark_espresso'
  | 'editorial_ivory'
  | 'obsidian_gold'
  | 'cobalt_studio'
  | 'forest_slate'
  | 'pure_monochrome'
  | 'royal_emerald'
  | 'aurora_indigo'
  | 'crimson_velvet'
  | 'cyber_slate'
  | 'desert_sand'
  | 'ocean_breeze'
  | 'rose_quartz'
  | 'arctic_frost';
export type BioButtonStyle = 'sharp' | 'soft' | 'pill';
export type BioCardShadow = 'none' | 'soft' | 'elevated' | 'hard' | 'glow';
export type BioBackgroundEffect =
  | 'none'
  | 'aurora'
  | 'mesh_shift'
  | 'particles'
  | 'grid_pulse'
  | 'spotlight'
  | 'waves'
  | 'starfield'
  | 'silk_grain'
  | 'topo_lines'
  | 'carbon_weave'
  | 'prism_glass'
  | 'dot_matrix'
  | 'marble_veins';
export type BioBlockType =
  | 'link'
  | 'header'
  | 'video_embed'
  | 'audio_embed'
  | 'pdf_document'
  | 'inquiry_form'
  | 'qr_code';
export type BioInquiryStatus = 'new' | 'handled';
export type BioSocialPlatform =
  | 'instagram'
  | 'x'
  | 'linkedin'
  | 'youtube'
  | 'tiktok'
  | 'whatsapp'
  | 'telegram'
  | 'github'
  | 'website'
  | 'email';

export interface BioSocialItem {
  platform: BioSocialPlatform;
  url: string;
  label?: string;
}

export interface BioVcardFields {
  email: string;
  phone: string;
  company: string;
  jobTitle: string;
  location: string;
  website: string;
}

export type BioAvatarShape = 'circle' | 'square' | 'banner';
export type BioButtonDesign = 'glass' | 'solid' | 'outline' | 'vibrant';

export interface BioProfileRecord {
  id: number;
  userId: number;
  handle: string;
  displayName: string;
  headline: string;
  bioText: string;
  avatarUrl: string | null;
  avatarShape: BioAvatarShape;
  avatarSize: number;
  themePreset: BioThemePreset;
  buttonStyle: BioButtonStyle;
  buttonDesign?: BioButtonDesign;
  cardShadow?: BioCardShadow;
  backgroundEffect?: BioBackgroundEffect;
  customAccentHex?: string | null;
  qrForegroundHex: string;
  qrBackgroundHex: string;
  qrErrorCorrection: 'L' | 'M' | 'Q' | 'H';
  socialLinks: BioSocialItem[];
  vcardFields: BioVcardFields;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface BioLinkRecord {
  id: number;
  bioProfileId: number;
  blockType: BioBlockType;
  iconKey?: string | null;
  title: string;
  subtitle: string;
  url: string;
  linkedPdfId: number | null;
  isHighlighted: boolean;
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
  sortOrder: number;
  clickCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface BioEventRecord {
  id: number;
  bioProfileId: number;
  bioLinkId: number | null;
  eventType: 'view' | 'qr_scan' | 'link_click' | 'vcard_download';
  visitorIpHash: string;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'bot' | 'unknown';
  osFamily: string;
  browserFamily: string;
  refererHost: string | null;
  createdAt: string;
}

export interface BioInquiryRecord {
  id: number;
  bioProfileId: number;
  bioLinkId: number | null;
  senderName: string;
  senderContact: string;
  message: string;
  status: BioInquiryStatus;
  visitorIpHash: string;
  createdAt: string;
}

export interface UserPasskeyRecord {
  id: number;
  userId: number;
  credentialId: string;
  publicKey: string;
  counter: number;
  deviceType: 'singleDevice' | 'multiDevice';
  backedUp: boolean;
  transports: string[];
  label: string;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface StoreState {
  counters: Record<string, number>;
  adminConfig: AdminConfigRecord;
  salesSettings: SalesSettingsRecord;
  users: UserRecord[];
  userProfiles: UserProfileRecord[];
  subscriptionPlans: SubscriptionPlanRecord[];
  subscriptions: SubscriptionRecord[];
  creditWallets: CreditWalletRecord[];
  creditTransactions: CreditTransactionRecord[];
  creditPackages: CreditPackageRecord[];
  serialBatches: SerialBatchRecord[];
  serialNumbers: SerialNumberRecord[];
  serialActivations: SerialActivationRecord[];
  serialOrderRequests: SerialOrderRequestRecord[];
  orders: OrderRecord[];
  payments: PaymentRecord[];
  paymentWebhookEvents: PaymentWebhookEventRecord[];
  storageProviders: StorageProviderRecord[];
  pdfDocuments: PdfDocumentRecord[];
  qrCodes: QrCodeRecord[];
  qrScanEvents: QrScanEventRecord[];
  bioProfiles: BioProfileRecord[];
  bioLinks: BioLinkRecord[];
  bioEvents: BioEventRecord[];
  bioInquiries: BioInquiryRecord[];
  userPasskeys: UserPasskeyRecord[];
  auditLogs: AuditLogRecord[];
  rateLimits: RateLimitRecord[];
}

const DATA_DIR = path.join(PRIVATE_STORAGE_ROOT, 'data');
const STORE_FILE = path.join(DATA_DIR, 'mrfqr_store.json');

function createInitialState(): StoreState {
  return {
    counters: {
      users: 0,
      subscriptionPlans: 3,
      subscriptions: 0,
      creditTransactions: 0,
      creditPackages: 4,
      serialBatches: 0,
      serialNumbers: 0,
      serialActivations: 0,
      serialOrderRequests: 0,
      orders: 0,
      payments: 0,
      paymentWebhookEvents: 0,
      storageProviders: 2,
      pdfDocuments: 0,
      qrCodes: 0,
      qrScanEvents: 0,
      bioProfiles: 0,
      bioLinks: 0,
      bioEvents: 0,
      bioInquiries: 0,
      userPasskeys: 0,
      auditLogs: 0,
    },
    adminConfig: {
      claimedPasscodeHash: null,
      claimedAt: null,
      preferredLocale: 'ar',
    },
    salesSettings: {
      whatsappNumber: '07729298910',
      telegramHandle: '',
      paymentInstructionsAr:
        'اختر الباقة المطلوبة وامسح رمز QR للتاجر أو تواصل معنا عبر واتساب (07729298910) لإتمام التحويل واستلام كود التفعيل فوراً.',
      paymentInstructionsEn:
        'Select a plan, scan our merchant QR code or message WhatsApp (07729298910) to complete payment and receive your activation serial code immediately.',
      merchantQrImageUrl: null,
      merchantQrLabelAr: 'امسح رمز QR للدفع المباشر (QiCard / المحافظ الإلكترونية)',
      merchantQrLabelEn: 'Scan Merchant QR Code to Pay (QiCard)',
      landingTheme: 'obsidian_gold',
      otpProvider: 'whatsapp-sms',
      requirePhoneOtpOnRegister: true,
      updatedAt: new Date().toISOString(),
    },
    users: [],
    userProfiles: [],
    subscriptionPlans: [
      {
        id: 1,
        code: 'starter',
        nameAr: 'الباقة الأساسية',
        nameEn: 'Starter',
        descriptionAr: 'مثالية للأفراد والشركات الناشئة — 30 رصيد شهرياً',
        descriptionEn: 'Ideal for individuals & early teams — 30 monthly credits',
        billingInterval: 'monthly',
        durationDays: 30,
        priceCents: 300,
        currency: 'USD',
        creditsPerCycle: 30,
        maxPdfSizeMb: 20,
        isActive: true,
        sortOrder: 1,
      },
      {
        id: 2,
        code: 'pro',
        nameAr: 'الباقة الاحترافية',
        nameEn: 'Pro',
        descriptionAr: 'للأعمال النامية والحملات المتعددة — 100 رصيد شهرياً',
        descriptionEn: 'For growing operations & campaigns — 100 monthly credits',
        billingInterval: 'monthly',
        durationDays: 30,
        priceCents: 700,
        currency: 'USD',
        creditsPerCycle: 100,
        maxPdfSizeMb: 35,
        isActive: true,
        sortOrder: 2,
      },
      {
        id: 3,
        code: 'business',
        nameAr: 'باقة الأعمال',
        nameEn: 'Business',
        descriptionAr: 'للمؤسسات والجهات ذات الاستخدام المكثف — 300 رصيد شهرياً',
        descriptionEn: 'For high-volume teams & enterprises — 300 monthly credits',
        billingInterval: 'monthly',
        durationDays: 30,
        priceCents: 1500,
        currency: 'USD',
        creditsPerCycle: 300,
        maxPdfSizeMb: 50,
        isActive: true,
        sortOrder: 3,
      },
    ],
    subscriptions: [],
    creditWallets: [],
    creditTransactions: [],
    creditPackages: [
      {
        id: 1,
        code: 'pack_20',
        nameAr: 'حزمة 20 رصيد إضافي',
        nameEn: '20 Credits Pack',
        creditsAmount: 20,
        priceCents: 300,
        currency: 'USD',
        isActive: true,
        sortOrder: 1,
      },
      {
        id: 2,
        code: 'pack_50',
        nameAr: 'حزمة 50 رصيد إضافي',
        nameEn: '50 Credits Pack',
        creditsAmount: 50,
        priceCents: 600,
        currency: 'USD',
        isActive: true,
        sortOrder: 2,
      },
      {
        id: 3,
        code: 'pack_100',
        nameAr: 'حزمة 100 رصيد إضافي',
        nameEn: '100 Credits Pack',
        creditsAmount: 100,
        priceCents: 1000,
        currency: 'USD',
        isActive: true,
        sortOrder: 3,
      },
      {
        id: 4,
        code: 'pack_500',
        nameAr: 'حزمة 500 رصيد إضافي',
        nameEn: '500 Credits Pack',
        creditsAmount: 500,
        priceCents: 4000,
        currency: 'USD',
        isActive: true,
        sortOrder: 4,
      },
    ],
    serialBatches: [],
    serialNumbers: [],
    serialActivations: [],
    serialOrderRequests: [],
    orders: [],
    payments: [],
    paymentWebhookEvents: [],
    storageProviders: [
      {
        id: 1,
        code: 'hostinger_local',
        driver: 'local',
        displayName: 'Hostinger Local Private Disk',
        isActiveForWrites: true,
        isReadable: true,
        usedBytes: 0,
        quotaBytes: 5 * 1024 * 1024 * 1024,
      },
      {
        id: 2,
        code: 's3_compatible',
        driver: 's3',
        displayName: 'S3-Compatible Object Storage (Ready for Cloud Scale)',
        isActiveForWrites: false,
        isReadable: false,
        usedBytes: 0,
        quotaBytes: 100 * 1024 * 1024 * 1024,
      },
    ],
    pdfDocuments: [],
    qrCodes: [],
    qrScanEvents: [],
    bioProfiles: [],
    bioLinks: [],
    bioEvents: [],
    bioInquiries: [],
    userPasskeys: [],
    auditLogs: [],
    rateLimits: [],
  };
}

class StoreManager {
  private state: StoreState | null = null;
  private mutex: Promise<void> = Promise.resolve();
  private activeCounters: Record<string, number> | null = null;

  private ensureLocalState(): StoreState {
    if (this.state) return this.state;
    fs.mkdirSync(DATA_DIR, { recursive: true, mode: 0o750 });
    this.state = this.loadLocalState();
    return this.state;
  }

  private loadLocalState(): StoreState {
    if (!fs.existsSync(STORE_FILE)) {
      const initial = createInitialState();
      this.persistSync(initial);
      return initial;
    }
    try {
      const raw = fs.readFileSync(STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<StoreState>;
      const defaults = createInitialState();
      return {
        ...defaults,
        ...parsed,
        counters: {
          ...defaults.counters,
          ...(parsed.counters ?? {}),
        },
        adminConfig: {
          ...defaults.adminConfig,
          ...(parsed.adminConfig ?? {}),
        },
        salesSettings: {
          ...defaults.salesSettings,
          ...(parsed.salesSettings ?? {}),
          landingTheme:
            parsed.salesSettings?.landingTheme === 'classic_light'
              ? 'classic_light'
              : 'obsidian_gold',
          otpProvider:
            parsed.salesSettings?.otpProvider === 'whatsapp' ||
            parsed.salesSettings?.otpProvider === 'sms' ||
            parsed.salesSettings?.otpProvider === 'whatsapp-sms'
              ? parsed.salesSettings.otpProvider
              : 'whatsapp-sms',
          requirePhoneOtpOnRegister:
            typeof parsed.salesSettings?.requirePhoneOtpOnRegister === 'boolean'
              ? parsed.salesSettings.requirePhoneOtpOnRegister
              : true,
        },
        serialOrderRequests: parsed.serialOrderRequests ?? [],
        bioProfiles: (parsed.bioProfiles ?? []).map((bp) => ({
          ...bp,
          avatarShape:
            bp.avatarShape === 'square' || bp.avatarShape === 'banner' ? bp.avatarShape : 'circle',
          avatarSize:
            typeof bp.avatarSize === 'number' && Number.isFinite(bp.avatarSize)
              ? Math.min(180, Math.max(64, Math.round(bp.avatarSize)))
              : 96,
          buttonDesign: bp.buttonDesign || 'glass',
          cardShadow: bp.cardShadow || 'soft',
          backgroundEffect: bp.backgroundEffect || 'none',
          customAccentHex: bp.customAccentHex || null,
        })),
        bioLinks: parsed.bioLinks ?? [],
        bioEvents: parsed.bioEvents ?? [],
        bioInquiries: parsed.bioInquiries ?? [],
        userPasskeys: parsed.userPasskeys ?? [],
      };
    } catch {
      const initial = createInitialState();
      this.persistSync(initial);
      return initial;
    }
  }

  private persistSync(snapshot: StoreState): void {
    const tmpFile = `${STORE_FILE}.${crypto.randomBytes(6).toString('hex')}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(snapshot, null, 2), { mode: 0o640 });
    fs.renameSync(tmpFile, STORE_FILE);
  }

  public nextId(table: keyof StoreState['counters']): number {
    const counters = this.activeCounters ?? this.ensureLocalState().counters;
    counters[table] = (counters[table] ?? 0) + 1;
    return counters[table];
  }

  private lastMySqlSnapshot: StoreState | null = null;
  private lastMySqlLoadedAt = 0;
  private inFlightMySqlRead: Promise<StoreState> | null = null;
  private readonly mysqlReadCacheTtlMs = 15000;

  private cloneState(state: StoreState): StoreState {
    return JSON.parse(JSON.stringify(state)) as StoreState;
  }

  private async loadMySqlSnapshotSingleFlight(): Promise<StoreState> {
    if (this.inFlightMySqlRead) {
      return this.inFlightMySqlRead;
    }

    const loadPromise = (async () => {
      const defaults = createInitialState();
      await ensureMySqlSchema(defaults);
      const pool = getMySqlPool();
      const conn = await pool.getConnection();
      try {
        const state = await loadStateFromMySql(conn, defaults);
        this.lastMySqlSnapshot = this.cloneState(state);
        this.lastMySqlLoadedAt = Date.now();
        return state;
      } finally {
        conn.release();
      }
    })();

    this.inFlightMySqlRead = loadPromise;
    try {
      return await loadPromise;
    } finally {
      if (this.inFlightMySqlRead === loadPromise) {
        this.inFlightMySqlRead = null;
      }
    }
  }

  public async read<T>(fn: (state: StoreState) => Promise<T> | T): Promise<T> {
    if (isMySqlConfigured()) {
      const now = Date.now();
      if (this.lastMySqlSnapshot && now - this.lastMySqlLoadedAt < this.mysqlReadCacheTtlMs) {
        return fn(this.cloneState(this.lastMySqlSnapshot));
      }
      try {
        const state = await this.loadMySqlSnapshotSingleFlight();
        return fn(this.cloneState(state));
      } catch (err) {
        if (this.lastMySqlSnapshot && isMySqlConnectionLimitError(err)) {
          return fn(this.cloneState(this.lastMySqlSnapshot));
        }
        throw err;
      }
    }
    return fn(this.ensureLocalState());
  }

  // Serialized atomic transaction boundary (MySQL START TRANSACTION + GET_LOCK or local mutex)
  public async withTransaction<T>(fn: (state: StoreState) => Promise<T> | T): Promise<T> {
    let release!: () => void;
    const nextLock = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = this.mutex;
    this.mutex = prev.then(() => nextLock);
    await prev;

    if (isMySqlConfigured()) {
      const defaults = createInitialState();
      let conn: Awaited<ReturnType<ReturnType<typeof getMySqlPool>['getConnection']>> | null = null;
      let lockAcquired = false;
      try {
        await ensureMySqlSchema(defaults);
        const pool = getMySqlPool();
        conn = await pool.getConnection();
        const [lockRows] = await conn.query<RowDataPacket[]>(
          "SELECT GET_LOCK('mrfqr_write_tx', 15) AS acquired"
        );
        if (Number(lockRows[0]?.acquired) !== 1) {
          throw new Error('Database busy, please try again.');
        }
        lockAcquired = true;
        await conn.beginTransaction();
        const state = await loadStateFromMySql(conn, defaults);
        const before = JSON.parse(JSON.stringify(state)) as StoreState;
        this.activeCounters = state.counters;
        const result = await fn(state);
        await persistDiffToMySql(conn, before, state);
        await conn.commit();
        this.lastMySqlSnapshot = this.cloneState(state);
        this.lastMySqlLoadedAt = Date.now();
        return result;
      } catch (error) {
        if (conn) {
          await conn.rollback().catch(() => {});
        }
        throw error;
      } finally {
        this.activeCounters = null;
        if (conn) {
          if (lockAcquired) {
            await conn.query("SELECT RELEASE_LOCK('mrfqr_write_tx')").catch(() => {});
          }
          conn.release();
        }
        release();
      }
    }

    const localState = this.ensureLocalState();
    const backup = JSON.stringify(localState);
    this.activeCounters = localState.counters;
    try {
      const result = await fn(localState);
      this.persistSync(localState);
      return result;
    } catch (error) {
      this.state = JSON.parse(backup) as StoreState;
      throw error;
    } finally {
      this.activeCounters = null;
      release();
    }
  }
}

export const db = new StoreManager();
