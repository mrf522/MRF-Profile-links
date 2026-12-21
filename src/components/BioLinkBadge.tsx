import { FileText, Globe, Headphones, Mail, Phone, Play } from 'lucide-react';
import type { BioBlockType, BioLinkIconKey } from '../types';
import { detectLinkIconKey } from '../lib/bioThemes';

interface BioLinkBadgeProps {
  url: string;
  blockType: BioBlockType;
  iconKey?: string | null;
  sizeClass?: string;
  className?: string;
  /** 'live' renders refined matte glass medallions harmonized with the page theme; 'vibrant' keeps full-color tiles for quick builder scanning. */
  variant?: 'vibrant' | 'live';
  isDark?: boolean;
  isHighlighted?: boolean;
  accentText?: string;
  radiusClass?: string;
}

interface BadgeStyleSpec {
  background: string;
  color: string;
  liveDarkTint: string;
  liveDarkColor: string;
  liveDarkBorder: string;
  liveLightTint: string;
  liveLightColor: string;
  liveLightBorder: string;
  ring: string;
  shadow: string;
  icon: React.ReactNode;
}

export function BioLinkBadge({
  url,
  blockType,
  iconKey,
  sizeClass = 'w-11 h-11',
  className = '',
  variant = 'vibrant',
  isDark = true,
  isHighlighted = false,
  accentText = '#FFFFFF',
  radiusClass,
}: BioLinkBadgeProps) {
  const resolved: Exclude<BioLinkIconKey, 'auto'> = detectLinkIconKey(url, blockType, iconKey);

  const spec: BadgeStyleSpec = (() => {
    switch (resolved) {
      case 'whatsapp':
        return {
          background: 'linear-gradient(145deg, #2FE070 0%, #1DB954 55%, #128C43 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(37, 211, 102, 0.16) 0%, rgba(16, 185, 129, 0.06) 100%)',
          liveDarkColor: '#4ADE80',
          liveDarkBorder: 'rgba(74, 222, 128, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(22, 163, 74, 0.12) 0%, rgba(22, 163, 74, 0.05) 100%)',
          liveLightColor: '#15803D',
          liveLightBorder: 'rgba(21, 128, 61, 0.18)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(29, 185, 84, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[52%] h-[52%]"
              aria-hidden="true"
            >
              <path d="M12.04 2a9.9 9.9 0 0 0-8.46 15.05L2.25 22l5.1-1.34A9.9 9.9 0 1 0 12.04 2Zm0 18.12a8.18 8.18 0 0 1-4.17-1.14l-.3-.18-3.03.8.81-2.95-.2-.31a8.17 8.17 0 1 1 6.89 3.78Zm4.49-6.12c-.25-.12-1.46-.72-1.69-.8-.22-.08-.39-.12-.55.12-.17.25-.64.8-.78.97-.14.16-.29.18-.53.06a6.7 6.7 0 0 1-1.97-1.22 7.4 7.4 0 0 1-1.36-1.7c-.14-.24-.01-.37.11-.5.11-.11.25-.29.37-.43.12-.14.16-.25.25-.41.08-.17.04-.31-.02-.43-.06-.13-.55-1.33-.76-1.82-.2-.48-.4-.41-.55-.42h-.47c-.17 0-.43.06-.66.31-.22.25-.86.84-.86 2.05s.88 2.38 1 2.55c.13.16 1.74 2.66 4.21 3.73.59.25 1.05.4 1.4.52.59.18 1.13.16 1.55.1.48-.07 1.46-.6 1.67-1.17.2-.58.2-1.07.14-1.17-.06-.11-.22-.17-.47-.29Z" />
            </svg>
          ),
        };

      case 'instagram':
        return {
          background:
            'radial-gradient(circle at 28% 106%, #FEDA75 0%, #FA7E1E 28%, #D62976 58%, #962FBF 82%, #4F5BD5 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(244, 114, 182, 0.16) 0%, rgba(168, 85, 247, 0.08) 100%)',
          liveDarkColor: '#F472B6',
          liveDarkBorder: 'rgba(244, 114, 182, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(219, 39, 119, 0.11) 0%, rgba(147, 51, 234, 0.05) 100%)',
          liveLightColor: '#BE185D',
          liveLightBorder: 'rgba(190, 24, 93, 0.18)',
          ring: 'rgba(255, 255, 255, 0.3)',
          shadow: '0 8px 18px -6px rgba(214, 41, 118, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              shapeRendering="geometricPrecision"
              className="w-[52%] h-[52%]"
              aria-hidden="true"
            >
              <rect x="2.75" y="2.75" width="18.5" height="18.5" rx="5.25" />
              <circle cx="12" cy="12" r="4.1" />
              <circle cx="17.35" cy="6.65" r="1.15" fill="currentColor" stroke="none" />
            </svg>
          ),
        };

      case 'facebook':
        return {
          background: 'linear-gradient(145deg, #2D8CFF 0%, #1877F2 60%, #0D5BD9 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(59, 130, 246, 0.18) 0%, rgba(37, 99, 235, 0.06) 100%)',
          liveDarkColor: '#60A5FA',
          liveDarkBorder: 'rgba(96, 165, 250, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(24, 119, 242, 0.11) 0%, rgba(24, 119, 242, 0.05) 100%)',
          liveLightColor: '#1D4ED8',
          liveLightBorder: 'rgba(29, 78, 216, 0.18)',
          ring: 'rgba(255, 255, 255, 0.26)',
          shadow: '0 8px 18px -6px rgba(24, 119, 242, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[52%] h-[52%]"
              aria-hidden="true"
            >
              <path d="M13.55 21.5v-8.4h2.83l.43-3.28h-3.26V7.73c0-.95.27-1.6 1.63-1.6h1.74V3.2a23.3 23.3 0 0 0-2.54-.13c-2.51 0-4.23 1.53-4.23 4.35v2.4H7.3v3.28h2.85v8.4h3.4Z" />
            </svg>
          ),
        };

      case 'telegram':
        return {
          background: 'linear-gradient(145deg, #38BDF8 0%, #229ED9 55%, #0284C7 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(56, 189, 248, 0.16) 0%, rgba(14, 165, 233, 0.06) 100%)',
          liveDarkColor: '#38BDF8',
          liveDarkBorder: 'rgba(56, 189, 248, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(2, 132, 199, 0.11) 0%, rgba(2, 132, 199, 0.04) 100%)',
          liveLightColor: '#0369A1',
          liveLightBorder: 'rgba(3, 105, 161, 0.18)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(34, 158, 217, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[52%] h-[52%] -translate-x-[0.5px]"
              aria-hidden="true"
            >
              <path d="M20.66 4.42c.77-.32 1.57.33 1.38 1.15l-2.66 12.6c-.18.88-.72 1.09-1.45.68l-4-2.95-1.93 1.86c-.21.21-.39.39-.8.39l.29-4.08 7.42-6.7c.32-.29-.07-.45-.5-.16l-9.17 5.77-3.95-1.23c-.86-.27-.88-.86.18-1.27l15.19-5.86Z" />
            </svg>
          ),
        };

      case 'phone':
        return {
          background: 'linear-gradient(145deg, #8B5CF6 0%, #6D28D9 60%, #4C1D95 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(167, 139, 250, 0.16) 0%, rgba(124, 58, 237, 0.06) 100%)',
          liveDarkColor: '#C4B5FD',
          liveDarkBorder: 'rgba(196, 181, 253, 0.22)',
          liveLightTint: 'linear-gradient(145deg, rgba(109, 40, 217, 0.11) 0%, rgba(109, 40, 217, 0.04) 100%)',
          liveLightColor: '#6D28D9',
          liveLightBorder: 'rgba(109, 40, 217, 0.18)',
          ring: 'rgba(255, 255, 255, 0.26)',
          shadow: '0 8px 18px -6px rgba(109, 40, 217, 0.45)',
          icon: <Phone className="w-[46%] h-[46%]" strokeWidth={2.1} />,
        };

      case 'map':
        return {
          background: 'linear-gradient(145deg, #34D399 0%, #059669 60%, #047857 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(52, 211, 153, 0.16) 0%, rgba(5, 150, 105, 0.06) 100%)',
          liveDarkColor: '#6EE7B7',
          liveDarkBorder: 'rgba(110, 231, 183, 0.22)',
          liveLightTint: 'linear-gradient(145deg, rgba(5, 150, 105, 0.11) 0%, rgba(5, 150, 105, 0.04) 100%)',
          liveLightColor: '#047857',
          liveLightBorder: 'rgba(4, 120, 87, 0.18)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(5, 150, 105, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[50%] h-[50%]"
              aria-hidden="true"
            >
              <path d="M12 2.25C7.92 2.25 4.6 5.57 4.6 9.65c0 5.13 6.23 11.17 6.5 11.43a1.3 1.3 0 0 0 1.8 0c.27-.26 6.5-6.3 6.5-11.43 0-4.08-3.32-7.4-7.4-7.4Zm0 10.2a2.8 2.8 0 1 1 0-5.6 2.8 2.8 0 0 1 0 5.6Z" />
            </svg>
          ),
        };

      case 'youtube':
        return {
          background: 'linear-gradient(145deg, #FF3333 0%, #E60023 58%, #B91C1C 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(248, 113, 113, 0.17) 0%, rgba(220, 38, 38, 0.06) 100%)',
          liveDarkColor: '#F87171',
          liveDarkBorder: 'rgba(248, 113, 113, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(220, 38, 38, 0.11) 0%, rgba(220, 38, 38, 0.04) 100%)',
          liveLightColor: '#DC2626',
          liveLightBorder: 'rgba(220, 38, 38, 0.18)',
          ring: 'rgba(255, 255, 255, 0.26)',
          shadow: '0 8px 18px -6px rgba(230, 0, 35, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[56%] h-[56%]"
              aria-hidden="true"
            >
              <path d="M21.58 7.19a2.75 2.75 0 0 0-1.94-1.95C17.93 4.78 12 4.78 12 4.78s-5.93 0-7.64.46A2.75 2.75 0 0 0 2.42 7.2 28.9 28.9 0 0 0 2 12a28.9 28.9 0 0 0 .42 4.81 2.75 2.75 0 0 0 1.94 1.95c1.71.46 7.64.46 7.64.46s5.93 0 7.64-.46a2.75 2.75 0 0 0 1.94-1.95A28.9 28.9 0 0 0 22 12a28.9 28.9 0 0 0-.42-4.81ZM10.05 15.02V8.98L15.27 12l-5.22 3.02Z" />
            </svg>
          ),
        };

      case 'tiktok':
        return {
          background: 'linear-gradient(145deg, #27272A 0%, #111114 60%, #050507 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.03) 100%)',
          liveDarkColor: '#F8FAFC',
          liveDarkBorder: 'rgba(255, 255, 255, 0.18)',
          liveLightTint: 'linear-gradient(145deg, rgba(15, 23, 42, 0.09) 0%, rgba(15, 23, 42, 0.03) 100%)',
          liveLightColor: '#0F172A',
          liveLightBorder: 'rgba(15, 23, 42, 0.14)',
          ring: 'rgba(255, 255, 255, 0.2)',
          shadow: '0 8px 18px -6px rgba(0, 0, 0, 0.55)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[48%] h-[48%]"
              aria-hidden="true"
            >
              <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 1 1-1.82-2.47V9.77a5.72 5.72 0 1 0 4.91 5.66V9.04a7.35 7.35 0 0 0 4.27 1.37V7.31a4.28 4.28 0 0 1-3.21-1.49Z" />
            </svg>
          ),
        };

      case 'x':
        return {
          background: 'linear-gradient(145deg, #262626 0%, #0A0A0A 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(255, 255, 255, 0.1) 0%, rgba(255, 255, 255, 0.03) 100%)',
          liveDarkColor: '#F8FAFC',
          liveDarkBorder: 'rgba(255, 255, 255, 0.18)',
          liveLightTint: 'linear-gradient(145deg, rgba(15, 23, 42, 0.09) 0%, rgba(15, 23, 42, 0.03) 100%)',
          liveLightColor: '#0F172A',
          liveLightBorder: 'rgba(15, 23, 42, 0.14)',
          ring: 'rgba(255, 255, 255, 0.2)',
          shadow: '0 8px 18px -6px rgba(0, 0, 0, 0.55)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[44%] h-[44%]"
              aria-hidden="true"
            >
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
            </svg>
          ),
        };

      case 'linkedin':
        return {
          background: 'linear-gradient(145deg, #2589F5 0%, #0A66C2 60%, #004182 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(56, 189, 248, 0.15) 0%, rgba(10, 102, 194, 0.07) 100%)',
          liveDarkColor: '#60A5FA',
          liveDarkBorder: 'rgba(96, 165, 250, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(10, 102, 194, 0.11) 0%, rgba(10, 102, 194, 0.04) 100%)',
          liveLightColor: '#0A66C2',
          liveLightBorder: 'rgba(10, 102, 194, 0.18)',
          ring: 'rgba(255, 255, 255, 0.26)',
          shadow: '0 8px 18px -6px rgba(10, 102, 194, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[48%] h-[48%]"
              aria-hidden="true"
            >
              <path d="M6.94 8.5a1.94 1.94 0 1 1 0-3.88 1.94 1.94 0 0 1 0 3.88ZM5.25 19.5V9.97h3.38V19.5H5.25Zm5.35 0V9.97h3.24v1.3h.05c.45-.85 1.56-1.75 3.21-1.75 3.43 0 4.06 2.26 4.06 5.2v4.78h-3.38v-4.24c0-1.01-.02-2.31-1.41-2.31-1.41 0-1.63 1.1-1.63 2.24v4.31H10.6Z" />
            </svg>
          ),
        };

      case 'snapchat':
        return {
          background: 'linear-gradient(145deg, #FFF44F 0%, #FFFC00 60%, #F2DC00 100%)',
          color: '#111111',
          liveDarkTint: 'linear-gradient(145deg, rgba(250, 204, 21, 0.16) 0%, rgba(234, 179, 8, 0.06) 100%)',
          liveDarkColor: '#FDE047',
          liveDarkBorder: 'rgba(253, 224, 71, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(234, 179, 8, 0.14) 0%, rgba(202, 138, 4, 0.06) 100%)',
          liveLightColor: '#A16207',
          liveLightBorder: 'rgba(161, 98, 7, 0.2)',
          ring: 'rgba(0, 0, 0, 0.14)',
          shadow: '0 8px 18px -6px rgba(234, 179, 8, 0.45)',
          icon: (
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              shapeRendering="geometricPrecision"
              className="w-[52%] h-[52%]"
              aria-hidden="true"
            >
              <path d="M12.02 2.4c-2.66 0-4.96 1.86-5.22 4.86-.05.61.01 1.66.08 2.4-.39.18-.97.31-1.42.16-.36-.12-.77-.06-.99.26-.25.37-.15.86.24 1.11.4.25.92.42 1.37.55-.11.88-.61 1.84-1.58 2.66-.7.59-1.56.92-2.25 1.07-.32.07-.54.37-.5.7.04.35.33.61.7.68.58.12 1.16.22 1.72.4.12.26.22.58.36.86.11.22.35.35.6.31.34-.05.84-.1 1.41.05.68.18 1.25.63 2.04 1.05.82.43 1.82.71 3.21.71s2.39-.28 3.21-.71c.79-.42 1.36-.87 2.04-1.05.57-.15 1.07-.1 1.41-.05.25.04.49-.09.6-.31.14-.28.24-.6.36-.86.56-.18 1.14-.28 1.72-.4.37-.07.66-.33.7-.68.04-.33-.18-.63-.5-.7-.69-.15-1.55-.48-2.25-1.07-.97-.82-1.47-1.78-1.58-2.66.45-.13.97-.3 1.37-.55.39-.25.49-.74.24-1.11-.22-.32-.63-.38-.99-.26-.45.15-1.03.02-1.42-.16.07-.74.13-1.79.08-2.4-.26-3-2.56-4.86-5.22-4.86Z" />
            </svg>
          ),
        };

      case 'pdf':
        return {
          background: 'linear-gradient(145deg, #EF4444 0%, #DC2626 58%, #991B1B 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(248, 113, 113, 0.16) 0%, rgba(220, 38, 38, 0.06) 100%)',
          liveDarkColor: '#FCA5A5',
          liveDarkBorder: 'rgba(252, 165, 165, 0.22)',
          liveLightTint: 'linear-gradient(145deg, rgba(220, 38, 38, 0.11) 0%, rgba(220, 38, 38, 0.04) 100%)',
          liveLightColor: '#B91C1C',
          liveLightBorder: 'rgba(185, 28, 28, 0.18)',
          ring: 'rgba(255, 255, 255, 0.26)',
          shadow: '0 8px 18px -6px rgba(220, 38, 38, 0.45)',
          icon: <FileText className="w-[46%] h-[46%]" strokeWidth={2} />,
        };

      case 'video':
        return {
          background: 'linear-gradient(145deg, #6366F1 0%, #4F46E5 55%, #7C3AED 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(129, 140, 248, 0.18) 0%, rgba(99, 102, 241, 0.06) 100%)',
          liveDarkColor: '#A5B4FC',
          liveDarkBorder: 'rgba(165, 180, 252, 0.24)',
          liveLightTint: 'linear-gradient(145deg, rgba(79, 70, 229, 0.11) 0%, rgba(79, 70, 229, 0.04) 100%)',
          liveLightColor: '#4338CA',
          liveLightBorder: 'rgba(67, 56, 202, 0.18)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(79, 70, 229, 0.48)',
          icon: <Play className="w-[45%] h-[45%] translate-x-[0.5px]" strokeWidth={2} fill="currentColor" />,
        };

      case 'audio':
        return {
          background: 'linear-gradient(145deg, #34D399 0%, #1DB954 58%, #15803D 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(52, 211, 153, 0.16) 0%, rgba(29, 185, 84, 0.06) 100%)',
          liveDarkColor: '#6EE7B7',
          liveDarkBorder: 'rgba(110, 231, 183, 0.22)',
          liveLightTint: 'linear-gradient(145deg, rgba(22, 163, 74, 0.11) 0%, rgba(22, 163, 74, 0.04) 100%)',
          liveLightColor: '#15803D',
          liveLightBorder: 'rgba(21, 128, 61, 0.18)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(29, 185, 84, 0.48)',
          icon: <Headphones className="w-[46%] h-[46%]" strokeWidth={2} />,
        };

      case 'email':
        return {
          background: 'linear-gradient(145deg, #60A5FA 0%, #2563EB 58%, #1D4ED8 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(96, 165, 250, 0.16) 0%, rgba(37, 99, 235, 0.06) 100%)',
          liveDarkColor: '#93C5FD',
          liveDarkBorder: 'rgba(147, 197, 253, 0.22)',
          liveLightTint: 'linear-gradient(145deg, rgba(37, 99, 235, 0.11) 0%, rgba(37, 99, 235, 0.04) 100%)',
          liveLightColor: '#1D4ED8',
          liveLightBorder: 'rgba(29, 78, 216, 0.18)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(37, 99, 235, 0.45)',
          icon: <Mail className="w-[46%] h-[46%]" strokeWidth={2} />,
        };

      case 'website':
      default:
        return {
          background: 'linear-gradient(145deg, #3B82F6 0%, #1E40AF 65%, #1E3A8A 100%)',
          color: '#FFFFFF',
          liveDarkTint: 'linear-gradient(145deg, rgba(148, 163, 184, 0.16) 0%, rgba(148, 163, 184, 0.05) 100%)',
          liveDarkColor: '#E2E8F0',
          liveDarkBorder: 'rgba(226, 232, 240, 0.18)',
          liveLightTint: 'linear-gradient(145deg, rgba(15, 23, 42, 0.08) 0%, rgba(15, 23, 42, 0.03) 100%)',
          liveLightColor: '#0F172A',
          liveLightBorder: 'rgba(15, 23, 42, 0.12)',
          ring: 'rgba(255, 255, 255, 0.28)',
          shadow: '0 8px 18px -6px rgba(30, 64, 175, 0.45)',
          icon: <Globe className="w-[46%] h-[46%]" strokeWidth={2} />,
        };
    }
  })();

  const resolvedRadius = radiusClass || (variant === 'live' ? 'rounded-[12px]' : 'rounded-xl');

  if (variant === 'live') {
    const useHighlightColors = isHighlighted;
    const bg = useHighlightColors
      ? 'rgba(0, 0, 0, 0.12)'
      : isDark
        ? spec.liveDarkTint
        : spec.liveLightTint;
    const fg = useHighlightColors
      ? accentText
      : isDark
        ? spec.liveDarkColor
        : spec.liveLightColor;
    const borderCol = useHighlightColors
      ? 'rgba(255, 255, 255, 0.22)'
      : isDark
        ? spec.liveDarkBorder
        : spec.liveLightBorder;

    return (
      <span
        className={`relative overflow-hidden ${sizeClass} ${resolvedRadius} border flex items-center justify-center shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.06] ${className}`}
        style={{
          background: bg,
          color: fg,
          borderColor: borderCol,
          boxShadow: isDark && !useHighlightColors
            ? 'inset 0 1px 0 rgba(255,255,255,0.12)'
            : 'inset 0 1px 0 rgba(255,255,255,0.45)',
        }}
      >
        <span className="relative z-10 w-full h-full flex items-center justify-center">
          {spec.icon}
        </span>
      </span>
    );
  }

  return (
    <span
      className={`relative overflow-hidden ${sizeClass} ${resolvedRadius} flex items-center justify-center shrink-0 transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 ${className}`}
      style={{
        background: spec.background,
        color: spec.color,
        boxShadow: `inset 0 1px 0 ${spec.ring}, inset 0 -1px 0 rgba(0, 0, 0, 0.16), ${spec.shadow}`,
      }}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[48%]"
        style={{
          background: 'linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0) 100%)',
        }}
      />
      <span className="relative z-10 w-full h-full flex items-center justify-center">
        {spec.icon}
      </span>
    </span>
  );
}
