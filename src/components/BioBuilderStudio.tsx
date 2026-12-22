import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  Calendar,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Headphones,
  Inbox,
  Link2,
  Mail,
  MessageSquare,
  Palette,
  Pencil,
  Play,
  Plus,
  QrCode,
  RectangleHorizontal,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Square,
  Star,
  Trash2,
  Type,
  Upload,
  User,
  UserSquare2,
  X,
} from 'lucide-react';
import type {
  AnalyticsRange,
  BioActivePdfOption,
  BioAnalyticsData,
  BioAvatarShape,
  BioBackgroundEffect,
  BioBlockType,
  BioButtonDesign,
  BioButtonStyle,
  BioCardShadow,
  BioInquiryItem,
  BioLinkIconKey,
  BioLinkItem,
  BioProfile,
  BioPublicPayload,
  BioSocialItem,
  BioSocialPlatform,
  BioThemePreset,
  BioVcardFields,
  HostingerStorageStatus,
  LocaleCode,
} from '../types';
import { getCopy } from '../i18n/translations';
import { apiRequest, ApiError } from '../lib/api';
import { downloadCsvFile } from '../lib/csvExport';
import {
  BIO_ACCENT_SWATCHES,
  BIO_BACKGROUND_EFFECT_OPTIONS,
  BIO_BUTTON_DESIGN_OPTIONS,
  BIO_CARD_SHADOW_OPTIONS,
  BIO_ICON_OPTIONS,
  BIO_THEMES,
  buildEmailSignatureHtml,
  getCardShadowValue,
  getLinkInputHint,
  resolveEffectiveBioTheme,
  SOCIAL_PLATFORM_META,
} from '../lib/bioThemes';
import { BioLiveBackground } from './BioLiveBackground';
import { PublicBioPage } from './PublicBioPage';
import { BioSocialIcon } from './BioSocialIcon';
import { BioLinkBadge } from './BioLinkBadge';
import { QrPreviewImage } from './QrPreviewSvg';
import { AnalyticsTrendChart } from './AnalyticsTrendChart';
import { QrPosterStudioModal } from './QrPosterStudioModal';
import { QrCodeBlockCreator, parseQrDetails } from './QrCodeBlockCreator';
import { LocationMapPicker, extractCoordsFromMapsUrl } from './LocationMapPicker';

export type BioStudioTab = 'bio_hub' | 'bio_share' | 'qr_studio' | 'bio_analytics';

interface BioBuilderStudioProps {
  mode: BioStudioTab;
  locale: LocaleCode;
  token: string;
}

function toLocalDatetimeValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDatetimeValue(val: string): string | null {
  if (!val.trim()) return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function parseClientEmbedPreview(
  blockType: BioBlockType,
  rawUrl: string
): { embedUrl: string; embedProvider: 'youtube' | 'vimeo' | 'spotify' | 'direct_video' } | null {
  if (blockType !== 'video_embed' && blockType !== 'audio_embed') return null;
  const trimmed = rawUrl.trim();
  if (blockType === 'video_embed') {
    if (/^\/api\/public\/bio\/video\/[a-f0-9-]{36}\.(?:mp4|webm|mov)(?:\?v=\d+)?$/i.test(trimmed)) {
      return { embedUrl: trimmed, embedProvider: 'direct_video' };
    }
  }
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (blockType === 'video_embed') {
      if (/\.(mp4|webm|mov|m4v)$/i.test(u.pathname)) {
        return { embedUrl: u.toString(), embedProvider: 'direct_video' };
      }
      if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
        let id = u.searchParams.get('v') || '';
        if (!id && u.pathname.startsWith('/shorts/')) id = u.pathname.split('/')[2] || '';
        if (!id && u.pathname.startsWith('/embed/')) id = u.pathname.split('/')[2] || '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
          return { embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, embedProvider: 'youtube' };
        }
      }
      if (host === 'youtu.be') {
        const id = u.pathname.replace(/^\/+/, '').split('/')[0] || '';
        if (/^[a-zA-Z0-9_-]{11}$/.test(id)) {
          return { embedUrl: `https://www.youtube-nocookie.com/embed/${id}`, embedProvider: 'youtube' };
        }
      }
      if (host === 'vimeo.com' || host === 'player.vimeo.com') {
        const parts = u.pathname.split('/').filter(Boolean);
        const id = parts[parts.length - 1] || '';
        if (/^\d{5,12}$/.test(id)) {
          return { embedUrl: `https://player.vimeo.com/video/${id}`, embedProvider: 'vimeo' };
        }
      }
    }
    if (blockType === 'audio_embed' && host === 'open.spotify.com') {
      const m = u.pathname.match(/^\/(?:intl-[a-z]+\/)?(track|album|playlist|episode|show)\/([a-zA-Z0-9]{10,32})/);
      if (m) {
        return { embedUrl: `https://open.spotify.com/embed/${m[1]}/${m[2]}`, embedProvider: 'spotify' };
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function BioBuilderStudio({ mode, locale, token }: BioBuilderStudioProps) {
  const t = getCopy(locale);

  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<BioProfile | null>(null);
  const [links, setLinks] = useState<BioLinkItem[]>([]);
  const [activePdfs, setActivePdfs] = useState<BioActivePdfOption[]>([]);
  const [publicUrl, setPublicUrl] = useState('');
  const [qrTargetUrl, setQrTargetUrl] = useState('');

  // Editable draft profile state
  const [handleInput, setHandleInput] = useState('');
  const [handleCheck, setHandleCheck] = useState<{
    status: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
    normalized?: string | null;
  }>({ status: 'idle' });
  const [displayName, setDisplayName] = useState('');
  const [headline, setHeadline] = useState('');
  const [bioText, setBioText] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarShape, setAvatarShape] = useState<BioAvatarShape>('circle');
  const [avatarSize, setAvatarSize] = useState<number>(96);
  const [themePreset, setThemePreset] = useState<BioThemePreset>('dark_espresso');
  const [buttonStyle, setButtonStyle] = useState<BioButtonStyle>('soft');
  const [buttonDesign, setButtonDesign] = useState<BioButtonDesign>('glass');
  const [cardShadow, setCardShadow] = useState<BioCardShadow>('soft');
  const [backgroundEffect, setBackgroundEffect] = useState<BioBackgroundEffect>('none');
  const [customAccentHex, setCustomAccentHex] = useState<string>('');
  const [themeFilter, setThemeFilter] = useState<'all' | 'dark' | 'light'>('all');
  const [qrFg, setQrFg] = useState('#0F172A');
  const [qrBg, setQrBg] = useState('#FFFFFF');
  const [qrEcc, setQrEcc] = useState<'L' | 'M' | 'Q' | 'H'>('M');
  const [socialLinks, setSocialLinks] = useState<BioSocialItem[]>([]);
  const [vcardFields, setVcardFields] = useState<BioVcardFields>({
    email: '',
    phone: '',
    company: '',
    jobTitle: '',
    location: '',
    website: '',
  });
  const [isPublished, setIsPublished] = useState(true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Editor sub-navigation & media upload state
  const [hubSubTab, setHubSubTab] = useState<'links' | 'profile' | 'design' | 'inquiries'>('links');
  const [posterOpen, setPosterOpen] = useState(false);
  const [showAdvancedAdd, setShowAdvancedAdd] = useState(false);
  const [showAvatarUrlInput, setShowAvatarUrlInput] = useState(false);
  const [avatarPreviewFailed, setAvatarPreviewFailed] = useState(false);
  const [hostingerStorage, setHostingerStorage] = useState<HostingerStorageStatus | null>(null);
  const avatarInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const editVideoInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  // Add social channel mini-form
  const [newSocialPlatform, setNewSocialPlatform] = useState<BioSocialPlatform>('instagram');
  const [newSocialUrl, setNewSocialUrl] = useState('');

  // Add new block form
  const [newBlockType, setNewBlockType] = useState<BioBlockType>('link');
  const [newBlockIconKey, setNewBlockIconKey] = useState<BioLinkIconKey>('auto');
  const [newBlockTitle, setNewBlockTitle] = useState('');
  const [newBlockSubtitle, setNewBlockSubtitle] = useState('');
  const [newBlockUrl, setNewBlockUrl] = useState('');
  const [newBlockPdfId, setNewBlockPdfId] = useState<number | ''>('');
  const [newBlockHighlight, setNewBlockHighlight] = useState(false);
  const [newBlockStart, setNewBlockStart] = useState('');
  const [newBlockEnd, setNewBlockEnd] = useState('');
  const [addingBlock, setAddingBlock] = useState(false);

  // Edit block modal
  const [editingLink, setEditingLink] = useState<BioLinkItem | null>(null);
  const [editIconKey, setEditIconKey] = useState<BioLinkIconKey>('auto');
  const [editTitle, setEditTitle] = useState('');
  const [editSubtitle, setEditSubtitle] = useState('');
  const [editUrl, setEditUrl] = useState('');
  const [editPdfId, setEditPdfId] = useState<number | ''>('');
  const [editHighlight, setEditHighlight] = useState(false);
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [savingBlock, setSavingBlock] = useState(false);

  // Email Signature state
  const [includeQrInSig, setIncludeQrInSig] = useState(true);

  // Bio analytics state
  const [analyticsRange, setAnalyticsRange] = useState<AnalyticsRange>('30d');
  const [analytics, setAnalytics] = useState<BioAnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Inquiries inbox state
  const [inquiries, setInquiries] = useState<BioInquiryItem[]>([]);
  const [unreadInquiries, setUnreadInquiries] = useState(0);
  const [loadingInquiries, setLoadingInquiries] = useState(false);
  const [inquiryFilter, setInquiryFilter] = useState<'all' | 'new' | 'handled'>('all');
  const [inquirySearch, setInquirySearch] = useState('');
  const [confirmDeleteInquiryId, setConfirmDeleteInquiryId] = useState<number | null>(null);

  const syncDraftFromProfile = useCallback((p: BioProfile) => {
    setProfile(p);
    setHandleInput(p.handle);
    setDisplayName(p.displayName);
    setHeadline(p.headline);
    setBioText(p.bioText);
    setAvatarUrl(p.avatarUrl || '');
    setAvatarShape(p.avatarShape === 'square' || p.avatarShape === 'banner' ? p.avatarShape : 'circle');
    setAvatarSize(
      typeof p.avatarSize === 'number' && Number.isFinite(p.avatarSize)
        ? Math.min(180, Math.max(64, Math.round(p.avatarSize)))
        : 96
    );
    setThemePreset(p.themePreset);
    setButtonStyle(p.buttonStyle);
    setButtonDesign(p.buttonDesign || 'glass');
    setCardShadow(p.cardShadow || 'soft');
    setBackgroundEffect(p.backgroundEffect || 'none');
    setCustomAccentHex(p.customAccentHex || '');
    setQrFg(p.qrForegroundHex);
    setQrBg(p.qrBackgroundHex);
    setQrEcc(p.qrErrorCorrection);
    setSocialLinks(Array.isArray(p.socialLinks) ? p.socialLinks : []);
    setVcardFields({
      email: p.vcardFields?.email || '',
      phone: p.vcardFields?.phone || '',
      company: p.vcardFields?.company || '',
      jobTitle: p.vcardFields?.jobTitle || '',
      location: p.vcardFields?.location || '',
      website: p.vcardFields?.website || '',
    });
    setIsPublished(p.isPublished);
    setHandleCheck({ status: 'idle', normalized: p.handle });
  }, []);

  const loadBioProfile = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{
        profile: BioProfile;
        links: BioLinkItem[];
        activePdfs: BioActivePdfOption[];
        unreadInquiries?: number;
        publicUrl: string;
        qrTargetUrl: string;
        hostingerStorage?: HostingerStorageStatus;
      }>('/api/bio/profile', { token });
      syncDraftFromProfile(res.profile);
      setLinks(Array.isArray(res.links) ? res.links : []);
      if (typeof res.unreadInquiries === 'number') {
        setUnreadInquiries(res.unreadInquiries);
      }
      const pdfs = Array.isArray(res.activePdfs) ? res.activePdfs : [];
      setActivePdfs(pdfs);
      if (pdfs.length > 0 && newBlockPdfId === '') {
        setNewBlockPdfId(pdfs[0].id);
      }
      setPublicUrl(res.publicUrl);
      setQrTargetUrl(res.qrTargetUrl);
      setHostingerStorage(res.hostingerStorage ?? null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load Link-in-Bio profile',
      });
    } finally {
      setLoading(false);
    }
  }, [token, syncDraftFromProfile, newBlockPdfId]);

  const loadAnalytics = useCallback(async (rangeOverride?: AnalyticsRange) => {
    const activeRange = rangeOverride || analyticsRange;
    setLoadingAnalytics(true);
    try {
      const res = await apiRequest<BioAnalyticsData>(
        `/api/bio/analytics?range=${activeRange}`,
        { token }
      );
      setAnalytics(res);
      if (typeof res.unreadInquiries === 'number') {
        setUnreadInquiries(res.unreadInquiries);
      }
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load analytics',
      });
    } finally {
      setLoadingAnalytics(false);
    }
  }, [token, analyticsRange]);

  const loadInquiries = useCallback(async (filterOverride?: 'all' | 'new' | 'handled') => {
    const status = filterOverride || inquiryFilter;
    setLoadingInquiries(true);
    try {
      const res = await apiRequest<{
        total: number;
        unreadCount: number;
        items: BioInquiryItem[];
      }>(`/api/bio/inquiries?status=${status}`, { token });
      setInquiries(Array.isArray(res.items) ? res.items : []);
      setUnreadInquiries(res.unreadCount || 0);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Unable to load inquiries',
      });
    } finally {
      setLoadingInquiries(false);
    }
  }, [token, inquiryFilter]);

  const handleToggleInquiryStatus = async (inq: BioInquiryItem) => {
    const nextStatus = inq.status === 'new' ? 'handled' : 'new';
    try {
      const res = await apiRequest<{ id: number; status: 'new' | 'handled'; unreadCount: number }>(
        `/api/bio/inquiries/${inq.id}`,
        { method: 'PATCH', token, body: { status: nextStatus } }
      );
      setUnreadInquiries(res.unreadCount);
      setInquiries((prev) =>
        inquiryFilter === 'all'
          ? prev.map((item) => (item.id === inq.id ? { ...item, status: res.status } : item))
          : prev.filter((item) => item.id !== inq.id)
      );
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to update inquiry status',
      });
    }
  };

  const handleDeleteInquiry = async (id: number) => {
    try {
      const res = await apiRequest<{ ok: boolean; unreadCount: number }>(
        `/api/bio/inquiries/${id}`,
        { method: 'DELETE', token }
      );
      setUnreadInquiries(res.unreadCount);
      setInquiries((prev) => prev.filter((item) => item.id !== id));
      setConfirmDeleteInquiryId(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to delete inquiry',
      });
    }
  };

  const handleExportBioCsv = () => {
    if (!analytics) return;
    const rows = (analytics.timeSeries || []).map((pt) => [
      pt.date,
      pt.views,
      pt.qrScans,
      pt.clicks,
      pt.inquiries,
    ]);
    downloadCsvFile(
      `mrfqr-bio-${profile?.handle || 'analytics'}-${analyticsRange}`,
      ['Date (UTC)', 'Direct Views', 'QR Scans', 'Link Clicks', 'Inquiries'],
      rows
    );
  };

  const buildSafeReplyHref = (rawContact: string): string | null => {
    const clean = rawContact.trim();
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      return `mailto:${encodeURIComponent(clean)}`;
    }
    const digits = clean.replace(/[^0-9+]/g, '');
    const numeric = digits.replace(/\+/g, '');
    if (numeric.length >= 7 && numeric.length <= 16) {
      return `https://wa.me/${numeric}`;
    }
    return null;
  };

  useEffect(() => {
    loadBioProfile();
  }, [loadBioProfile]);

  useEffect(() => {
    if (mode === 'bio_analytics') {
      loadAnalytics();
    }
  }, [mode, loadAnalytics]);

  useEffect(() => {
    if (mode === 'bio_hub' && hubSubTab === 'inquiries') {
      loadInquiries();
    }
  }, [mode, hubSubTab, loadInquiries]);

  useEffect(() => {
    setAvatarPreviewFailed(false);
  }, [avatarUrl]);

  // Debounced handle check when changed from current saved handle
  useEffect(() => {
    if (!profile) return;
    const clean = handleInput.trim().replace(/^@+/, '').toLowerCase();
    if (!clean) {
      setHandleCheck({ status: 'invalid' });
      return;
    }
    if (clean === profile.handle) {
      setHandleCheck({ status: 'idle', normalized: clean });
      return;
    }
    setHandleCheck({ status: 'checking' });
    const timer = window.setTimeout(() => {
      apiRequest<{ available: boolean; normalized: string | null; reason?: string }>(
        `/api/bio/check-handle?handle=${encodeURIComponent(clean)}`,
        { token }
      )
        .then((res) => {
          if (res.available) {
            setHandleCheck({ status: 'available', normalized: res.normalized });
          } else if (res.reason === 'HANDLE_TAKEN') {
            setHandleCheck({ status: 'taken', normalized: res.normalized });
          } else {
            setHandleCheck({ status: 'invalid', normalized: null });
          }
        })
        .catch(() => {
          setHandleCheck({ status: 'idle' });
        });
    }, 320);

    return () => window.clearTimeout(timer);
  }, [handleInput, profile, token]);

  const handleSaveProfile = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{
        profile: BioProfile;
        links: BioLinkItem[];
        publicUrl: string;
        qrTargetUrl: string;
      }>('/api/bio/profile', {
        method: 'PUT',
        token,
        body: {
          handle: handleInput,
          displayName,
          headline,
          bioText,
          avatarUrl: avatarUrl.trim() || null,
          avatarShape,
          avatarSize,
          themePreset,
          buttonStyle,
          buttonDesign,
          cardShadow,
          backgroundEffect,
          customAccentHex: customAccentHex.trim() || null,
          qrForegroundHex: qrFg,
          qrBackgroundHex: qrBg,
          qrErrorCorrection: qrEcc,
          socialLinks,
          vcardFields,
          isPublished,
        },
      });
      syncDraftFromProfile(res.profile);
      setLinks(res.links);
      setPublicUrl(res.publicUrl);
      setQrTargetUrl(res.qrTargetUrl);
      setFeedback({ type: 'ok', text: t.bioSavedOk });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Save failed',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddSocialChannel = () => {
    if (!newSocialUrl.trim()) return;
    const meta = SOCIAL_PLATFORM_META.find((m) => m.id === newSocialPlatform);
    setSocialLinks((prev) => [
      ...prev,
      {
        platform: newSocialPlatform,
        url: newSocialUrl.trim(),
        label: locale === 'ar' ? meta?.labelAr : meta?.labelEn,
      },
    ]);
    setNewSocialUrl('');
  };

  const handleRemoveSocialChannel = (index: number) => {
    setSocialLinks((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleUploadVideoFile = async (
    e: ChangeEvent<HTMLInputElement>,
    target: 'new' | 'edit'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingVideo(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('video', file);
      const res = await apiRequest<{ videoUrl: string; storageTarget?: 'hostinger' | 'local' }>(
        '/api/bio/video',
        {
          method: 'POST',
          token,
          formData: fd,
        }
      );
      if (target === 'new') {
        setNewBlockUrl(res.videoUrl);
        if (!newBlockTitle.trim()) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
          setNewBlockTitle(cleanName || (locale === 'ar' ? 'فيديو تعريفي' : 'Featured Video'));
        }
      } else {
        setEditUrl(res.videoUrl);
      }
      setFeedback({
        type: 'ok',
        text:
          res.storageTarget === 'hostinger'
            ? locale === 'ar'
              ? 'تم رفع الفيديو إلى Hostinger بنجاح، اضغط إضافة لعرضه.'
              : 'Video uploaded to Hostinger successfully.'
            : locale === 'ar'
              ? 'تم رفع الفيديو بنجاح، اضغط إضافة لعرضه.'
              : 'Video uploaded successfully.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Video upload failed',
      });
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleSelectNewIconKey = (nextKey: BioLinkIconKey) => {
    const prevHint = getLinkInputHint(newBlockIconKey);
    const nextHint = getLinkInputHint(nextKey);
    const trimmedTitle = newBlockTitle.trim();
    const isPrevAutoTitle =
      !trimmedTitle ||
      trimmedTitle === prevHint.defaultTitleAr ||
      trimmedTitle === prevHint.defaultTitleEn;

    setNewBlockIconKey(nextKey);
    if (isPrevAutoTitle) {
      const autoTitle = locale === 'ar' ? nextHint.defaultTitleAr : nextHint.defaultTitleEn;
      setNewBlockTitle(autoTitle || '');
    }
  };

  const handleAddBlock = async (e: FormEvent) => {
    e.preventDefault();
    setAddingBlock(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>('/api/bio/links', {
        method: 'POST',
        token,
        body: {
          blockType: newBlockType,
          iconKey: newBlockIconKey,
          title: newBlockTitle,
          subtitle: newBlockSubtitle,
          url: newBlockUrl,
          linkedPdfId: newBlockType === 'pdf_document' ? Number(newBlockPdfId) : null,
          isHighlighted: newBlockHighlight,
          startsAt: fromLocalDatetimeValue(newBlockStart),
          endsAt: fromLocalDatetimeValue(newBlockEnd),
        },
      });
      setLinks(res.links);
      setNewBlockIconKey('auto');
      setNewBlockTitle('');
      setNewBlockSubtitle('');
      setNewBlockUrl('');
      setNewBlockHighlight(false);
      setNewBlockStart('');
      setNewBlockEnd('');
      setFeedback({
        type: 'ok',
        text: locale === 'ar' ? 'تمت إضافة العنصر بنجاح.' : 'Block added to your Bio page.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to add block',
      });
    } finally {
      setAddingBlock(false);
    }
  };

  const handleAddQrBlock = async (input: {
    title: string;
    subtitle: string;
    payload: string;
    iconKey: string;
    isHighlighted: boolean;
  }): Promise<boolean> => {
    setAddingBlock(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>('/api/bio/links', {
        method: 'POST',
        token,
        body: {
          blockType: 'qr_code',
          iconKey: input.iconKey || 'auto',
          title: input.title,
          subtitle: input.subtitle,
          url: input.payload,
          linkedPdfId: null,
          isHighlighted: input.isHighlighted,
          startsAt: fromLocalDatetimeValue(newBlockStart),
          endsAt: fromLocalDatetimeValue(newBlockEnd),
        },
      });
      setLinks(res.links);
      setNewBlockStart('');
      setNewBlockEnd('');
      setFeedback({
        type: 'ok',
        text: locale === 'ar' ? 'تمت إضافة بطاقة رمز QR إلى صفحتك بنجاح.' : 'QR code card added to your Bio page.',
      });
      return true;
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to add QR code block',
      });
      return false;
    } finally {
      setAddingBlock(false);
    }
  };

  const handleToggleLinkActive = async (link: BioLinkItem) => {
    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>(`/api/bio/links/${link.id}`, {
        method: 'PATCH',
        token,
        body: { isActive: !link.isActive },
      });
      setLinks(res.links);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Update failed',
      });
    }
  };

  const handleToggleLinkHighlight = async (link: BioLinkItem) => {
    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>(`/api/bio/links/${link.id}`, {
        method: 'PATCH',
        token,
        body: { isHighlighted: !link.isHighlighted },
      });
      setLinks(res.links);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Update failed',
      });
    }
  };

  const handleUploadAvatarFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadingAvatar(true);
    setFeedback(null);
    try {
      const fd = new FormData();
      fd.append('avatar', file);
      const res = await apiRequest<{
        avatarUrl: string;
        profile: BioProfile;
        storageTarget?: 'hostinger' | 'local';
      }>('/api/bio/avatar', {
        method: 'POST',
        token,
        formData: fd,
      });
      setAvatarPreviewFailed(false);
      setAvatarUrl(res.avatarUrl);
      setProfile(res.profile);
      setFeedback({
        type: 'ok',
        text:
          res.storageTarget === 'hostinger'
            ? locale === 'ar'
              ? 'تم رفع الصورة الشخصية إلى Hostinger وتحديثها بنجاح.'
              : 'Profile photo uploaded to Hostinger.'
            : locale === 'ar'
              ? 'تم رفع الصورة الشخصية وتحديثها بنجاح.'
              : 'Profile photo uploaded.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Image upload failed',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setUploadingAvatar(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ ok: boolean; profile: BioProfile }>('/api/bio/avatar', {
        method: 'DELETE',
        token,
      });
      setAvatarUrl('');
      setProfile(res.profile);
      setFeedback({
        type: 'ok',
        text: locale === 'ar' ? 'تمت إزالة الصورة الشخصية.' : 'Profile photo removed.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to remove photo',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleDeleteLink = async (linkId: number) => {
    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>(`/api/bio/links/${linkId}`, {
        method: 'DELETE',
        token,
      });
      setLinks(res.links);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Delete failed',
      });
    }
  };

  const handleMoveLink = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= links.length) return;
    const reordered = [...links];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    setLinks(reordered);

    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>('/api/bio/links/reorder', {
        method: 'POST',
        token,
        body: { orderedIds: reordered.map((l) => l.id) },
      });
      setLinks(res.links);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Reorder failed',
      });
    }
  };

  const openEditLinkModal = (link: BioLinkItem) => {
    setEditingLink(link);
    setEditIconKey((link.iconKey as BioLinkIconKey) || 'auto');
    setEditTitle(link.title);
    setEditSubtitle(link.subtitle);
    setEditUrl(link.url);
    setEditPdfId(link.linkedPdfId ?? '');
    setEditHighlight(link.isHighlighted);
    setEditStart(toLocalDatetimeValue(link.startsAt));
    setEditEnd(toLocalDatetimeValue(link.endsAt));
  };

  const handleSaveEditBlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingLink) return;
    setSavingBlock(true);
    setFeedback(null);
    try {
      const res = await apiRequest<{ links: BioLinkItem[] }>(`/api/bio/links/${editingLink.id}`, {
        method: 'PATCH',
        token,
        body: {
          iconKey: editIconKey,
          title: editTitle,
          subtitle: editSubtitle,
          url: editUrl,
          linkedPdfId: editingLink.blockType === 'pdf_document' ? Number(editPdfId) : null,
          isHighlighted: editHighlight,
          startsAt: fromLocalDatetimeValue(editStart),
          endsAt: fromLocalDatetimeValue(editEnd),
        },
      });
      setLinks(res.links);
      setEditingLink(null);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof ApiError ? err.message : 'Failed to update block',
      });
    } finally {
      setSavingBlock(false);
    }
  };

  const handleDownloadBioQr = async (format: 'svg' | 'png') => {
    if (!profile) return;
    try {
      const res = await fetch(`/api/bio/qr?format=${format}&download=1`, {
        headers: token && token !== 'cookie' ? { Authorization: `Bearer ${token}` } : undefined,
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Download failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `bio-${profile.handle}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setFeedback({
        type: 'err',
        text: locale === 'ar' ? 'تعذر تنزيل رمز QR' : 'Unable to download Bio QR',
      });
    }
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const signatureHtml = useMemo(() => {
    if (!profile || !publicUrl) return '';
    const liveDraftProfile: BioProfile = {
      ...profile,
      displayName: displayName || profile.displayName,
      headline,
      vcardFields,
    };
    return buildEmailSignatureHtml(liveDraftProfile, publicUrl, locale, includeQrInSig);
  }, [profile, publicUrl, displayName, headline, vcardFields, locale, includeQrInSig]);

  const copyRichEmailSignature = async () => {
    if (!signatureHtml || !profile) return;
    const plainFallback = [
      displayName || profile.displayName,
      [vcardFields.jobTitle, vcardFields.company].filter(Boolean).join(' · ') || headline,
      [vcardFields.phone, vcardFields.email].filter(Boolean).join(' | '),
      publicUrl,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
        const htmlBlob = new Blob([signatureHtml], { type: 'text/html' });
        const textBlob = new Blob([plainFallback], { type: 'text/plain' });
        await navigator.clipboard.write([
          new ClipboardItem({ 'text/html': htmlBlob, 'text/plain': textBlob }),
        ]);
      } else {
        await navigator.clipboard.writeText(plainFallback);
      }
      setCopiedKey('rich_sig');
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      await copyText('rich_sig', signatureHtml);
    }
  };

  const previewPayload = useMemo<BioPublicPayload | null>(() => {
    if (!profile) return null;
    const nowIso = new Date().toISOString();
    const visibleLinks = links
      .filter((l) => {
        if (!l.isActive) return false;
        if (l.startsAt && l.startsAt > nowIso) return false;
        if (l.endsAt && l.endsAt < nowIso) return false;
        return true;
      })
      .map((l) => {
        const clientEmbed = parseClientEmbedPreview(l.blockType, l.url);
        return {
          id: l.id,
          blockType: l.blockType,
          iconKey: l.iconKey ?? null,
          title: l.title,
          subtitle: l.subtitle,
          url: l.resolvedUrl || l.url,
          embedUrl: l.embedUrl || clientEmbed?.embedUrl || null,
          embedProvider: l.embedProvider || clientEmbed?.embedProvider || null,
          isHighlighted: l.isHighlighted,
        };
      });

    return {
      profile: {
        handle: handleInput.trim().replace(/^@+/, '').toLowerCase() || profile.handle,
        displayName: displayName || profile.displayName,
        headline,
        bioText,
        avatarUrl: avatarUrl.trim() || null,
        avatarShape,
        avatarSize,
        themePreset,
        buttonStyle,
        buttonDesign,
        cardShadow,
        backgroundEffect,
        customAccentHex: customAccentHex.trim() || null,
        socialLinks,
        vcardAvailable: Boolean(
          displayName || vcardFields.email || vcardFields.phone || vcardFields.company || vcardFields.website
        ),
        vcardSummary: {
          company: vcardFields.company,
          jobTitle: vcardFields.jobTitle,
          location: vcardFields.location,
        },
      },
      links: visibleLinks,
      publicUrl: publicUrl || `/@${profile.handle}`,
    };
  }, [
    profile,
    links,
    handleInput,
    displayName,
    headline,
    bioText,
    avatarUrl,
    avatarShape,
    avatarSize,
    themePreset,
    buttonStyle,
    buttonDesign,
    cardShadow,
    backgroundEffect,
    customAccentHex,
    socialLinks,
    vcardFields,
    publicUrl,
  ]);

  if (loading) {
    return (
      <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center text-sm text-slate-500">
        {locale === 'ar' ? 'جارٍ تحميل استوديو صفحة الروابط...' : 'Loading Link-in-Bio Studio...'}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {feedback && (
        <div
          className={`px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Public Handle Bar */}
      {profile && mode !== 'qr_studio' && (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#966B1D]">
              {locale === 'ar' ? 'رابطك الموحد العام' : 'Your Public Link-in-Bio URL'}
            </div>
            <div className="mt-0.5 flex items-center gap-2 min-w-0" dir="ltr">
              <span className="font-mono text-sm font-semibold text-[#0F172A] truncate">
                {publicUrl}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('public_url', publicUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#0F172A] bg-[#F8F7F4] border border-[#E2DFD7] hover:bg-[#ECEAE3] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedKey === 'public_url' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.copied}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>{t.copyLink}</span>
                </>
              )}
            </button>
            <a
              href={`/@${profile.handle}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-lg whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{t.bioOpenLive}</span>
            </a>
          </div>
        </div>
      )}

      {/* MODE 1: STREAMLINED SPLIT-PANE LINK-IN-BIO HUB */}
      {mode === 'bio_hub' && profile && (
        <div className="grid xl:grid-cols-[1.38fr_1fr] gap-6 items-start">
          {/* Left Editor Column */}
          <div className="space-y-4 min-w-0">
            {/* Clean 4-Tab Sub-Navigation */}
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-1.5 grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {[
                {
                  id: 'links' as const,
                  label: locale === 'ar' ? 'الروابط' : 'Links',
                  icon: Link2,
                  count: links.length,
                },
                {
                  id: 'profile' as const,
                  label: locale === 'ar' ? 'الصورة والبيانات' : 'Profile & Photo',
                  icon: User,
                },
                {
                  id: 'design' as const,
                  label: locale === 'ar' ? 'المظهر والألوان' : 'Appearance',
                  icon: Palette,
                },
                {
                  id: 'inquiries' as const,
                  label: locale === 'ar' ? 'الرسائل' : 'Inquiries',
                  icon: Inbox,
                  count: unreadInquiries,
                },
              ].map((sub) => {
                const Icon = sub.icon;
                const active = hubSubTab === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setHubSubTab(sub.id)}
                    className={`flex items-center justify-center gap-1.5 py-2.5 px-2.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[#0B1221] text-[#F5F2EB]'
                        : 'text-slate-600 hover:bg-[#F8F7F4] hover:text-[#0F172A]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#D9AE57]' : ''}`} />
                    <span>{sub.label}</span>
                    {'count' in sub && typeof sub.count === 'number' && sub.count > 0 && (
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          active ? 'text-[#D9AE57]' : sub.id === 'inquiries' ? 'text-[#966B1D] font-bold' : 'text-slate-400'
                        }`}
                      >
                        ({sub.count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* SUB-TAB 1: LINKS & MEDIA */}
            {hubSubTab === 'links' && (
              <div className="space-y-4">
                {/* Quick-Add Link / Video / Media Card */}
                <form
                  onSubmit={handleAddBlock}
                  className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      {locale === 'ar' ? 'إضافة رابط أو فيديو' : 'Add Link or Video'}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setShowAdvancedAdd((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E40AF] hover:underline cursor-pointer"
                    >
                      <span>
                        {showAdvancedAdd
                          ? locale === 'ar'
                            ? 'إخفاء الجدولة والوصف'
                            : 'Hide subtitle & schedule'
                          : locale === 'ar'
                            ? 'وصف وجدولة وقت الظهور'
                            : 'Subtitle & schedule'}
                      </span>
                      {showAdvancedAdd ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  {/* Direct Block Type Selector Pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                    {(
                      [
                        { id: 'link', label: t.bioBlockTypeLink, icon: Link2 },
                        {
                          id: 'video_embed',
                          label: locale === 'ar' ? 'عرض فيديو' : t.bioBlockTypeVideo,
                          icon: Play,
                        },
                        { id: 'pdf_document', label: t.bioBlockTypePdf, icon: FileText },
                        {
                          id: 'inquiry_form',
                          label: locale === 'ar' ? 'نموذج تواصل' : 'Inquiry Form',
                          icon: MessageSquare,
                        },
                        { id: 'audio_embed', label: t.bioBlockTypeAudio, icon: Headphones },
                      ] as const
                    ).map((item) => {
                      const Icon = item.icon;
                      const active = newBlockType === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setNewBlockType(item.id)}
                          className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-[#0B1221] text-[#F5F2EB] border-[#0B1221]'
                              : 'bg-[#F8F7F4] text-slate-700 border-[#E2DFD7] hover:bg-[#ECEAE3]'
                          }`}
                        >
                          <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#D9AE57]' : ''}`} />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {newBlockType === 'link' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {locale === 'ar' ? 'نوع البطاقة / المنصة' : 'Platform / Card Icon'}
                      </label>
                      <div className="flex items-center gap-2.5">
                        <BioLinkBadge
                          url={newBlockUrl}
                          blockType={newBlockType}
                          iconKey={newBlockIconKey}
                          sizeClass="w-10 h-10"
                        />
                        <select
                          value={newBlockIconKey}
                          onChange={(e) => handleSelectNewIconKey(e.target.value as BioLinkIconKey)}
                          className="w-full px-3 py-2.5 text-xs font-semibold bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                        >
                          {BIO_ICON_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {locale === 'ar' ? opt.labelAr : opt.labelEn}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  )}

                  {(() => {
                    const linkHint = getLinkInputHint(newBlockIconKey);
                    const helperText =
                      locale === 'ar' ? linkHint.helperAr : linkHint.helperEn;
                    return (
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {t.bioBlockTitleLabel}
                          </label>
                          <input
                            type="text"
                            required={newBlockType !== 'pdf_document'}
                            value={newBlockTitle}
                            onChange={(e) => setNewBlockTitle(e.target.value)}
                            placeholder={
                              newBlockType === 'video_embed'
                                ? locale === 'ar'
                                  ? 'مثال: فيديو تعريفي عن خدماتنا'
                                  : 'e.g. Company Promo Video'
                                : newBlockType === 'inquiry_form'
                                  ? locale === 'ar'
                                    ? 'مثال: احجز استشارة أو أرسل استفسارك'
                                    : 'e.g. Send an Inquiry'
                                  : newBlockType === 'header'
                                    ? locale === 'ar'
                                      ? 'مثال: مشاريعي وملفاتي'
                                      : 'e.g. Featured Work'
                                    : locale === 'ar'
                                      ? linkHint.defaultTitleAr || 'مثال: واتساب أو موقعنا على الخريطة'
                                      : linkHint.defaultTitleEn || 'e.g. WhatsApp or Instagram'
                            }
                            className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                          />
                        </div>

                        {newBlockType === 'pdf_document' ? (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {t.bioBlockSelectPdf}
                            </label>
                            {activePdfs.length === 0 ? (
                              <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2.5">
                                {locale === 'ar'
                                  ? 'لا توجد ملفات PDF نشطة بعد.'
                                  : 'No active PDFs uploaded yet.'}
                              </div>
                            ) : (
                              <select
                                value={newBlockPdfId}
                                onChange={(e) => setNewBlockPdfId(Number(e.target.value))}
                                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                              >
                                {activePdfs.map((pdf) => (
                                  <option key={pdf.id} value={pdf.id}>
                                    {pdf.title}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>
                        ) : newBlockType === 'video_embed' ? (
                          <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-700">
                              {locale === 'ar'
                                ? 'ارفع فيديو من جهازك أو الصق رابط يوتيوب / MP4'
                                : 'Upload Video or Paste YouTube / MP4 URL'}
                            </label>
                            <div className="flex items-center gap-2">
                              <input
                                ref={videoInputRef}
                                type="file"
                                accept="video/mp4,video/webm,video/quicktime"
                                onChange={(e) => handleUploadVideoFile(e, 'new')}
                                className="hidden"
                              />
                              <button
                                type="button"
                                disabled={uploadingVideo}
                                onClick={() => videoInputRef.current?.click()}
                                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-bold text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
                              >
                                {uploadingVideo ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Upload className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {uploadingVideo
                                    ? locale === 'ar'
                                      ? 'جارٍ الرفع...'
                                      : 'Uploading...'
                                    : locale === 'ar'
                                      ? 'رفع فيديو'
                                      : 'Upload Video'}
                                </span>
                              </button>
                              <input
                                type="text"
                                dir="ltr"
                                required
                                value={newBlockUrl}
                                onChange={(e) => setNewBlockUrl(e.target.value)}
                                placeholder="https://youtube.com/... or MP4"
                                className="w-full min-w-0 px-3 py-2.5 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                              />
                            </div>
                          </div>
                        ) : newBlockType === 'inquiry_form' ? (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {locale === 'ar'
                                ? 'رابط/رقم واتساب اختياري للمحادثة المباشرة'
                                : 'Optional WhatsApp / Direct Chat URL'}
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={newBlockUrl}
                              onChange={(e) => setNewBlockUrl(e.target.value)}
                              placeholder="0770... or https://wa.me/..."
                              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                            />
                          </div>
                        ) : newBlockType !== 'header' ? (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {newBlockType === 'audio_embed'
                                ? t.bioBlockUrlLabel
                                : locale === 'ar'
                                  ? linkHint.labelAr
                                  : linkHint.labelEn}
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              required
                              value={newBlockUrl}
                              onChange={(e) => setNewBlockUrl(e.target.value)}
                              placeholder={
                                newBlockType === 'audio_embed'
                                  ? 'https://open.spotify.com/track/...'
                                  : linkHint.placeholder
                              }
                              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                            />
                            {newBlockType === 'link' && helperText && (
                              <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                                {helperText}
                              </p>
                            )}
                            {newBlockType === 'link' && newBlockIconKey === 'map' && (
                              <div className="mt-3 pt-3 border-t border-[#E2DFD7]">
                                <LocationMapPicker
                                  locale={locale}
                                  lat={extractCoordsFromMapsUrl(newBlockUrl)?.lat || ''}
                                  lng={extractCoordsFromMapsUrl(newBlockUrl)?.lng || ''}
                                  onChange={(nextLat, nextLng, placeName) => {
                                    setNewBlockUrl(
                                      `https://www.google.com/maps?q=${nextLat},${nextLng}`
                                    );
                                    if (placeName && !newBlockSubtitle.trim()) {
                                      setNewBlockSubtitle(placeName);
                                    }
                                  }}
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {t.bioBlockSubtitleLabel}
                            </label>
                            <input
                              type="text"
                              value={newBlockSubtitle}
                              onChange={(e) => setNewBlockSubtitle(e.target.value)}
                              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Optional Subtitle (and Icon override for non-link blocks) */}
                  {newBlockType !== 'header' && (
                    <div className={newBlockType === 'link' ? '' : 'grid sm:grid-cols-2 gap-3 items-center'}>
                      {newBlockType !== 'link' && (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {locale === 'ar' ? 'أيقونة البطاقة' : 'Card Icon Badge'}
                          </label>
                          <div className="flex items-center gap-2.5">
                            <BioLinkBadge
                              url={newBlockUrl}
                              blockType={newBlockType}
                              iconKey={newBlockIconKey}
                              sizeClass="w-10 h-10"
                            />
                            <select
                              value={newBlockIconKey}
                              onChange={(e) => handleSelectNewIconKey(e.target.value as BioLinkIconKey)}
                              className="w-full px-3 py-2 text-xs font-semibold bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                            >
                              {BIO_ICON_OPTIONS.map((opt) => (
                                <option key={opt.id} value={opt.id}>
                                  {locale === 'ar' ? opt.labelAr : opt.labelEn}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {t.bioBlockSubtitleLabel}
                        </label>
                        <input
                          type="text"
                          value={newBlockSubtitle}
                          onChange={(e) => setNewBlockSubtitle(e.target.value)}
                          placeholder={
                            locale === 'ar'
                              ? 'اختياري (مثال: اسم المحل أو العنوان)'
                              : 'Optional secondary text'
                          }
                          className="w-full px-3.5 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                        />
                      </div>
                    </div>
                  )}

                  {showAdvancedAdd && (
                    <div className="space-y-3 pt-2 border-t border-[#ECEAE3]">
                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {t.bioBlockScheduleStart}
                          </label>
                          <input
                            type="datetime-local"
                            dir="ltr"
                            value={newBlockStart}
                            onChange={(e) => setNewBlockStart(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {t.bioBlockScheduleEnd}
                          </label>
                          <input
                            type="datetime-local"
                            dir="ltr"
                            value={newBlockEnd}
                            onChange={(e) => setNewBlockEnd(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    {newBlockType !== 'header' ? (
                      <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newBlockHighlight}
                          onChange={(e) => setNewBlockHighlight(e.target.checked)}
                        />
                        <Sparkles className="w-3.5 h-3.5 text-[#966B1D]" />
                        <span>{t.bioBlockHighlight}</span>
                      </label>
                    ) : (
                      <span />
                    )}

                    <button
                      type="submit"
                      disabled={
                        addingBlock ||
                        uploadingVideo ||
                        (newBlockType === 'pdf_document' && activePdfs.length === 0)
                      }
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>{addingBlock ? '...' : t.bioAddBlockBtn}</span>
                    </button>
                  </div>
                </form>

                {/* Existing Links List */}
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between pb-3 border-b border-[#ECEAE3]">
                    <h2 className="text-sm font-bold text-[#0F172A]">
                      {locale === 'ar' ? 'روابط صفحتك' : 'Your Active Links'}
                    </h2>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {links.length}
                    </span>
                  </div>

                  {links.length === 0 ? (
                    <div className="py-8 text-center text-xs text-slate-500">
                      {locale === 'ar'
                        ? 'أضف أول رابط أو فيديو لك من الأعلى ليظهر فوراً في المعاينة.'
                        : 'Add your first link or video above to see it live in the preview.'}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {links.map((item, idx) => (
                        <div
                          key={item.id}
                          className={`border rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 transition-colors ${
                            item.isActive
                              ? 'bg-[#F8F7F4] border-[#E2DFD7]'
                              : 'bg-slate-50 border-slate-200 opacity-65'
                          }`}
                        >
                          {/* Row 1: Crisp icon + full readable title & subtitle */}
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            {item.blockType === 'header' ? (
                              <span className="w-11 h-11 rounded-xl bg-white border border-[#E2DFD7] flex items-center justify-center text-[#1E40AF] shrink-0">
                                <Type className="w-5 h-5" />
                              </span>
                            ) : item.blockType === 'qr_code' ? (
                              <span className="w-11 h-11 rounded-xl bg-[#0B1221] border border-[#1E2C47] flex items-center justify-center text-[#D9AE57] shrink-0">
                                <QrCode className="w-5 h-5" />
                              </span>
                            ) : item.blockType === 'inquiry_form' ? (
                              <span className="w-11 h-11 rounded-xl bg-[#FBF6EB] border border-[#E7CFA0] flex items-center justify-center text-[#966B1D] shrink-0">
                                <MessageSquare className="w-5 h-5" />
                              </span>
                            ) : (
                              <BioLinkBadge
                                url={item.resolvedUrl || item.url}
                                blockType={item.blockType}
                                iconKey={item.iconKey}
                                sizeClass="w-11 h-11"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-sm font-bold text-[#0F172A] truncate">
                                  {item.title}
                                </span>
                                {item.blockType !== 'header' && (
                                  <span className="sm:hidden inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-mono font-bold tabular-nums bg-white border border-[#E2DFD7] text-slate-600 shrink-0">
                                    {item.clickCount}
                                  </span>
                                )}
                              </div>
                              {(item.startsAt || item.endsAt) && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[#966B1D]">
                                  <Calendar className="w-3 h-3" />
                                  <span>{locale === 'ar' ? 'مجدول' : 'Scheduled'}</span>
                                </span>
                              )}
                              {item.url && (
                                <div
                                  className={`mt-0.5 text-xs text-slate-500 truncate ${item.blockType === 'qr_code' ? '' : 'font-mono'}`}
                                  dir={item.blockType === 'qr_code' ? 'auto' : 'ltr'}
                                >
                                  {item.blockType === 'qr_code'
                                    ? (() => {
                                        const parsed = parseQrDetails(item.url, locale);
                                        return parsed.summary
                                          ? `${parsed.kindLabel} • ${parsed.summary}`
                                          : parsed.kindLabel;
                                      })()
                                    : item.resolvedUrl || item.url}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Row 2 on mobile / Right rail on desktop: clean tap-friendly controls */}
                          <div className="flex items-center justify-end gap-1.5 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-[#ECEAE3] shrink-0">
                            {item.blockType !== 'header' && (
                              <>
                                <span className="hidden sm:inline-flex px-2 py-1 text-[11px] font-mono tabular-nums text-slate-600">
                                  {item.clickCount}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleLinkHighlight(item)}
                                  title={t.bioBlockHighlight}
                                  className={`w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border rounded-lg cursor-pointer transition-colors ${
                                    item.isHighlighted
                                      ? 'border-[#D9AE57] bg-amber-50 text-[#966B1D]'
                                      : 'border-[#E2DFD7] bg-white text-slate-400 hover:text-[#966B1D]'
                                  }`}
                                >
                                  <Star
                                    className="w-4 h-4 sm:w-3.5 sm:h-3.5"
                                    fill={item.isHighlighted ? 'currentColor' : 'none'}
                                  />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => handleMoveLink(idx, -1)}
                              title="Move up"
                              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border border-[#E2DFD7] bg-white rounded-lg text-slate-600 hover:text-[#0F172A] disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === links.length - 1}
                              onClick={() => handleMoveLink(idx, 1)}
                              title="Move down"
                              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border border-[#E2DFD7] bg-white rounded-lg text-slate-600 hover:text-[#0F172A] disabled:opacity-35 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditLinkModal(item)}
                              title="Edit"
                              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border border-[#E2DFD7] bg-white rounded-lg text-slate-600 hover:text-[#1E40AF] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLinkActive(item)}
                              title={item.isActive ? 'Hide' : 'Show'}
                              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border border-[#E2DFD7] bg-white rounded-lg text-slate-600 hover:text-[#0F172A] cursor-pointer"
                            >
                              {item.isActive ? (
                                <Eye className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-700" />
                              ) : (
                                <EyeOff className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-slate-400" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteLink(item.id)}
                              title="Delete"
                              className="w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center border border-[#E2DFD7] bg-white rounded-lg text-slate-600 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* SUB-TAB 4: INQUIRIES INBOX */}
            {hubSubTab === 'inquiries' && (
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold text-[#0F172A] flex items-center gap-2">
                      <Inbox className="w-4 h-4 text-[#966B1D]" />
                      <span>{locale === 'ar' ? 'صندوق الرسائل والاستفسارات' : 'Inquiries Inbox'}</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {locale === 'ar'
                        ? 'الرسائل المرسلة من نموذج التواصل في صفحتك'
                        : 'Messages submitted from inquiry form blocks on your Bio page'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void loadInquiries()}
                    disabled={loadingInquiries}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-[#F8F7F4] border border-[#E2DFD7] hover:bg-[#ECEAE3] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingInquiries ? 'animate-spin' : ''}`} />
                    <span>{locale === 'ar' ? 'تحديث' : 'Refresh'}</span>
                  </button>
                </div>

                {/* Filter + Search */}
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                  <div className="inline-flex items-center rounded-lg border border-[#E2DFD7] bg-[#F8F7F4] p-0.5">
                    {(['all', 'new', 'handled'] as const).map((st) => {
                      const active = inquiryFilter === st;
                      const label =
                        st === 'all'
                          ? locale === 'ar'
                            ? 'الكل'
                            : 'All'
                          : st === 'new'
                            ? locale === 'ar'
                              ? 'جديد'
                              : 'New'
                            : locale === 'ar'
                              ? 'تم التعامل'
                              : 'Handled';
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => {
                            setInquiryFilter(st);
                            void loadInquiries(st);
                          }}
                          className={`px-3 py-1 text-[11px] font-semibold rounded-md cursor-pointer transition whitespace-nowrap ${
                            active
                              ? 'bg-[#0B1221] text-white'
                              : 'text-slate-600 hover:text-[#0F172A]'
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="relative flex-1 min-w-[180px] max-w-xs">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                    <input
                      type="text"
                      value={inquirySearch}
                      onChange={(e) => setInquirySearch(e.target.value)}
                      placeholder={locale === 'ar' ? 'ابحث بالاسم أو الرسالة...' : 'Search name or message...'}
                      className="w-full ps-8 pe-3 py-1.5 text-xs bg-[#F8F7F4] border border-[#E2DFD7] rounded-lg focus:outline-none focus:bg-white focus:border-[#0B1221]"
                    />
                  </div>
                </div>

                {/* Inquiry List */}
                {loadingInquiries ? (
                  <p className="text-xs text-slate-500 py-8 text-center">
                    {locale === 'ar' ? 'جارٍ التحميل...' : 'Loading inquiries...'}
                  </p>
                ) : (() => {
                  const q = inquirySearch.trim().toLowerCase();
                  const visible = q
                    ? inquiries.filter(
                        (item) =>
                          item.senderName.toLowerCase().includes(q) ||
                          item.senderContact.toLowerCase().includes(q) ||
                          item.message.toLowerCase().includes(q)
                      )
                    : inquiries;

                  if (visible.length === 0) {
                    return (
                      <div className="border border-dashed border-[#DFDCD2] rounded-xl py-10 px-4 text-center space-y-1.5">
                        <p className="text-sm font-semibold text-[#0F172A]">
                          {locale === 'ar' ? 'لا توجد رسائل بعد' : 'No inquiries yet'}
                        </p>
                        <p className="text-xs text-slate-500">
                          {locale === 'ar'
                            ? 'أضف كتلة "نموذج تواصل" من تبويب الروابط لبدء استقبال استفسارات العملاء.'
                            : 'Add an "Inquiry Form" block from the Links tab to start capturing leads.'}
                        </p>
                      </div>
                    );
                  }

                  return (
                    <div className="divide-y divide-[#ECEAE3] border border-[#E2DFD7] rounded-xl overflow-hidden">
                      {visible.map((inq) => {
                        const replyHref = buildSafeReplyHref(inq.senderContact);
                        const confirming = confirmDeleteInquiryId === inq.id;
                        return (
                          <div key={inq.id} className="p-4 space-y-2.5 bg-white hover:bg-[#FCFBF8] transition-colors">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-bold text-[#0F172A]">{inq.senderName}</span>
                                  <span className="text-slate-300">·</span>
                                  <span className="font-mono text-[#1E40AF]" dir="ltr">
                                    {inq.senderContact}
                                  </span>
                                  <span className="text-slate-300">·</span>
                                  <span
                                    className={`font-semibold ${
                                      inq.status === 'new' ? 'text-[#966B1D]' : 'text-emerald-700'
                                    }`}
                                  >
                                    {inq.status === 'new'
                                      ? locale === 'ar'
                                        ? 'جديد'
                                        : 'New'
                                      : locale === 'ar'
                                        ? 'تم التعامل'
                                        : 'Handled'}
                                  </span>
                                </div>
                                {inq.linkTitle ? (
                                  <div className="text-[11px] text-slate-500 mt-0.5">
                                    {inq.linkTitle} ·{' '}
                                    <span className="font-mono tabular-nums">
                                      {new Date(inq.createdAt).toLocaleString()}
                                    </span>
                                  </div>
                                ) : (
                                  <div className="text-[11px] font-mono tabular-nums text-slate-500 mt-0.5">
                                    {new Date(inq.createdAt).toLocaleString()}
                                  </div>
                                )}
                              </div>
                            </div>

                            <p className="text-sm text-slate-700 whitespace-pre-line leading-relaxed">
                              {inq.message}
                            </p>

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() => void handleToggleInquiryStatus(inq)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-[#E2DFD7] bg-[#F8F7F4] hover:bg-[#ECEAE3] rounded-lg text-[#0F172A] cursor-pointer whitespace-nowrap"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>
                                  {inq.status === 'new'
                                    ? locale === 'ar'
                                      ? 'تحديد كمعالج'
                                      : 'Mark handled'
                                    : locale === 'ar'
                                      ? 'إعادة فتح'
                                      : 'Reopen'}
                                </span>
                              </button>
                              {replyHref ? (
                                <a
                                  href={replyHref}
                                  target={replyHref.startsWith('mailto:') ? undefined : '_blank'}
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold border border-[#C7D2FE] bg-[#EEF2FF] text-[#1E40AF] hover:bg-[#E0E7FF] rounded-lg whitespace-nowrap"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>{locale === 'ar' ? 'رد مباشر' : 'Reply'}</span>
                                </a>
                              ) : null}
                              {confirming ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleDeleteInquiry(inq.id)}
                                    className="px-2.5 py-1 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer whitespace-nowrap"
                                  >
                                    {locale === 'ar' ? 'تأكيد الحذف' : 'Confirm delete'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteInquiryId(null)}
                                    className="px-2 py-1 text-xs text-slate-600 hover:text-[#0F172A] cursor-pointer"
                                  >
                                    {t.cancel}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteInquiryId(inq.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer ms-auto"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>{locale === 'ar' ? 'حذف' : 'Delete'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {/* SUB-TAB 2: PROFILE PHOTO, IDENTITY & SOCIALS */}
            {hubSubTab === 'profile' && (
              <form
                onSubmit={handleSaveProfile}
                className="bg-white border border-[#E2DFD7] rounded-xl p-5 sm:p-6 space-y-5"
              >
                {/* Avatar Upload & Layout Studio */}
                <div className="bg-[#F8F7F4] border border-[#E2DFD7] rounded-xl p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4 min-w-0">
                      {avatarUrl && !avatarPreviewFailed ? (
                        <img
                          src={avatarUrl}
                          alt={displayName || profile.handle}
                          referrerPolicy="no-referrer"
                          onError={() => setAvatarPreviewFailed(true)}
                          className={`object-cover border-2 border-[#D9AE57] bg-white shrink-0 transition-all ${
                            avatarShape === 'banner'
                              ? 'w-32 h-16 rounded-xl'
                              : avatarShape === 'square'
                                ? 'w-20 h-20 rounded-2xl'
                                : 'w-20 h-20 rounded-full'
                          }`}
                        />
                      ) : (
                        <div
                          className={`bg-[#0B1221] text-[#D9AE57] flex items-center justify-center text-xl font-bold shrink-0 transition-all ${
                            avatarShape === 'banner'
                              ? 'w-32 h-16 rounded-xl'
                              : avatarShape === 'square'
                                ? 'w-20 h-20 rounded-2xl'
                                : 'w-20 h-20 rounded-full'
                          }`}
                        >
                          {(displayName || profile.handle).slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0F172A]">
                          {locale === 'ar' ? 'الصورة الشخصية أو الشعار' : 'Profile Photo or Logo'}
                        </div>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {locale === 'ar'
                            ? 'صيغ PNG أو JPG أو WebP (بحد أقصى 4 ميجابايت)'
                            : 'PNG, JPG, WebP, or GIF up to 4 MB'}
                        </p>
                        {hostingerStorage?.enabled && (
                          <p className="text-[11px] font-medium mt-1 text-emerald-800">
                            {locale === 'ar'
                              ? `الحفظ السحابي مفعّل على Hostinger (${hostingerStorage.publicHost || hostingerStorage.mode.toUpperCase()})`
                              : `Hostinger direct upload active (${hostingerStorage.publicHost || hostingerStorage.mode.toUpperCase()})`}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        onChange={handleUploadAvatarFile}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={uploadingAvatar}
                        onClick={() => avatarInputRef.current?.click()}
                        className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold text-[#0B1221] bg-[#D9AE57] hover:bg-[#E4BE70] rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
                      >
                        {uploadingAvatar ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Camera className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {uploadingAvatar
                            ? locale === 'ar'
                              ? 'جارٍ الرفع...'
                              : 'Uploading...'
                            : locale === 'ar'
                              ? 'رفع صورة من الجهاز'
                              : 'Upload Photo'}
                        </span>
                      </button>

                      {avatarUrl && (
                        <button
                          type="button"
                          disabled={uploadingAvatar}
                          onClick={handleRemoveAvatar}
                          className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-semibold text-rose-700 bg-white border border-rose-200 hover:bg-rose-50 rounded-lg cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{locale === 'ar' ? 'حذف' : 'Remove'}</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => setShowAvatarUrlInput((v) => !v)}
                        className="text-xs font-semibold text-slate-600 hover:text-[#0F172A] px-2 py-1 cursor-pointer whitespace-nowrap"
                      >
                        {locale === 'ar' ? 'رابط خارجي' : 'Or paste URL'}
                      </button>
                    </div>
                  </div>

                  {/* Shape & Size Controls */}
                  <div className="pt-3 border-t border-[#E2DFD7] grid sm:grid-cols-2 gap-4 items-center">
                    <div>
                      <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                        {locale === 'ar' ? 'شكل عرض الصورة' : 'Photo Shape'}
                      </span>
                      <div className="grid grid-cols-3 gap-1.5 bg-white border border-[#E2DFD7] rounded-lg p-1">
                        {[
                          {
                            id: 'circle' as const,
                            label: locale === 'ar' ? 'دائري' : 'Circle',
                            icon: Circle,
                          },
                          {
                            id: 'square' as const,
                            label: locale === 'ar' ? 'مربع' : 'Square',
                            icon: Square,
                          },
                          {
                            id: 'banner' as const,
                            label: locale === 'ar' ? 'بانر' : 'Banner',
                            icon: RectangleHorizontal,
                          },
                        ].map((opt) => {
                          const Icon = opt.icon;
                          const selected = avatarShape === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setAvatarShape(opt.id)}
                              className={`flex items-center justify-center gap-1.5 py-2 px-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                                selected
                                  ? 'bg-[#0B1221] text-[#F5F2EB]'
                                  : 'text-slate-600 hover:bg-[#F8F7F4] hover:text-[#0F172A]'
                              }`}
                            >
                              <Icon className={`w-3.5 h-3.5 ${selected ? 'text-[#D9AE57]' : ''}`} />
                              <span>{opt.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <label
                          htmlFor="bio-avatar-size-slider"
                          className="text-xs font-semibold text-slate-700"
                        >
                          {avatarShape === 'banner'
                            ? locale === 'ar'
                              ? 'ارتفاع البانر'
                              : 'Banner Height'
                            : locale === 'ar'
                              ? 'حجم الصورة'
                              : 'Photo Size'}
                        </label>
                        <span className="text-[11px] font-mono tabular-nums font-semibold text-[#0F172A]">
                          {avatarShape === 'banner'
                            ? `${Math.round(avatarSize * 1.45)} px`
                            : `${avatarSize} px`}
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5">
                        <input
                          id="bio-avatar-size-slider"
                          type="range"
                          min={64}
                          max={180}
                          step={4}
                          value={avatarSize}
                          onChange={(e) => setAvatarSize(Number(e.target.value))}
                          className="w-full accent-[#0B1221] cursor-pointer"
                        />
                        <div className="flex items-center gap-1 shrink-0">
                          {[
                            { label: 'S', val: 72 },
                            { label: 'M', val: 96 },
                            { label: 'L', val: 136 },
                            { label: 'XL', val: 172 },
                          ].map((preset) => (
                            <button
                              key={preset.label}
                              type="button"
                              onClick={() => setAvatarSize(preset.val)}
                              className={`px-2 py-1 text-[11px] font-mono font-bold rounded border cursor-pointer transition-colors ${
                                Math.abs(avatarSize - preset.val) <= 4
                                  ? 'bg-[#0B1221] text-[#D9AE57] border-[#0B1221]'
                                  : 'bg-white text-slate-600 border-[#D4D0C5] hover:border-[#0B1221]'
                              }`}
                            >
                              {preset.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {showAvatarUrlInput && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.bioAvatarUrl}
                    </label>
                    <input
                      type="url"
                      dir="ltr"
                      value={avatarUrl}
                      onChange={(e) => setAvatarUrl(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg font-mono"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#ECEAE3]">
                  <h2 className="text-sm font-bold text-[#0F172A]">{t.bioProfileSection}</h2>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0F172A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isPublished}
                      onChange={(e) => setIsPublished(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    <span>{t.bioPublishToggle}</span>
                  </label>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.bioDisplayName}
                    </label>
                    <input
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {t.bioHandleLabel}
                    </label>
                    <div
                      className="flex items-center bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg overflow-hidden"
                      dir="ltr"
                    >
                      <span className="px-2.5 text-xs font-mono text-slate-500 border-r border-[#E2DFD7]">
                        /@
                      </span>
                      <input
                        type="text"
                        value={handleInput}
                        onChange={(e) => setHandleInput(e.target.value)}
                        className="w-full px-2.5 py-2.5 text-sm font-mono bg-transparent focus:outline-none"
                        placeholder="your-name"
                      />
                    </div>
                    <div className="mt-1 text-[11px]">
                      {handleCheck.status === 'available' && (
                        <span className="text-emerald-700 font-medium">{t.bioHandleAvailable}</span>
                      )}
                      {handleCheck.status === 'taken' && (
                        <span className="text-rose-700 font-medium">{t.bioHandleTaken}</span>
                      )}
                      {handleCheck.status === 'invalid' && (
                        <span className="text-amber-700 font-medium">{t.bioHandleInvalid}</span>
                      )}
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.bioHeadline}
                  </label>
                  <input
                    type="text"
                    value={headline}
                    onChange={(e) => setHeadline(e.target.value)}
                    placeholder={
                      locale === 'ar'
                        ? 'مثال: مصمم منتجات · متجر إلكتروني · شركة استشارات'
                        : 'e.g. Product Designer · Creative Studio'
                    }
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.bioBioText}
                  </label>
                  <textarea
                    rows={2}
                    value={bioText}
                    onChange={(e) => setBioText(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>

                {/* Social Icons Strip */}
                <div className="pt-3 border-t border-[#ECEAE3] space-y-3">
                  <span className="block text-xs font-bold text-[#0F172A]">{t.bioSocialSection}</span>
                  {socialLinks.length > 0 && (
                    <div className="space-y-1.5">
                      {socialLinks.map((soc, idx) => (
                        <div
                          key={`${soc.platform}-${idx}`}
                          className="flex items-center justify-between gap-2 px-3 py-2 bg-[#F8F7F4] border border-[#E2DFD7] rounded-lg text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <BioSocialIcon
                              platform={soc.platform}
                              className="w-4 h-4 text-[#1E40AF] shrink-0"
                            />
                            <span className="font-semibold capitalize shrink-0">{soc.platform}</span>
                            <span className="font-mono text-slate-500 truncate" dir="ltr">
                              {soc.url}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSocialChannel(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap sm:flex-nowrap gap-2">
                    <select
                      value={newSocialPlatform}
                      onChange={(e) => setNewSocialPlatform(e.target.value as BioSocialPlatform)}
                      className="px-2.5 py-2 text-xs bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                    >
                      {SOCIAL_PLATFORM_META.map((m) => (
                        <option key={m.id} value={m.id}>
                          {locale === 'ar' ? m.labelAr : m.labelEn}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      dir="ltr"
                      value={newSocialUrl}
                      onChange={(e) => setNewSocialUrl(e.target.value)}
                      placeholder={
                        SOCIAL_PLATFORM_META.find((m) => m.id === newSocialPlatform)?.placeholder
                      }
                      className="flex-1 min-w-[160px] px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddSocialChannel}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-semibold text-[#0F172A] bg-[#ECEAE3] hover:bg-[#DFDCD2] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t.bioAddSocial}</span>
                    </button>
                  </div>
                </div>

                <div className="pt-2 flex justify-end">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#F5F2EB] bg-[#0B1221] hover:bg-[#16223B] rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap"
                  >
                    <Save className="w-3.5 h-3.5 text-[#D9AE57]" />
                    <span>{savingProfile ? '...' : t.bioSaveProfile}</span>
                  </button>
                </div>
              </form>
            )}

            {/* SUB-TAB 3: APPEARANCE & THEMES */}
            {hubSubTab === 'design' && (() => {
              const activeTheme = resolveEffectiveBioTheme(themePreset, customAccentHex || null);
              const filteredThemes = Object.values(BIO_THEMES).filter((th) => {
                if (themeFilter === 'dark') return th.isDark;
                if (themeFilter === 'light') return !th.isDark;
                return true;
              });
              const isAr = locale === 'ar';

              return (
                <form
                  onSubmit={handleSaveProfile}
                  className="bg-white border border-[#E2DFD7] rounded-xl p-5 sm:p-6 space-y-7"
                >
                  {/* 1. COLOR THEMES (14 CURATED PALETTES) */}
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#ECEAE3]">
                      <div>
                        <h2 className="text-sm font-bold text-[#0F172A]">{t.bioThemesSection}</h2>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          {isAr
                            ? `${Object.keys(BIO_THEMES).length} قالب ألوان جاهز`
                            : `${Object.keys(BIO_THEMES).length} curated color palettes`}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 p-1 rounded-lg bg-[#ECEAE3]">
                        {(
                          [
                            { id: 'all', ar: 'الكل', en: 'All' },
                            { id: 'dark', ar: 'داكن', en: 'Dark' },
                            { id: 'light', ar: 'فاتح', en: 'Light' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setThemeFilter(opt.id)}
                            className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                              themeFilter === opt.id
                                ? 'bg-[#00D25B] text-[#052212]'
                                : 'text-slate-600 hover:text-[#0F172A]'
                            }`}
                          >
                            {isAr ? opt.ar : opt.en}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                      {filteredThemes.map((theme) => {
                        const selected = themePreset === theme.id;
                        const miniShadow = getCardShadowValue(cardShadow, theme.isDark, theme.accentBg);
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => setThemePreset(theme.id)}
                            className={`rounded-xl border p-2.5 text-start transition-all cursor-pointer ${
                              selected
                                ? 'border-[#00D25B] ring-2 ring-[#00D25B]/25'
                                : 'border-[#E2DFD7] hover:border-slate-400'
                            }`}
                          >
                            {/* Miniature Visual Theme Preview */}
                            <div
                              className="rounded-lg p-2.5 mb-2 border space-y-1.5 relative overflow-hidden"
                              style={{
                                backgroundColor: theme.pageBg,
                                backgroundImage: theme.pageGradient,
                                borderColor: theme.cardBorder,
                              }}
                            >
                              <div
                                className="w-6 h-6 rounded-full mx-auto"
                                style={{
                                  backgroundColor: theme.accentBg,
                                  boxShadow: miniShadow,
                                }}
                              />
                              <div
                                className="h-2.5 rounded-sm border"
                                style={{
                                  backgroundColor: theme.surfaceBg,
                                  borderColor: theme.cardBorder,
                                  boxShadow: miniShadow,
                                }}
                              />
                              <div
                                className="h-2.5 rounded-sm"
                                style={{
                                  backgroundColor: theme.accentBg,
                                  boxShadow: miniShadow,
                                }}
                              />
                            </div>

                            <div className="flex items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-[#0F172A] truncate">
                                {isAr ? theme.nameAr : theme.nameEn}
                              </span>
                              {selected && <Check className="w-3.5 h-3.5 text-[#00D25B] shrink-0" />}
                            </div>
                            <div className="mt-1.5 flex items-center gap-1">
                              {theme.swatchColors.map((swatch, idx) => (
                                <span
                                  key={idx}
                                  className="w-3.5 h-3.5 rounded-full border border-white/20"
                                  style={{ backgroundColor: swatch }}
                                />
                              ))}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. CUSTOM ACCENT COLOR */}
                  <div className="space-y-3 pt-3 border-t border-[#ECEAE3]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="block text-xs font-bold text-[#0F172A]">
                          {isAr ? 'لون التمييز والأزرار المخصّص' : 'Custom Accent Color'}
                        </span>
                        <span className="block text-[11px] text-slate-500 mt-0.5">
                          {isAr
                            ? 'يُطبّق على الأزرار الرئيسية، الأيقونات، والخلفيات الحية مع تباين نص تلقائي.'
                            : 'Applied to primary buttons, badges, and live backgrounds with automatic text contrast.'}
                        </span>
                      </div>
                      {customAccentHex ? (
                        <button
                          type="button"
                          onClick={() => setCustomAccentHex('')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-[#E2DFD7] text-slate-600 hover:bg-[#F8F7F4] cursor-pointer whitespace-nowrap"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>{isAr ? 'استعادة لون القالب' : 'Reset to theme'}</span>
                        </button>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {BIO_ACCENT_SWATCHES.map((swatch) => {
                        const isPicked =
                          (customAccentHex || '').toUpperCase() === swatch.toUpperCase();
                        return (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => setCustomAccentHex(swatch)}
                            aria-label={swatch}
                            title={swatch}
                            className={`w-8 h-8 rounded-full border-2 transition-transform hover:scale-110 cursor-pointer flex items-center justify-center ${
                              isPicked ? 'scale-110 border-[#00D25B] ring-2 ring-[#00D25B]/35' : 'border-white/25'
                            }`}
                            style={{ backgroundColor: swatch }}
                          >
                            {isPicked && (
                              <Check
                                className="w-3.5 h-3.5"
                                style={{
                                  color: swatch.toUpperCase() === '#FFFFFF' ? '#0B1221' : '#FFFFFF',
                                }}
                              />
                            )}
                          </button>
                        );
                      })}

                      <label className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[#E2DFD7] cursor-pointer hover:border-slate-400">
                        <input
                          type="color"
                          value={/^#[0-9a-fA-F]{6}$/.test(customAccentHex) ? customAccentHex : activeTheme.accentBg}
                          onChange={(e) => setCustomAccentHex(e.target.value.toUpperCase())}
                          className="w-6 h-6 rounded border-0 cursor-pointer bg-transparent"
                        />
                        <span className="text-[11px] font-mono tabular-nums text-slate-600" dir="ltr">
                          {customAccentHex || activeTheme.accentBg}
                        </span>
                      </label>
                    </div>
                  </div>

                  {/* 3. LIVE ANIMATED BACKGROUNDS */}
                  <div className="space-y-3 pt-3 border-t border-[#ECEAE3]">
                    <div>
                      <span className="block text-xs font-bold text-[#0F172A]">
                        {isAr ? 'الخلفيات الحية المتحركة' : 'Live Animated Backgrounds'}
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        {isAr
                          ? 'تأثيرات حركة ناعمة تتفاعل مع ألوان القالب المختار وتعمل بسلاسة على الجوال.'
                          : 'Smooth motion effects tinted to your active theme palette and optimized for mobile.'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {BIO_BACKGROUND_EFFECT_OPTIONS.map((opt) => {
                        const active = backgroundEffect === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setBackgroundEffect(opt.id)}
                            className={`rounded-xl border p-2 text-start transition-all cursor-pointer ${
                              active
                                ? 'border-[#00D25B] ring-2 ring-[#00D25B]/25'
                                : 'border-[#E2DFD7] hover:border-slate-400'
                            }`}
                          >
                            <div
                              className="relative h-16 rounded-lg overflow-hidden border mb-2"
                              style={{
                                backgroundColor: activeTheme.pageBg,
                                borderColor: activeTheme.cardBorder,
                              }}
                            >
                              <BioLiveBackground effect={opt.id} theme={activeTheme} compact />
                              <div className="relative z-10 h-full flex items-center justify-center px-2">
                                <div
                                  className="w-full h-3.5 rounded-sm border opacity-85"
                                  style={{
                                    backgroundColor: activeTheme.surfaceBg,
                                    borderColor: activeTheme.cardBorder,
                                  }}
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-bold text-[#0F172A] truncate">
                                {isAr ? opt.labelAr : opt.labelEn}
                              </span>
                              {active && <Check className="w-3.5 h-3.5 text-[#00D25B] shrink-0" />}
                            </div>
                            <span className="block text-[10px] text-slate-500 truncate mt-0.5">
                              {isAr ? opt.descAr : opt.descEn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. CARD SHADOWS & DEPTH */}
                  <div className="space-y-3 pt-3 border-t border-[#ECEAE3]">
                    <div>
                      <span className="block text-xs font-bold text-[#0F172A]">
                        {isAr ? 'ظل وعمق البطاقات' : 'Card Shadow & Depth'}
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        {isAr
                          ? 'تحكم في بروز الروابط والصور والأيقونات داخل صفحتك العامة.'
                          : 'Control elevation and shadow styling on links, avatar, and action buttons.'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                      {BIO_CARD_SHADOW_OPTIONS.map((opt) => {
                        const active = cardShadow === opt.id;
                        const shadowPreview = getCardShadowValue(
                          opt.id,
                          activeTheme.isDark,
                          activeTheme.accentBg
                        );
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setCardShadow(opt.id)}
                            className={`rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                              active
                                ? 'border-[#00D25B] ring-2 ring-[#00D25B]/25'
                                : 'border-[#E2DFD7] hover:border-slate-400'
                            }`}
                          >
                            <div
                              className="h-14 rounded-lg mb-2 flex items-center justify-center px-2.5"
                              style={{ backgroundColor: activeTheme.pageBg }}
                            >
                              <div
                                className="w-full h-7 rounded-md border"
                                style={{
                                  backgroundColor: activeTheme.surfaceBg,
                                  borderColor: activeTheme.cardBorder,
                                  boxShadow: shadowPreview,
                                }}
                              />
                            </div>
                            <span className="text-xs font-semibold text-[#0F172A] block truncate">
                              {isAr ? opt.labelAr : opt.labelEn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4.5 BUTTON STYLE (CUSTOMER CHOICE) */}
                  <div className="space-y-3 pt-3 border-t border-[#ECEAE3]">
                    <div>
                      <span className="block text-xs font-bold text-[#0F172A]">
                        {isAr ? 'نمط الأزرار والأيقونات' : 'Button & Icon Style'}
                      </span>
                      <span className="block text-[11px] text-slate-500 mt-0.5">
                        {isAr
                          ? 'اختر الشكل الذي يناسب هويتك في الصفحة العامة.'
                          : 'Choose how link buttons and icons appear on your live page.'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {BIO_BUTTON_DESIGN_OPTIONS.map((opt) => {
                        const active = buttonDesign === opt.id;
                        const isOutline = opt.id === 'outline';
                        const isSolid = opt.id === 'solid';
                        const demoCardStyle: React.CSSProperties = isOutline
                          ? {
                              backgroundColor: 'transparent',
                              borderColor: activeTheme.isDark
                                ? 'rgba(255,255,255,0.28)'
                                : 'rgba(15,23,42,0.25)',
                            }
                          : isSolid
                            ? {
                                backgroundColor: activeTheme.surfaceBg,
                                borderColor: activeTheme.cardBorder,
                              }
                            : {
                                backgroundColor: activeTheme.isDark
                                  ? 'rgba(255,255,255,0.08)'
                                  : 'rgba(255,255,255,0.88)',
                                borderColor: activeTheme.isDark
                                  ? 'rgba(255,255,255,0.16)'
                                  : 'rgba(15,23,42,0.1)',
                              };
                        const demoRadius =
                          buttonStyle === 'sharp'
                            ? 'rounded-none'
                            : buttonStyle === 'pill'
                              ? 'rounded-full'
                              : 'rounded-lg';

                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setButtonDesign(opt.id)}
                            className={`rounded-xl border p-2.5 text-center transition-all cursor-pointer ${
                              active
                                ? 'border-[#00D25B] ring-2 ring-[#00D25B]/25'
                                : 'border-[#E2DFD7] hover:border-slate-400'
                            }`}
                          >
                            <div
                              className="h-14 rounded-lg mb-2 flex items-center justify-center px-2"
                              style={{ backgroundColor: activeTheme.pageBg }}
                            >
                              <div
                                className={`w-full h-8 border px-2 flex items-center gap-2 ${demoRadius}`}
                                style={demoCardStyle}
                              >
                                <span
                                  className="w-5 h-5 rounded-md shrink-0 flex items-center justify-center"
                                  style={
                                    opt.id === 'vibrant'
                                      ? { background: 'linear-gradient(145deg,#2FE070,#128C43)', color: '#fff' }
                                      : isOutline
                                        ? {
                                            border: `1px solid ${
                                              activeTheme.isDark
                                                ? 'rgba(255,255,255,0.3)'
                                                : 'rgba(15,23,42,0.22)'
                                            }`,
                                            color: activeTheme.textPrimary,
                                          }
                                        : {
                                            backgroundColor: activeTheme.isDark
                                              ? 'rgba(255,255,255,0.12)'
                                              : 'rgba(15,23,42,0.08)',
                                            color: activeTheme.accentBg,
                                          }
                                  }
                                />
                                <span
                                  className="h-1.5 flex-1 rounded-full opacity-75"
                                  style={{ backgroundColor: activeTheme.textPrimary }}
                                />
                              </div>
                            </div>
                            <span className="text-xs font-semibold text-[#0F172A] block truncate">
                              {isAr ? opt.labelAr : opt.labelEn}
                            </span>
                            <span className="text-[10px] text-slate-500 block truncate mt-0.5">
                              {isAr ? opt.descAr : opt.descEn}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5. BUTTON CORNERS */}
                  <div className="space-y-3 pt-3 border-t border-[#ECEAE3]">
                    <span className="block text-xs font-bold text-[#0F172A]">{t.bioButtonShape}</span>
                    <div className="grid grid-cols-3 gap-3">
                      {(['sharp', 'soft', 'pill'] as BioButtonStyle[]).map((shape) => {
                        const active = buttonStyle === shape;
                        const radiusDemo =
                          shape === 'sharp'
                            ? 'rounded-none'
                            : shape === 'pill'
                              ? 'rounded-full'
                              : 'rounded-lg';
                        return (
                          <button
                            key={shape}
                            type="button"
                            onClick={() => setButtonStyle(shape)}
                            className={`p-3 border rounded-xl text-center cursor-pointer transition-all ${
                              active
                                ? 'border-[#00D25B] ring-2 ring-[#00D25B]/25'
                                : 'border-[#E2DFD7] hover:border-slate-400'
                            }`}
                          >
                            <div
                              className={`h-7 w-full mb-2 border ${radiusDemo}`}
                              style={{
                                backgroundColor: active ? activeTheme.accentBg : activeTheme.surfaceBg,
                                borderColor: active ? activeTheme.accentBg : activeTheme.cardBorder,
                                boxShadow: getCardShadowValue(
                                  cardShadow,
                                  activeTheme.isDark,
                                  activeTheme.accentBg
                                ),
                              }}
                            />
                            <span className="text-xs font-semibold text-[#0F172A]">
                              {shape === 'sharp'
                                ? t.bioShapeSharp
                                : shape === 'soft'
                                  ? t.bioShapeSoft
                                  : t.bioShapePill}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2 flex justify-end">
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-[#052212] bg-[#00D25B] hover:bg-[#00b84f] rounded-lg cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingProfile ? '...' : t.bioSaveProfile}</span>
                    </button>
                  </div>
                </form>
              );
            })()}
          </div>

          {/* Right Sticky Live Phone Preview */}
          <aside className="xl:sticky xl:top-6 bg-white border border-[#E2DFD7] rounded-xl p-4">
            <div className="flex items-center justify-between gap-2 pb-3 mb-4 border-b border-[#ECEAE3]">
              <span className="text-xs font-bold text-[#0F172A]">{t.bioPreviewTitle}</span>
              <span className="text-[11px] font-mono text-slate-500" dir="ltr">
                /@{previewPayload?.profile.handle}
              </span>
            </div>

            <div className="mx-auto max-w-[340px] border-[7px] border-[#0B1221] rounded-[34px] overflow-hidden shadow-xl bg-[#0B1221]">
              <div className="h-5 bg-[#0B1221] flex items-center justify-center">
                <div className="w-16 h-1.5 rounded-full bg-[#1E2C47]" />
              </div>
              <div className="h-[560px] overflow-y-auto rounded-t-[20px] bg-[#0B1221]">
                {previewPayload && (
                  <PublicBioPage
                    handle={previewPayload.profile.handle}
                    locale={locale}
                    previewData={previewPayload}
                    compactPreview
                  />
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* MODE 2: PRINT QR, VCARD & EMAIL SIGNATURE KIT */}
      {mode === 'bio_share' && profile && (
        <div className="space-y-6">
          <div className="grid lg:grid-cols-2 gap-6 items-start">
            {/* Print-Ready Bio QR Code Card */}
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#ECEAE3]">
                <div>
                  <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                    <QrCode className="w-4 h-4 text-[#1E40AF]" />
                    <span>{t.bioQrPosterTitle}</span>
                  </h2>
                  <p className="mt-1 text-xs text-slate-600">{t.bioQrPosterHint}</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-6 bg-[#F8F7F4] border border-[#E2DFD7] rounded-xl p-5">
                <QrPreviewImage
                  url={qrTargetUrl || publicUrl}
                  foregroundHex={qrFg}
                  backgroundHex={qrBg}
                  errorCorrection={qrEcc}
                  title={`@${profile.handle}`}
                  size={168}
                />

                <div className="flex-1 w-full space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {t.fgColor}
                      </label>
                      <input
                        type="color"
                        value={qrFg}
                        onChange={(e) => setQrFg(e.target.value)}
                        className="w-full h-9 border border-[#D4D0C5] rounded-lg cursor-pointer bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {t.bgColor}
                      </label>
                      <input
                        type="color"
                        value={qrBg}
                        onChange={(e) => setQrBg(e.target.value)}
                        className="w-full h-9 border border-[#D4D0C5] rounded-lg cursor-pointer bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                        {t.eccLevel}
                      </label>
                      <select
                        value={qrEcc}
                        onChange={(e) => setQrEcc(e.target.value as 'L' | 'M' | 'Q' | 'H')}
                        className="w-full h-9 px-2 text-xs border border-[#D4D0C5] rounded-lg bg-white"
                      >
                        <option value="L">L</option>
                        <option value="M">M</option>
                        <option value="Q">Q</option>
                        <option value="H">H</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSaveProfile()}
                      disabled={savingProfile}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5 text-[#D9AE57]" />
                      <span>{savingProfile ? '...' : t.save}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadBioQr('svg')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#D4D0C5] hover:bg-[#ECEAE3] rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.downloadSvg}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadBioQr('png')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-[#D4D0C5] hover:bg-[#ECEAE3] rounded-lg cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{t.downloadPng}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPosterOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#7A5412] bg-[#FBF6EB] border border-[#E7CFA0] hover:bg-[#F5EBD4] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      <span>
                        {locale === 'ar' ? 'تخصيص وطباعة ملصق QR' : 'Customize & Print Poster'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Digital Business Card (vCard .vcf) Form */}
            <form
              onSubmit={handleSaveProfile}
              className="bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEAE3]">
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <UserSquare2 className="w-4 h-4 text-[#966B1D]" />
                  <span>{t.bioVcardSection}</span>
                </h2>
                <a
                  href={`/api/public/bio/${encodeURIComponent(profile.handle)}/vcard?preview=1`}
                  download={`${profile.handle}.vcf`}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E40AF] hover:underline"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{t.bioDownloadVcardTest}</span>
                </a>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'المسمى الوظيفي' : 'Job Title'}
                  </label>
                  <input
                    type="text"
                    value={vcardFields.jobTitle}
                    onChange={(e) => setVcardFields((v) => ({ ...v, jobTitle: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'الشركة / المؤسسة' : 'Company'}
                  </label>
                  <input
                    type="text"
                    value={vcardFields.company}
                    onChange={(e) => setVcardFields((v) => ({ ...v, company: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'رقم الهاتف' : 'Phone Number'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={vcardFields.phone}
                    onChange={(e) => setVcardFields((v) => ({ ...v, phone: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.emailLabel}
                  </label>
                  <input
                    type="email"
                    dir="ltr"
                    value={vcardFields.email}
                    onChange={(e) => setVcardFields((v) => ({ ...v, email: e.target.value }))}
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'الموقع / المدينة' : 'Location'}
                  </label>
                  <input
                    type="text"
                    value={vcardFields.location}
                    onChange={(e) => setVcardFields((v) => ({ ...v, location: e.target.value }))}
                    className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'الموقع الإلكتروني' : 'Website'}
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={vcardFields.website}
                    onChange={(e) => setVcardFields((v) => ({ ...v, website: e.target.value }))}
                    placeholder="https://..."
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
              </div>

              <div className="pt-1 flex justify-end">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#D9AE57]" />
                  <span>{savingProfile ? '...' : t.save}</span>
                </button>
              </div>
            </form>
          </div>

          {/* Email Signature Generator Card */}
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECEAE3]">
              <div>
                <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#1E40AF]" />
                  <span>{t.bioSignatureSection}</span>
                </h2>
                <p className="mt-1 text-xs text-slate-600">{t.bioSignatureHint}</p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeQrInSig}
                  onChange={(e) => setIncludeQrInSig(e.target.checked)}
                />
                <span>{t.bioIncludeQrInSig}</span>
              </label>
            </div>

            <div className="grid lg:grid-cols-2 gap-6 items-start">
              {/* Live Safe JSX Preview of Signature */}
              <div className="bg-[#F8F7F4] border border-[#E2DFD7] rounded-xl p-5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  {locale === 'ar' ? 'معاينة التوقيع' : 'Rendered Signature Preview'}
                </div>
                <div className="bg-white border border-[#E2DFD7] rounded-lg p-4 overflow-x-auto">
                  <div className="flex items-start gap-3.5">
                    {includeQrInSig && (
                      <div className="shrink-0">
                        <QrPreviewImage
                          url={qrTargetUrl || publicUrl}
                          foregroundHex={qrFg}
                          backgroundHex={qrBg}
                          errorCorrection={qrEcc}
                          title={`Signature QR @${profile.handle}`}
                          size={76}
                        />
                      </div>
                    )}
                    <div
                      className={`min-w-0 ${
                        locale === 'ar' ? 'border-r-2 pr-3.5' : 'border-l-2 pl-3.5'
                      } border-[#C69749]`}
                    >
                      <div className="text-base font-bold text-[#0F172A] leading-snug">
                        {displayName || profile.displayName}
                      </div>
                      {(vcardFields.jobTitle || vcardFields.company || headline) && (
                        <div className="text-xs text-slate-600 mt-0.5">
                          {[vcardFields.jobTitle, vcardFields.company].filter(Boolean).join(' · ') ||
                            headline}
                        </div>
                      )}
                      {(vcardFields.phone || vcardFields.email) && (
                        <div className="text-xs text-slate-700 mt-1.5 flex flex-wrap gap-x-2" dir="ltr">
                          {vcardFields.phone && <span>{vcardFields.phone}</span>}
                          {vcardFields.email && (
                            <span className="text-[#1E40AF]">{vcardFields.email}</span>
                          )}
                        </div>
                      )}
                      <div className="mt-2 text-xs font-semibold flex flex-wrap gap-2">
                        <span className="text-[#1E40AF]">
                          {locale === 'ar' ? 'صفحة الروابط والملفات' : 'Link Hub & Digital Card'}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-[#966B1D]">
                          {locale === 'ar' ? 'حفظ جهة الاتصال (vCard)' : 'Save Contact (.vcf)'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Copy Actions & HTML Code */}
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={copyRichEmailSignature}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-lg cursor-pointer"
                  >
                    {copiedKey === 'rich_sig' ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>{t.copied}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>{t.bioCopyRichSig}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => copyText('html_sig', signatureHtml)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0F172A] bg-[#F8F7F4] border border-[#D4D0C5] hover:bg-[#ECEAE3] rounded-lg cursor-pointer"
                  >
                    {copiedKey === 'html_sig' ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>{t.copied}</span>
                      </>
                    ) : (
                      <>
                        <Code2 className="w-3.5 h-3.5" />
                        <span>{t.bioCopyHtmlSig}</span>
                      </>
                    )}
                  </button>
                </div>

                <textarea
                  readOnly
                  dir="ltr"
                  rows={5}
                  value={signatureHtml}
                  className="w-full p-3 text-[11px] font-mono bg-[#0F172A] text-slate-200 rounded-lg border border-[#1E293B]"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODE 2B: DEDICATED QR & BARCODE GENERATOR / SCANNER STUDIO */}
      {mode === 'qr_studio' && (
        <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#ECEAE3]">
            <div>
              <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#966B1D]" />
                <span>
                  {locale === 'ar'
                    ? 'إنشاء ومسح رموز QR والباركود'
                    : 'Create & Scan QR Codes and Barcodes'}
                </span>
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                {locale === 'ar'
                  ? 'أنشئ رمز QR مخصصاً للروابط، شبكات WiFi، جهات الاتصال، المواقع، أو الفواتير الإلكترونية، وقم بتنزيله بصيغة PNG أو SVG.'
                  : 'Create custom QR codes for URLs, Wi-Fi, Contacts, Locations, Barcodes, or E-Invoices and download as PNG/SVG.'}
              </p>
            </div>
          </div>

          <QrCodeBlockCreator
            locale={locale}
            saving={addingBlock}
            standalone
            onAddToBio={handleAddQrBlock}
          />
        </div>
      )}

      {/* MODE 3: BIO ANALYTICS */}
      {mode === 'bio_analytics' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#1E40AF]" />
              <span>{t.tabBioAnalytics}</span>
            </h2>
            <button
              type="button"
              onClick={() => void loadAnalytics()}
              disabled={loadingAnalytics}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-[#F8F7F4] border border-[#E2DFD7] hover:bg-[#ECEAE3] rounded-lg cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingAnalytics ? 'animate-spin' : ''}`} />
              <span>{locale === 'ar' ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>

          {loadingAnalytics && !analytics ? (
            <div className="bg-white border border-[#E2DFD7] rounded-xl p-10 text-center text-sm text-slate-500">
              {locale === 'ar' ? 'جارٍ تحميل التحليلات...' : 'Loading analytics...'}
            </div>
          ) : analytics ? (
            <>
              {/* Metric Grid */}
              <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-3">
                {[
                  { label: t.bioTotalViews, value: analytics.totalViews },
                  { label: t.bioQrScans, value: analytics.qrScans },
                  { label: t.bioLinkClicks, value: analytics.linkClicks },
                  { label: t.bioCtr, value: `${analytics.ctrPercent}%` },
                  { label: t.uniqueVisitors, value: analytics.uniqueVisitors },
                  { label: t.bioVcardDownloads, value: analytics.vcardDownloads },
                  {
                    label: locale === 'ar' ? 'الاستفسارات' : 'Inquiries',
                    value: analytics.totalInquiries ?? 0,
                  },
                ].map((stat, i) => (
                  <div
                    key={i}
                    className="bg-white border border-[#E2DFD7] rounded-xl p-4"
                  >
                    <div className="text-[11px] text-slate-500 truncate">{stat.label}</div>
                    <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              <AnalyticsTrendChart
                locale={locale}
                range={analyticsRange}
                onRangeChange={(next) => {
                  setAnalyticsRange(next);
                  void loadAnalytics(next);
                }}
                title={
                  locale === 'ar'
                    ? 'الأداء اليومي للزيارات والنقرات والاستفسارات'
                    : 'Daily Views, Scans, Clicks & Inquiries'
                }
                subtitle={
                  locale === 'ar'
                    ? 'تتبع الأداء الزمني بتوقيت UTC مع تصدير CSV متوافق مع Excel'
                    : 'UTC daily breakdown with Excel-ready UTF-8 CSV export'
                }
                points={(analytics.timeSeries || []).map((pt) => ({
                  date: pt.date,
                  views: pt.views,
                  qrScans: pt.qrScans,
                  clicks: pt.clicks,
                  inquiries: pt.inquiries,
                }))}
                series={[
                  { key: 'views', label: locale === 'ar' ? 'زيارات' : 'Views', color: '#38A8FF' },
                  { key: 'qrScans', label: locale === 'ar' ? 'مسحات QR' : 'QR Scans', color: '#00D25B' },
                  { key: 'clicks', label: locale === 'ar' ? 'نقرات' : 'Clicks', color: '#D9AE57' },
                  { key: 'inquiries', label: locale === 'ar' ? 'رسائل' : 'Inquiries', color: '#8F5FE8' },
                ]}
                peakHours={analytics.peakHours || []}
                onExportCsv={handleExportBioCsv}
                loading={loadingAnalytics}
              />

              {/* Per-link ranking + Device/OS breakdown */}
              <div className="grid lg:grid-cols-2 gap-5">
                <div className="bg-white border border-[#E2DFD7] rounded-xl p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#0F172A]">{t.bioTopLinks}</h3>
                  {analytics.linkBreakdown.length === 0 ? (
                    <p className="text-xs text-slate-400">—</p>
                  ) : (
                    <div className="space-y-2.5">
                      {analytics.linkBreakdown.map((item) => {
                        const maxClicks = Math.max(
                          1,
                          ...analytics.linkBreakdown.map((b) => b.clicks)
                        );
                        const pct = Math.round((item.clicks / maxClicks) * 100);
                        return (
                          <div key={item.id} className="space-y-1">
                            <div className="flex items-center justify-between text-xs gap-2">
                              <span className="font-medium text-[#0F172A] truncate">
                                {item.title}
                              </span>
                              <span className="font-mono tabular-nums font-bold text-[#1E40AF] shrink-0">
                                {item.clicks}
                              </span>
                            </div>
                            <div className="h-1.5 bg-[#ECEAE3] rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#1E40AF] rounded-full"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                    <h3 className="text-sm font-bold text-[#0F172A] mb-3">
                      {t.devicesBreakdown}
                    </h3>
                    {Object.keys(analytics.devices).length === 0 ? (
                      <p className="text-xs text-slate-400">—</p>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {Object.entries(analytics.devices).map(([k, v]) => (
                          <div key={k} className="flex justify-between py-0.5">
                            <span className="text-slate-600 capitalize">{k}</span>
                            <span className="font-mono tabular-nums font-semibold">{v}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                    <h3 className="text-sm font-bold text-[#0F172A] mb-3">{t.osBreakdown}</h3>
                    {Object.keys(analytics.osCounts).length === 0 ? (
                      <p className="text-xs text-slate-400">—</p>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {Object.entries(analytics.osCounts).map(([k, v]) => (
                          <div key={k} className="flex justify-between py-0.5">
                            <span className="text-slate-600">{k}</span>
                            <span className="font-mono tabular-nums font-semibold">{v}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                    <h3 className="text-sm font-bold text-[#0F172A] mb-3">{t.bioBrowsers}</h3>
                    {Object.keys(analytics.browserCounts).length === 0 ? (
                      <p className="text-xs text-slate-400">—</p>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {Object.entries(analytics.browserCounts).map(([k, v]) => (
                          <div key={k} className="flex justify-between py-0.5">
                            <span className="text-slate-600">{k}</span>
                            <span className="font-mono tabular-nums font-semibold">{v}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                    <h3 className="text-sm font-bold text-[#0F172A] mb-3">{t.bioReferrers}</h3>
                    {Object.keys(analytics.refererCounts).length === 0 ? (
                      <p className="text-xs text-slate-400">—</p>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {Object.entries(analytics.refererCounts).map(([k, v]) => (
                          <div key={k} className="flex justify-between py-0.5 gap-2">
                            <span className="text-slate-600 truncate" dir="ltr">
                              {k}
                            </span>
                            <span className="font-mono tabular-nums font-semibold shrink-0">{v}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="bg-white border border-[#E2DFD7] rounded-xl p-5">
                <h3 className="text-sm font-bold text-[#0F172A] mb-3">{t.bioRecentActivity}</h3>
                {analytics.recentEvents.length === 0 ? (
                  <p className="text-xs text-slate-400">—</p>
                ) : (
                  <div className="border border-[#ECEAE3] rounded-lg divide-y divide-[#ECEAE3] text-xs">
                    {analytics.recentEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="font-mono font-semibold text-[#1E40AF]">
                            {ev.eventType}
                          </span>
                          {ev.linkTitle && (
                            <span className="text-[#0F172A] font-medium truncate">
                              · {ev.linkTitle}
                            </span>
                          )}
                          <span className="text-slate-500">
                            · {ev.deviceType} · {ev.osFamily}
                          </span>
                        </div>
                        <span className="font-mono tabular-nums text-slate-500">
                          {new Date(ev.createdAt).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      )}

      {/* MODAL: Edit Bio Block */}
      {editingLink && (
        <div className="fixed inset-0 z-50 bg-[#0B1221]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-[#DFDCD2] rounded-xl max-w-md w-full p-6 shadow-xl">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base font-bold text-[#0F172A]">
                {locale === 'ar' ? 'تعديل العنصر' : 'Edit Bio Block'}
              </h3>
              <button
                type="button"
                onClick={() => setEditingLink(null)}
                className="p-1 text-slate-500 hover:text-[#0F172A] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditBlock} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.bioBlockTitleLabel}
                </label>
                <input
                  type="text"
                  required={editingLink.blockType !== 'pdf_document'}
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {t.bioBlockSubtitleLabel}
                </label>
                <input
                  type="text"
                  value={editSubtitle}
                  onChange={(e) => setEditSubtitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                />
              </div>

              {editingLink.blockType !== 'header' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'نوع البطاقة / المنصة' : 'Platform / Card Icon'}
                  </label>
                  <div className="flex items-center gap-2.5">
                    <BioLinkBadge
                      url={editUrl}
                      blockType={editingLink.blockType}
                      iconKey={editIconKey}
                      sizeClass="w-10 h-10"
                    />
                    <select
                      value={editIconKey}
                      onChange={(e) => setEditIconKey(e.target.value as BioLinkIconKey)}
                      className="w-full px-3 py-2 text-xs font-semibold bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                    >
                      {BIO_ICON_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {locale === 'ar' ? opt.labelAr : opt.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {editingLink.blockType === 'pdf_document' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.bioBlockSelectPdf}
                  </label>
                  <select
                    value={editPdfId}
                    onChange={(e) => setEditPdfId(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  >
                    {activePdfs.map((pdf) => (
                      <option key={pdf.id} value={pdf.id}>
                        {pdf.title} (/d/{pdf.documentToken})
                      </option>
                    ))}
                  </select>
                </div>
              ) : editingLink.blockType === 'video_embed' ? (
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-700">
                    {locale === 'ar' ? 'رابط أو ملف الفيديو' : 'Video URL or File'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      ref={editVideoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      onChange={(e) => handleUploadVideoFile(e, 'edit')}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingVideo}
                      onClick={() => editVideoInputRef.current?.click()}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-bold text-white bg-[#1E40AF] hover:bg-[#1D3A9A] rounded-lg cursor-pointer shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingVideo ? '...' : locale === 'ar' ? 'رفع' : 'Upload'}</span>
                    </button>
                    <input
                      type="text"
                      dir="ltr"
                      required
                      value={editUrl}
                      onChange={(e) => setEditUrl(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                    />
                  </div>
                </div>
              ) : editingLink.blockType === 'inquiry_form' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar'
                      ? 'رابط/رقم واتساب اختياري للمحادثة المباشرة'
                      : 'Optional WhatsApp / Direct Chat URL'}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    placeholder="0770... or https://wa.me/..."
                    className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
              ) : editingLink.blockType === 'qr_code' ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {locale === 'ar' ? 'محتوى رمز QR / الباركود' : 'QR Code / Barcode Payload'}
                  </label>
                  <textarea
                    rows={3}
                    dir="ltr"
                    required
                    value={editUrl}
                    onChange={(e) => setEditUrl(e.target.value)}
                    className="w-full px-3 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
              ) : editingLink.blockType !== 'header' ? (
                (() => {
                  const editHint = getLinkInputHint(editIconKey);
                  const editHelper = locale === 'ar' ? editHint.helperAr : editHint.helperEn;
                  return (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {editingLink.blockType === 'audio_embed'
                          ? t.bioBlockUrlLabel
                          : locale === 'ar'
                            ? editHint.labelAr
                            : editHint.labelEn}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        required
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder={
                          editingLink.blockType === 'audio_embed'
                            ? 'https://open.spotify.com/track/...'
                            : editHint.placeholder
                        }
                        className="w-full px-3 py-2 text-sm font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                      />
                      {editingLink.blockType === 'link' && editHelper && (
                        <p className="text-[11px] text-slate-500 mt-1 leading-snug">
                          {editHelper}
                        </p>
                      )}
                    </div>
                  );
                })()
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.bioBlockScheduleStart}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.bioBlockScheduleEnd}
                  </label>
                  <input
                    type="datetime-local"
                    dir="ltr"
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    className="w-full px-2.5 py-2 text-xs font-mono bg-[#F8F7F4] border border-[#D4D0C5] rounded-lg"
                  />
                </div>
              </div>

              {editingLink.blockType !== 'header' && (
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editHighlight}
                    onChange={(e) => setEditHighlight(e.target.checked)}
                  />
                  <span>{t.bioBlockHighlight}</span>
                </label>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingLink(null)}
                  className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-[#DFDCD2] rounded-lg cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingBlock}
                  className="px-4 py-2 text-xs font-bold text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg cursor-pointer"
                >
                  {savingBlock ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {profile && (
        <QrPosterStudioModal
          isOpen={posterOpen}
          onClose={() => setPosterOpen(false)}
          locale={locale}
          targetUrl={qrTargetUrl || publicUrl}
          defaultTitle={displayName || profile.displayName}
          defaultSubtitle={headline || profile.headline || `@${profile.handle}`}
          defaultLogoUrl={avatarUrl || profile.avatarUrl}
          defaultFgHex={qrFg}
          defaultBgHex={qrBg}
          fileSlug={`bio-${profile.handle}`}
        />
      )}
    </div>
  );
}
