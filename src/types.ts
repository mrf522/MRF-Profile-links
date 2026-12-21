export type LocaleCode = 'ar' | 'en';

export interface UserSummary {
  user: {
    id: number;
    uuid: string;
    email: string;
    status: 'active' | 'suspended';
    createdAt: string;
  } | null;
  profile: {
    userId: number;
    fullName: string;
    phoneNumber?: string | null;
    phoneVerifiedAt?: string | null;
    companyName: string | null;
    preferredLocale: LocaleCode;
    timezone: string;
    updatedAt: string;
  } | null;
  wallet: {
    userId: number;
    trialCreditsBalance: number;
    subscriptionCreditsBalance: number;
    purchasedCreditsBalance: number;
    lifetimeCreditsConsumed: number;
    version: number;
    updatedAt: string;
  } | null;
  hasActivatedSerial?: boolean;
  serialActivationsCount?: number;
  activeSubscription: {
    id: number;
    planId: number;
    status: string;
    sourceType: string;
    startsAt: string;
    endsAt: string;
    plan: SubscriptionPlan;
  } | null;
  latestSubscription: {
    id: number;
    planId: number;
    status: string;
    sourceType: string;
    startsAt: string;
    endsAt: string;
    plan: SubscriptionPlan | null;
  } | null;
}

export interface PasskeyItem {
  id: number;
  label: string;
  deviceType: 'singleDevice' | 'multiDevice';
  backedUp: boolean;
  transports: string[];
  createdAt: string;
  lastUsedAt: string | null;
}

export interface SubscriptionPlan {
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

export interface CreditPackage {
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

export interface PdfDocumentItem {
  id: number;
  documentToken: string;
  title: string;
  originalFilename: string;
  fileSizeBytes: number;
  versionNumber: number;
  isPasswordProtected: boolean;
  status: 'active' | 'disabled_by_user' | 'disabled_by_admin' | 'deleted';
  replacedAt: string | null;
  createdAt: string;
  updatedAt: string;
  qr: {
    id: number;
    publicUrl: string;
    targetPath: string;
    foregroundHex: string;
    backgroundHex: string;
    errorCorrection: 'L' | 'M' | 'Q' | 'H';
    totalScans: number;
    lastScannedAt: string | null;
    isActive: boolean;
  } | null;
}

export type AnalyticsRange = '7d' | '30d' | '90d' | 'all';

export interface PeakHourPoint {
  hour: number;
  count: number;
}

export interface PdfTimeSeriesPoint {
  date: string;
  scans: number;
}

export interface BioTimeSeriesPoint {
  date: string;
  views: number;
  qrScans: number;
  clicks: number;
  inquiries: number;
}

export interface QrAnalyticsData {
  range?: AnalyticsRange;
  totalScans: number;
  uniqueVisitors: number;
  devices: Record<string, number>;
  osCounts: Record<string, number>;
  browserCounts?: Record<string, number>;
  refererCounts?: Record<string, number>;
  timeSeries?: PdfTimeSeriesPoint[];
  peakHours?: PeakHourPoint[];
  recentEvents: {
    id: number;
    deviceType: string;
    osFamily: string;
    browserFamily: string;
    refererHost: string | null;
    scannedAt: string;
  }[];
}

export interface CreditTransactionItem {
  id: number;
  walletBucket: 'trial' | 'subscription' | 'purchased';
  transactionType: string;
  amountDelta: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
}

export interface SerialActivationItem {
  id: number;
  maskedHint: string;
  serialType: string;
  grantedCredits: number;
  activatedAt: string;
}

export interface OrderItem {
  id: number;
  orderNumber: string;
  orderType: string;
  amountCents: number;
  currency: string;
  status: string;
  createdAt: string;
}

export type LandingTheme = 'obsidian_gold' | 'classic_light';
export type OtpProvider = 'whatsapp-sms' | 'whatsapp' | 'sms';

export interface OtpPublicConfig {
  configured: boolean;
  provider: OtpProvider;
  requiredOnRegister: boolean;
}

export interface SalesSettings {
  whatsappNumber: string;
  telegramHandle: string;
  paymentInstructionsAr: string;
  paymentInstructionsEn: string;
  merchantQrImageUrl?: string | null;
  merchantQrLabelAr?: string;
  merchantQrLabelEn?: string;
  landingTheme?: LandingTheme;
  otpProvider?: OtpProvider;
  requirePhoneOtpOnRegister?: boolean;
  updatedAt?: string;
}

export interface SerialOrderRequestItem {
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

export type BioLinkIconKey =
  | 'auto'
  | 'whatsapp'
  | 'instagram'
  | 'facebook'
  | 'telegram'
  | 'phone'
  | 'map'
  | 'youtube'
  | 'tiktok'
  | 'x'
  | 'linkedin'
  | 'snapchat'
  | 'pdf'
  | 'video'
  | 'audio'
  | 'email'
  | 'website';

export type BioButtonStyle = 'sharp' | 'soft' | 'pill';
export type BioButtonDesign = 'glass' | 'solid' | 'outline' | 'vibrant';
export type BioAvatarShape = 'circle' | 'square' | 'banner';

export type BioBlockType =
  | 'link'
  | 'header'
  | 'video_embed'
  | 'audio_embed'
  | 'pdf_document'
  | 'inquiry_form'
  | 'qr_code';

export type BioInquiryStatus = 'new' | 'handled';

export interface BioInquiryItem {
  id: number;
  bioLinkId: number | null;
  linkTitle: string | null;
  senderName: string;
  senderContact: string;
  message: string;
  status: BioInquiryStatus;
  createdAt: string;
}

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

export interface BioProfile {
  id: number;
  userId: number;
  handle: string;
  displayName: string;
  headline: string;
  bioText: string;
  avatarUrl: string | null;
  avatarShape?: BioAvatarShape;
  avatarSize?: number;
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

export interface BioLinkItem {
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
  embedUrl?: string | null;
  embedProvider?: 'youtube' | 'vimeo' | 'spotify' | 'direct_video' | null;
  pdfStatus?: string | null;
  resolvedUrl?: string;
}

export interface BioActivePdfOption {
  id: number;
  title: string;
  documentToken: string;
  publicUrl: string;
}

export interface BioPublicPayload {
  profile: {
    handle: string;
    displayName: string;
    headline: string;
    bioText: string;
    avatarUrl: string | null;
    avatarShape?: BioAvatarShape;
    avatarSize?: number;
    themePreset: BioThemePreset;
    buttonStyle: BioButtonStyle;
    buttonDesign?: BioButtonDesign;
    cardShadow?: BioCardShadow;
    backgroundEffect?: BioBackgroundEffect;
    customAccentHex?: string | null;
    socialLinks: BioSocialItem[];
    vcardAvailable: boolean;
    vcardSummary: {
      company: string;
      jobTitle: string;
      location: string;
    };
  };
  links: Array<{
    id: number;
    blockType: BioBlockType;
    iconKey?: string | null;
    title: string;
    subtitle: string;
    url: string;
    embedUrl: string | null;
    embedProvider: 'youtube' | 'vimeo' | 'spotify' | 'direct_video' | null;
    isHighlighted: boolean;
  }>;
  publicUrl: string;
}

export interface BioAnalyticsData {
  range?: AnalyticsRange;
  totalViews: number;
  directViews: number;
  qrScans: number;
  linkClicks: number;
  vcardDownloads: number;
  totalInquiries?: number;
  unreadInquiries?: number;
  uniqueVisitors: number;
  ctrPercent: number;
  devices: Record<string, number>;
  osCounts: Record<string, number>;
  browserCounts: Record<string, number>;
  refererCounts: Record<string, number>;
  timeSeries?: BioTimeSeriesPoint[];
  peakHours?: PeakHourPoint[];
  linkBreakdown: Array<{
    id: number;
    title: string;
    blockType: BioBlockType;
    clicks: number;
    isActive: boolean;
  }>;
  recentEvents: Array<{
    id: number;
    eventType: 'view' | 'qr_scan' | 'link_click' | 'vcard_download';
    linkTitle: string | null;
    deviceType: string;
    osFamily: string;
    browserFamily: string;
    refererHost: string | null;
    createdAt: string;
  }>;
}

export interface HostingerStorageStatus {
  enabled: boolean;
  mode: 'ftp' | 'http' | 'local';
  publicHost: string | null;
}
