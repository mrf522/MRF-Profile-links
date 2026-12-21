import type {
  BioBackgroundEffect,
  BioBlockType,
  BioButtonDesign,
  BioButtonStyle,
  BioCardShadow,
  BioLinkIconKey,
  BioProfile,
  BioSocialPlatform,
  BioThemePreset,
  LocaleCode,
} from '../types';

export interface BioThemeConfig {
  id: BioThemePreset;
  nameAr: string;
  nameEn: string;
  pageBg: string;
  pageGradient?: string;
  surfaceBg: string;
  surfaceHoverBg: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  accentBg: string;
  accentText: string;
  socialBg: string;
  socialText: string;
  swatchColors: [string, string, string];
  isDark: boolean;
}

export const BIO_THEMES: Record<BioThemePreset, BioThemeConfig> = {
  dark_espresso: {
    id: 'dark_espresso',
    nameAr: 'الداكن الفاخر',
    nameEn: 'Midnight Espresso',
    pageBg: '#070708',
    pageGradient:
      'radial-gradient(ellipse 110% 45% at 50% 0%, rgba(72, 43, 35, 0.72) 0%, rgba(28, 20, 19, 0.45) 48%, #070708 100%)',
    surfaceBg: '#040405',
    surfaceHoverBg: '#121215',
    cardBorder: '#1D1B1A',
    textPrimary: '#FFFFFF',
    textSecondary: '#B3B1AF',
    accentBg: '#FFFFFF',
    accentText: '#09090B',
    socialBg: '#141313',
    socialText: '#FFFFFF',
    swatchColors: ['#34211C', '#040405', '#FFFFFF'],
    isDark: true,
  },
  editorial_ivory: {
    id: 'editorial_ivory',
    nameAr: 'عاجي تحريري',
    nameEn: 'Editorial Ivory',
    pageBg: '#F8F7F4',
    surfaceBg: '#FFFFFF',
    surfaceHoverBg: '#F1EFEA',
    cardBorder: '#E2DFD7',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    accentBg: '#1E40AF',
    accentText: '#FFFFFF',
    socialBg: '#ECEAE3',
    socialText: '#0F172A',
    swatchColors: ['#F8F7F4', '#FFFFFF', '#1E40AF'],
    isDark: false,
  },
  obsidian_gold: {
    id: 'obsidian_gold',
    nameAr: 'أوبسيديان وذهبي',
    nameEn: 'Obsidian Gold',
    pageBg: '#0B1221',
    surfaceBg: '#121C31',
    surfaceHoverBg: '#192642',
    cardBorder: '#1E2C47',
    textPrimary: '#F5F2EB',
    textSecondary: '#CBD5E1',
    accentBg: '#D9AE57',
    accentText: '#0B1221',
    socialBg: '#192642',
    socialText: '#D9AE57',
    swatchColors: ['#0B1221', '#121C31', '#D9AE57'],
    isDark: true,
  },
  cobalt_studio: {
    id: 'cobalt_studio',
    nameAr: 'أستوديو كوبالت',
    nameEn: 'Cobalt Studio',
    pageBg: '#EEF2F7',
    surfaceBg: '#FFFFFF',
    surfaceHoverBg: '#E5ECF5',
    cardBorder: '#CBD5E1',
    textPrimary: '#0F172A',
    textSecondary: '#334155',
    accentBg: '#0F172A',
    accentText: '#FFFFFF',
    socialBg: '#FFFFFF',
    socialText: '#1E40AF',
    swatchColors: ['#EEF2F7', '#FFFFFF', '#0F172A'],
    isDark: false,
  },
  forest_slate: {
    id: 'forest_slate',
    nameAr: 'أردواز غابي',
    nameEn: 'Forest Slate',
    pageBg: '#102019',
    surfaceBg: '#172C23',
    surfaceHoverBg: '#1E382D',
    cardBorder: '#284A3B',
    textPrimary: '#F4F6F0',
    textSecondary: '#B6C9BF',
    accentBg: '#C69749',
    accentText: '#102019',
    socialBg: '#1E382D',
    socialText: '#F4F6F0',
    swatchColors: ['#102019', '#172C23', '#C69749'],
    isDark: true,
  },
  pure_monochrome: {
    id: 'pure_monochrome',
    nameAr: 'أحادي نقي',
    nameEn: 'Pure Monochrome',
    pageBg: '#FFFFFF',
    surfaceBg: '#F8FAFC',
    surfaceHoverBg: '#F1F5F9',
    cardBorder: '#E2E8F0',
    textPrimary: '#09090B',
    textSecondary: '#52525B',
    accentBg: '#09090B',
    accentText: '#FFFFFF',
    socialBg: '#F1F5F9',
    socialText: '#09090B',
    swatchColors: ['#FFFFFF', '#F8FAFC', '#09090B'],
    isDark: false,
  },
  royal_emerald: {
    id: 'royal_emerald',
    nameAr: 'زمردي ملكي',
    nameEn: 'Royal Emerald',
    pageBg: '#061814',
    pageGradient:
      'radial-gradient(ellipse 100% 50% at 50% 0%, rgba(16, 185, 129, 0.24) 0%, rgba(6, 24, 20, 0.92) 60%, #061814 100%)',
    surfaceBg: '#0B2620',
    surfaceHoverBg: '#11352C',
    cardBorder: '#1A4B3E',
    textPrimary: '#ECFDF5',
    textSecondary: '#9ED6C1',
    accentBg: '#10B981',
    accentText: '#052E16',
    socialBg: '#11352C',
    socialText: '#6EE7B7',
    swatchColors: ['#061814', '#0B2620', '#10B981'],
    isDark: true,
  },
  aurora_indigo: {
    id: 'aurora_indigo',
    nameAr: 'نيلي شفق',
    nameEn: 'Aurora Indigo',
    pageBg: '#0B1026',
    pageGradient:
      'radial-gradient(ellipse 95% 48% at 50% 0%, rgba(99, 102, 241, 0.34) 0%, rgba(11, 16, 38, 0.95) 62%, #0B1026 100%)',
    surfaceBg: '#131A38',
    surfaceHoverBg: '#1B254D',
    cardBorder: '#283666',
    textPrimary: '#EEF2FF',
    textSecondary: '#A5B4FC',
    accentBg: '#818CF8',
    accentText: '#0B1026',
    socialBg: '#1B254D',
    socialText: '#C7D2FE',
    swatchColors: ['#0B1026', '#131A38', '#818CF8'],
    isDark: true,
  },
  crimson_velvet: {
    id: 'crimson_velvet',
    nameAr: 'مخملي قرمزي',
    nameEn: 'Crimson Velvet',
    pageBg: '#18080D',
    pageGradient:
      'radial-gradient(ellipse 100% 48% at 50% 0%, rgba(225, 29, 72, 0.28) 0%, rgba(24, 8, 13, 0.95) 62%, #18080D 100%)',
    surfaceBg: '#271018',
    surfaceHoverBg: '#361722',
    cardBorder: '#4A202F',
    textPrimary: '#FFF1F2',
    textSecondary: '#FECDD3',
    accentBg: '#FB7185',
    accentText: '#1F070E',
    socialBg: '#361722',
    socialText: '#FDA4AF',
    swatchColors: ['#18080D', '#271018', '#FB7185'],
    isDark: true,
  },
  cyber_slate: {
    id: 'cyber_slate',
    nameAr: 'جرافيت عصري',
    nameEn: 'Graphite Pulse',
    pageBg: '#0E1117',
    pageGradient:
      'radial-gradient(ellipse 90% 44% at 50% 0%, rgba(56, 189, 248, 0.16) 0%, rgba(14, 17, 23, 0.96) 60%, #0E1117 100%)',
    surfaceBg: '#161B22',
    surfaceHoverBg: '#1F2631',
    cardBorder: '#2C333F',
    textPrimary: '#F0F6FC',
    textSecondary: '#9CA7B8',
    accentBg: '#00D25B',
    accentText: '#052212',
    socialBg: '#1F2631',
    socialText: '#00D25B',
    swatchColors: ['#0E1117', '#161B22', '#00D25B'],
    isDark: true,
  },
  desert_sand: {
    id: 'desert_sand',
    nameAr: 'رمال الصحراء',
    nameEn: 'Desert Sand',
    pageBg: '#F6EFE6',
    pageGradient:
      'radial-gradient(ellipse 100% 45% at 50% 0%, rgba(217, 119, 6, 0.12) 0%, rgba(246, 239, 230, 0.98) 65%, #F6EFE6 100%)',
    surfaceBg: '#FFFDF9',
    surfaceHoverBg: '#F3E9DC',
    cardBorder: '#E2D3C0',
    textPrimary: '#291D12',
    textSecondary: '#6F543D',
    accentBg: '#B45309',
    accentText: '#FFFFFF',
    socialBg: '#EDE1D2',
    socialText: '#78350F',
    swatchColors: ['#F6EFE6', '#FFFDF9', '#B45309'],
    isDark: false,
  },
  ocean_breeze: {
    id: 'ocean_breeze',
    nameAr: 'نسيم المحيط',
    nameEn: 'Ocean Breeze',
    pageBg: '#EAF4F8',
    pageGradient:
      'radial-gradient(ellipse 100% 46% at 50% 0%, rgba(14, 165, 233, 0.18) 0%, rgba(234, 244, 248, 0.98) 65%, #EAF4F8 100%)',
    surfaceBg: '#FFFFFF',
    surfaceHoverBg: '#E1F0F6',
    cardBorder: '#C6DCE6',
    textPrimary: '#082F49',
    textSecondary: '#33617A',
    accentBg: '#0284C7',
    accentText: '#FFFFFF',
    socialBg: '#DCEEF6',
    socialText: '#0369A1',
    swatchColors: ['#EAF4F8', '#FFFFFF', '#0284C7'],
    isDark: false,
  },
  rose_quartz: {
    id: 'rose_quartz',
    nameAr: 'كوارتز وردي',
    nameEn: 'Rose Quartz',
    pageBg: '#FCF2F5',
    pageGradient:
      'radial-gradient(ellipse 100% 46% at 50% 0%, rgba(244, 114, 182, 0.18) 0%, rgba(252, 242, 245, 0.98) 65%, #FCF2F5 100%)',
    surfaceBg: '#FFFFFF',
    surfaceHoverBg: '#FAE6EC',
    cardBorder: '#F2CFD9',
    textPrimary: '#3B0D22',
    textSecondary: '#7E415B',
    accentBg: '#BE185D',
    accentText: '#FFFFFF',
    socialBg: '#F9E1E9',
    socialText: '#9D174D',
    swatchColors: ['#FCF2F5', '#FFFFFF', '#BE185D'],
    isDark: false,
  },
  arctic_frost: {
    id: 'arctic_frost',
    nameAr: 'صقيع قطبي',
    nameEn: 'Arctic Frost',
    pageBg: '#F1F5F9',
    pageGradient:
      'radial-gradient(ellipse 100% 46% at 50% 0%, rgba(37, 99, 235, 0.12) 0%, rgba(241, 245, 249, 0.98) 65%, #F1F5F9 100%)',
    surfaceBg: '#FFFFFF',
    surfaceHoverBg: '#E6EDF5',
    cardBorder: '#D5E0EC',
    textPrimary: '#0F172A',
    textSecondary: '#475569',
    accentBg: '#2563EB',
    accentText: '#FFFFFF',
    socialBg: '#E2EBF6',
    socialText: '#1D4ED8',
    swatchColors: ['#F1F5F9', '#FFFFFF', '#2563EB'],
    isDark: false,
  },
};

export interface BioCardShadowOptionMeta {
  id: BioCardShadow;
  labelAr: string;
  labelEn: string;
}

export const BIO_CARD_SHADOW_OPTIONS: BioCardShadowOptionMeta[] = [
  { id: 'none', labelAr: 'بدون ظل', labelEn: 'Flat' },
  { id: 'soft', labelAr: 'ناعم', labelEn: 'Soft' },
  { id: 'elevated', labelAr: 'بارز عميق', labelEn: 'Elevated' },
  { id: 'hard', labelAr: 'حاد عصري', labelEn: 'Crisp Offset' },
  { id: 'glow', labelAr: 'توهج لوني', labelEn: 'Accent Glow' },
];

export interface BioButtonDesignOptionMeta {
  id: BioButtonDesign;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
}

export const BIO_BUTTON_DESIGN_OPTIONS: BioButtonDesignOptionMeta[] = [
  { id: 'glass', labelAr: 'زجاجي فاخر', labelEn: 'Frosted Glass', descAr: 'شفاف بلمعة ناعمة', descEn: 'Subtle glass & bevel' },
  { id: 'solid', labelAr: 'معبّأ صلب', labelEn: 'Solid Fill', descAr: 'سطح واضح ومتماسك', descEn: 'Crisp matte surface' },
  { id: 'outline', labelAr: 'إطار أنيق', labelEn: 'Outline', descAr: 'حدود رفيعة وبسيطة', descEn: 'Minimal clean frame' },
  { id: 'vibrant', labelAr: 'أيقونات ملونة', labelEn: 'Brand Icons', descAr: 'شعارات بألوانها الرسمية', descEn: 'Full-color brand tiles' },
];

export interface BioBackgroundEffectMeta {
  id: BioBackgroundEffect;
  labelAr: string;
  labelEn: string;
  descAr: string;
  descEn: string;
}

export const BIO_BACKGROUND_EFFECT_OPTIONS: BioBackgroundEffectMeta[] = [
  { id: 'none', labelAr: 'ثابت', labelEn: 'Static', descAr: 'خلفية هادئة', descEn: 'Clean canvas' },
  { id: 'aurora', labelAr: 'شفق متحرك', labelEn: 'Aurora Drift', descAr: 'أمواج ضوئية ناعمة', descEn: 'Soft glowing clouds' },
  { id: 'mesh_shift', labelAr: 'تدرج سائل', labelEn: 'Liquid Mesh', descAr: 'ألوان تنساب ببطء', descEn: 'Flowing gradient field' },
  { id: 'particles', labelAr: 'جسيمات مضيئة', labelEn: 'Floating Dust', descAr: 'نقاط ضوء صاعدة', descEn: 'Rising soft motes' },
  { id: 'grid_pulse', labelAr: 'شبكة هندسية', labelEn: 'Ambient Grid', descAr: 'خطوط دقيقة نابضة', descEn: 'Fine sweeping grid' },
  { id: 'spotlight', labelAr: 'إضاءة مسرحية', labelEn: 'Spotlight', descAr: 'هالة علوية تتنفس', descEn: 'Breathing overhead halo' },
  { id: 'waves', labelAr: 'أمواج انسيابية', labelEn: 'Flowing Waves', descAr: 'موجات سفلية متحركة', descEn: 'Gliding layered waves' },
  { id: 'starfield', labelAr: 'نجوم متلألئة', labelEn: 'Starfield', descAr: 'وميض ناعم في الخلفية', descEn: 'Subtle twinkling stars' },
  { id: 'silk_grain', labelAr: 'نسيج حريري', labelEn: 'Silk Grain', descAr: 'تدرج مع ملمس ناعم', descEn: 'Drifting film grain silk' },
  { id: 'topo_lines', labelAr: 'خريطة تضاريس', labelEn: 'Topo Contour', descAr: 'خطوط كنتور متحركة', descEn: 'Organic contour texture' },
  { id: 'carbon_weave', labelAr: 'نسج كربوني', labelEn: 'Carbon Weave', descAr: 'نسيج هندسي مع لمعان', descEn: 'Woven sheen micro-texture' },
  { id: 'prism_glass', labelAr: 'زجاج مصنفر', labelEn: 'Fluted Glass', descAr: 'أضلاع ضوئية منكسرة', descEn: 'Ribbed glass refraction' },
  { id: 'dot_matrix', labelAr: 'مصفوفة نقطية', labelEn: 'Dot Matrix', descAr: 'نقاط متناغمة نابضة', descEn: 'Shifting halftone texture' },
  { id: 'marble_veins', labelAr: 'رخام متحرك', labelEn: 'Liquid Marble', descAr: 'عروق حجرية انسيابية', descEn: 'Flowing veined stone' },
];

export const BIO_ACCENT_SWATCHES: string[] = [
  '#D9AE57',
  '#00D25B',
  '#10B981',
  '#0284C7',
  '#2563EB',
  '#6366F1',
  '#8B5CF6',
  '#EC4899',
  '#E11D48',
  '#F97316',
  '#0F172A',
  '#FFFFFF',
];

export function hexToRgba(hex: string, alpha: number): string {
  const clean = (hex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return `rgba(217, 174, 87, ${alpha})`;
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function getContrastTextHex(bgHex: string): string {
  const clean = (bgHex || '').replace('#', '').trim();
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const lum = 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
  return lum > 0.45 ? '#0B1221' : '#FFFFFF';
}

export function resolveEffectiveBioTheme(
  preset: BioThemePreset,
  customAccentHex?: string | null
): BioThemeConfig {
  const base = BIO_THEMES[preset] || BIO_THEMES.dark_espresso;
  const trimmed = (customAccentHex || '').trim();
  if (!/^#[0-9a-fA-F]{6}$/.test(trimmed)) return base;
  const upper = trimmed.toUpperCase();
  return {
    ...base,
    accentBg: upper,
    accentText: getContrastTextHex(upper),
  };
}

export function getCardShadowValue(
  shadow: BioCardShadow | undefined,
  isDark: boolean,
  accentHex: string
): string {
  switch (shadow || 'soft') {
    case 'none':
      return 'none';
    case 'elevated':
      return isDark
        ? '0 14px 32px -6px rgba(0, 0, 0, 0.72), 0 6px 14px -4px rgba(0, 0, 0, 0.5)'
        : '0 14px 30px -8px rgba(15, 23, 42, 0.18), 0 6px 12px -4px rgba(15, 23, 42, 0.08)';
    case 'hard':
      return isDark
        ? `4px 4px 0px ${hexToRgba(accentHex, 0.75)}`
        : `4px 4px 0px rgba(15, 23, 42, 0.85)`;
    case 'glow':
      return isDark
        ? `0 0 0 1px ${hexToRgba(accentHex, 0.32)}, 0 10px 28px -4px ${hexToRgba(accentHex, 0.42)}`
        : `0 0 0 1px ${hexToRgba(accentHex, 0.25)}, 0 10px 26px -6px ${hexToRgba(accentHex, 0.32)}`;
    case 'soft':
    default:
      return isDark
        ? '0 6px 18px -4px rgba(0, 0, 0, 0.48)'
        : '0 6px 16px -4px rgba(15, 23, 42, 0.09)';
  }
}

export interface BioIconOptionMeta {
  id: BioLinkIconKey;
  labelAr: string;
  labelEn: string;
}

export const BIO_ICON_OPTIONS: BioIconOptionMeta[] = [
  { id: 'auto', labelAr: 'تلقائي من الرابط', labelEn: 'Auto from URL' },
  { id: 'whatsapp', labelAr: 'واتساب', labelEn: 'WhatsApp' },
  { id: 'instagram', labelAr: 'إنستغرام', labelEn: 'Instagram' },
  { id: 'facebook', labelAr: 'فيسبوك', labelEn: 'Facebook' },
  { id: 'telegram', labelAr: 'تيليجرام', labelEn: 'Telegram' },
  { id: 'phone', labelAr: 'اتصال هاتفي', labelEn: 'Phone Call' },
  { id: 'map', labelAr: 'موقع على الخريطة', labelEn: 'Map / Location' },
  { id: 'video', labelAr: 'فيديو', labelEn: 'Video' },
  { id: 'youtube', labelAr: 'يوتيوب', labelEn: 'YouTube' },
  { id: 'tiktok', labelAr: 'تيك توك', labelEn: 'TikTok' },
  { id: 'x', labelAr: 'إكس (X)', labelEn: 'X / Twitter' },
  { id: 'linkedin', labelAr: 'لينكدإن', labelEn: 'LinkedIn' },
  { id: 'snapchat', labelAr: 'سناب شات', labelEn: 'Snapchat' },
  { id: 'pdf', labelAr: 'ملف PDF', labelEn: 'PDF File' },
  { id: 'email', labelAr: 'بريد إلكتروني', labelEn: 'Email' },
  { id: 'website', labelAr: 'رابط موقع', labelEn: 'Website Link' },
];

export function detectLinkIconKey(
  url: string,
  blockType: BioBlockType,
  explicitKey?: string | null
): Exclude<BioLinkIconKey, 'auto'> {
  if (explicitKey && explicitKey !== 'auto') {
    return explicitKey as Exclude<BioLinkIconKey, 'auto'>;
  }
  if (blockType === 'pdf_document') return 'pdf';
  if (blockType === 'video_embed') return 'video';
  if (blockType === 'audio_embed') return 'audio';

  const trimmed = (url || '').trim();
  const low = trimmed.toLowerCase();
  if (low.startsWith('tel:') || /^\+?[0-9٠-٩۰-۹\s()-]{6,22}$/.test(trimmed)) return 'phone';
  if (low.startsWith('mailto:') || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return 'email';
  if (low.includes('wa.me/') || low.includes('whatsapp.com')) return 'whatsapp';
  if (low.includes('instagram.com') || low.includes('instagr.am')) return 'instagram';
  if (low.includes('facebook.com') || low.includes('fb.com') || low.includes('fb.me')) return 'facebook';
  if (low.includes('t.me/') || low.includes('telegram.me') || low.includes('telegram.org')) return 'telegram';
  if (
    low.includes('maps.google') ||
    low.includes('goo.gl/maps') ||
    low.includes('maps.app.goo.gl') ||
    low.includes('google.com/maps') ||
    low.includes('waze.com') ||
    low.includes('maps.apple.com')
  ) {
    return 'map';
  }
  if (low.includes('youtube.com') || low.includes('youtu.be')) return 'youtube';
  if (low.includes('tiktok.com')) return 'tiktok';
  if (low.includes('x.com') || low.includes('twitter.com')) return 'x';
  if (low.includes('linkedin.com')) return 'linkedin';
  if (low.includes('snapchat.com')) return 'snapchat';
  if (low.endsWith('.pdf') || low.startsWith('/d/')) return 'pdf';
  return 'website';
}

export interface LinkInputHint {
  labelAr: string;
  labelEn: string;
  placeholder: string;
  helperAr?: string;
  helperEn?: string;
  defaultTitleAr?: string;
  defaultTitleEn?: string;
}

export function getLinkInputHint(iconKey: BioLinkIconKey): LinkInputHint {
  switch (iconKey) {
    case 'whatsapp':
      return {
        labelAr: 'رقم الواتساب (أو الرابط)',
        labelEn: 'WhatsApp Phone Number or URL',
        placeholder: '+964 771 501 2255',
        helperAr: 'اكتب رقم الهاتف فقط (مع رمز الدولة) وسيتم إنشاء رابط واتساب تلقائياً.',
        helperEn: 'Enter only the phone number (with country code) — we convert it to wa.me automatically.',
        defaultTitleAr: 'واتساب',
        defaultTitleEn: 'WhatsApp',
      };
    case 'phone':
      return {
        labelAr: 'رقم الهاتف للاتصال',
        labelEn: 'Phone Number',
        placeholder: '0771 501 2255',
        helperAr: 'اكتب رقم الهاتف فقط وسيتم تفعيل الاتصال المباشر عند النقر.',
        helperEn: 'Enter only the phone number — tapping the card opens the phone dialer.',
        defaultTitleAr: 'للاتصال',
        defaultTitleEn: 'Call Us',
      };
    case 'instagram':
      return {
        labelAr: 'حساب إنستغرام أو الرابط',
        labelEn: 'Instagram Username or URL',
        placeholder: '@username',
        helperAr: 'يمكنك كتابة اسم المستخدم فقط مثل @h0or أو لصق الرابط الكامل.',
        helperEn: 'Enter @username or paste the full Instagram link.',
        defaultTitleAr: 'Instagram',
        defaultTitleEn: 'Instagram',
      };
    case 'telegram':
      return {
        labelAr: 'معرّف تيليجرام أو الرابط',
        labelEn: 'Telegram Username or URL',
        placeholder: '@username',
        helperAr: 'يمكنك كتابة المعرّف فقط مثل @username أو لصق رابط القناة.',
        helperEn: 'Enter @username or paste the full t.me link.',
        defaultTitleAr: 'تيليجرام',
        defaultTitleEn: 'Telegram',
      };
    case 'facebook':
      return {
        labelAr: 'رابط صفحة فيسبوك',
        labelEn: 'Facebook Page URL',
        placeholder: 'https://facebook.com/yourpage',
        defaultTitleAr: 'فيسبوك',
        defaultTitleEn: 'Facebook',
      };
    case 'map':
      return {
        labelAr: 'رابط الموقع على الخريطة',
        labelEn: 'Google Maps / Location URL',
        placeholder: 'https://maps.app.goo.gl/...',
        defaultTitleAr: 'موقعنا على الخريطة',
        defaultTitleEn: 'Our Location',
      };
    case 'tiktok':
      return {
        labelAr: 'حساب تيك توك أو الرابط',
        labelEn: 'TikTok Username or URL',
        placeholder: '@username',
        defaultTitleAr: 'TikTok',
        defaultTitleEn: 'TikTok',
      };
    case 'x':
      return {
        labelAr: 'حساب إكس (X) أو الرابط',
        labelEn: 'X Username or URL',
        placeholder: '@username',
        defaultTitleAr: 'X',
        defaultTitleEn: 'X',
      };
    case 'snapchat':
      return {
        labelAr: 'حساب سناب شات أو الرابط',
        labelEn: 'Snapchat Username or URL',
        placeholder: 'username',
        defaultTitleAr: 'Snapchat',
        defaultTitleEn: 'Snapchat',
      };
    case 'youtube':
      return {
        labelAr: 'رابط قناة أو فيديو يوتيوب',
        labelEn: 'YouTube Channel or Video URL',
        placeholder: 'https://youtube.com/@channel',
        defaultTitleAr: 'YouTube',
        defaultTitleEn: 'YouTube',
      };
    case 'linkedin':
      return {
        labelAr: 'رابط لينكدإن',
        labelEn: 'LinkedIn Profile URL',
        placeholder: 'https://linkedin.com/in/username',
        defaultTitleAr: 'LinkedIn',
        defaultTitleEn: 'LinkedIn',
      };
    case 'email':
      return {
        labelAr: 'البريد الإلكتروني',
        labelEn: 'Email Address',
        placeholder: 'info@company.com',
        helperAr: 'اكتب البريد الإلكتروني فقط.',
        helperEn: 'Enter just your email address.',
        defaultTitleAr: 'تواصل عبر البريد',
        defaultTitleEn: 'Email Us',
      };
    default:
      return {
        labelAr: 'الرابط أو رقم الهاتف',
        labelEn: 'Target URL or Phone Number',
        placeholder: '+964771... | https://...',
      };
  }
}

export function getButtonRadiusClass(style: BioButtonStyle): string {
  if (style === 'sharp') return 'rounded-none';
  if (style === 'pill') return 'rounded-full';
  return 'rounded-2xl';
}

export interface SocialPlatformMeta {
  id: BioSocialPlatform;
  labelAr: string;
  labelEn: string;
  placeholder: string;
}

export const SOCIAL_PLATFORM_META: SocialPlatformMeta[] = [
  { id: 'instagram', labelAr: 'إنستغرام', labelEn: 'Instagram', placeholder: 'https://instagram.com/username' },
  { id: 'x', labelAr: 'إكس (X)', labelEn: 'X / Twitter', placeholder: 'https://x.com/username' },
  { id: 'linkedin', labelAr: 'لينكدإن', labelEn: 'LinkedIn', placeholder: 'https://linkedin.com/in/username' },
  { id: 'youtube', labelAr: 'يوتيوب', labelEn: 'YouTube', placeholder: 'https://youtube.com/@channel' },
  { id: 'tiktok', labelAr: 'تيك توك', labelEn: 'TikTok', placeholder: 'https://tiktok.com/@username' },
  { id: 'whatsapp', labelAr: 'واتساب', labelEn: 'WhatsApp', placeholder: '+9647700000000 or https://wa.me/...' },
  { id: 'telegram', labelAr: 'تيليجرام', labelEn: 'Telegram', placeholder: 'https://t.me/username' },
  { id: 'github', labelAr: 'جيت هب', labelEn: 'GitHub', placeholder: 'https://github.com/username' },
  { id: 'website', labelAr: 'موقع إلكتروني', labelEn: 'Website', placeholder: 'https://example.com' },
  { id: 'email', labelAr: 'بريد إلكتروني', labelEn: 'Email', placeholder: 'name@company.com' },
];

export function escapeClientHtml(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeDisplayUrl(raw: string | null | undefined): boolean {
  if (!raw) return false;
  return /^(https?:|mailto:|tel:|\/d\/|\/api\/public\/bio\/(?:avatar|video)\/)/i.test(raw.trim());
}

export function buildEmailSignatureHtml(
  profile: BioProfile,
  publicUrl: string,
  locale: LocaleCode,
  includeQrBadge = true
): string {
  const name = escapeClientHtml(profile.displayName || profile.handle);
  const roleParts = [profile.vcardFields.jobTitle, profile.vcardFields.company].filter(Boolean);
  const roleLine = escapeClientHtml(roleParts.join(' · ') || profile.headline);
  const safePublicUrl = escapeClientHtml(publicUrl);
  const vcardUrl = escapeClientHtml(`${publicUrl}/vcard`.replace(`/@${profile.handle}/vcard`, `/api/public/bio/${profile.handle}/vcard`));
  const qrImgUrl = escapeClientHtml(
    `${new URL(publicUrl).origin}/api/public/bio/${profile.handle}/qr?format=png`
  );
  const email = profile.vcardFields.email ? escapeClientHtml(profile.vcardFields.email) : '';
  const phone = profile.vcardFields.phone ? escapeClientHtml(profile.vcardFields.phone) : '';
  const dir = locale === 'ar' ? 'rtl' : 'ltr';
  const align = locale === 'ar' ? 'right' : 'left';
  const ctaLinkLabel = locale === 'ar' ? 'صفحة الروابط والملفات' : 'Link Hub & Digital Card';
  const ctaVcardLabel = locale === 'ar' ? 'حفظ جهة الاتصال (vCard)' : 'Save Contact (.vcf)';

  const contactBits = [
    phone ? `<span>${phone}</span>` : '',
    email ? `<a href="mailto:${email}" style="color:#1E40AF;text-decoration:none;">${email}</a>` : '',
  ]
    .filter(Boolean)
    .join(' &nbsp;|&nbsp; ');

  const qrCell = includeQrBadge
    ? `<td style="padding-${locale === 'ar' ? 'left' : 'right'}:14px;vertical-align:top;">
        <a href="${safePublicUrl}" target="_blank" rel="noopener noreferrer" style="display:inline-block;border:1px solid #E2DFD7;padding:4px;background:#FFFFFF;border-radius:6px;">
          <img src="${qrImgUrl}" width="76" height="76" alt="QR" style="display:block;border:0;" />
        </a>
      </td>`
    : '';

  return `<table dir="${dir}" cellpadding="0" cellspacing="0" border="0" style="font-family:Arial,Helvetica,sans-serif;color:#0F172A;border-collapse:collapse;max-width:520px;">
  <tr>
    ${qrCell}
    <td style="vertical-align:top;text-align:${align};border-${locale === 'ar' ? 'right' : 'left'}:2px solid #C69749;padding-${locale === 'ar' ? 'right' : 'left'}:14px;">
      <div style="font-size:16px;font-weight:700;color:#0F172A;line-height:1.3;">${name}</div>
      ${roleLine ? `<div style="font-size:12px;color:#475569;margin-top:2px;">${roleLine}</div>` : ''}
      ${contactBits ? `<div style="font-size:12px;color:#334155;margin-top:6px;">${contactBits}</div>` : ''}
      <div style="margin-top:8px;font-size:12px;">
        <a href="${safePublicUrl}" target="_blank" rel="noopener noreferrer" style="color:#1E40AF;font-weight:600;text-decoration:none;">${ctaLinkLabel}</a>
        &nbsp;·&nbsp;
        <a href="${vcardUrl}" target="_blank" rel="noopener noreferrer" style="color:#966B1D;font-weight:600;text-decoration:none;">${ctaVcardLabel}</a>
      </div>
    </td>
  </tr>
</table>`;
}
