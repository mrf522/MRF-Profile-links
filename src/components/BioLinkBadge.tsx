import { FileText, Globe, Headphones, Mail, Music2, Phone, Play, Youtube } from 'lucide-react';
import type { BioBlockType, BioLinkIconKey } from '../types';
import { detectLinkIconKey } from '../lib/bioThemes';

interface BioLinkBadgeProps {
  url: string;
  blockType: BioBlockType;
  iconKey?: string | null;
  sizeClass?: string;
}

export function BioLinkBadge({
  url,
  blockType,
  iconKey,
  sizeClass = 'w-11 h-11',
}: BioLinkBadgeProps) {
  const resolved: Exclude<BioLinkIconKey, 'auto'> = detectLinkIconKey(url, blockType, iconKey);

  switch (resolved) {
    case 'whatsapp':
      return (
        <span
          className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#25D366', color: '#FFFFFF' }}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
            <path d="M12.03 2C6.51 2 2.02 6.48 2.02 12c0 1.85.5 3.65 1.45 5.22L2 22l4.9-1.43A9.97 9.97 0 0 0 12.03 22c5.52 0 10-4.48 10-10S17.55 2 12.03 2zm5.82 14.12c-.25.7-1.44 1.34-2 1.41-.51.07-1.15.1-1.85-.12-.43-.14-.98-.32-1.69-.63-2.98-1.29-4.92-4.29-5.07-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.03-2.48.27-.3.59-.37.79-.37.2 0 .39.01.56.02.18.01.42-.07.66.5.25.6.84 2.07.91 2.22.08.15.13.33.03.53-.1.2-.15.33-.3.51-.15.18-.32.4-.45.54-.15.15-.31.32-.13.62.18.3.8 1.31 1.71 2.13 1.18 1.05 2.17 1.37 2.47 1.52.3.15.48.13.66-.07.18-.2.76-.89.96-1.19.2-.3.4-.25.67-.15.27.1 1.73.82 2.02.97.3.15.5.22.57.34.08.12.08.7-.17 1.4z" />
          </svg>
        </span>
      );

    case 'instagram':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{
            background:
              'radial-gradient(circle at 30% 107%, #fdf497 0%, #fdf497 5%, #fd5949 45%, #d6249f 60%, #285AEB 90%)',
            color: '#FFFFFF',
          }}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" className="w-6 h-6" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="5" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
          </svg>
        </span>
      );

    case 'facebook':
      return (
        <span
          className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#1877F2', color: '#FFFFFF' }}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
            <path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z" />
          </svg>
        </span>
      );

    case 'telegram':
      return (
        <span
          className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#229ED9', color: '#FFFFFF' }}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5 -translate-x-[1px]" aria-hidden="true">
            <path d="M21.9 4.6a1.1 1.1 0 0 0-1.15-.16L2.77 11.9a1.05 1.05 0 0 0 .09 1.98l4.53 1.48 1.73 5.23a.95.95 0 0 0 1.61.36l2.54-2.54 4.67 3.43a1.1 1.1 0 0 0 1.72-.66l2.6-15.42a1.1 1.1 0 0 0-.36-1.16zM9.6 14.8l-.67 3.1-1.02-3.1 9.57-6.6-7.88 6.6z" />
          </svg>
        </span>
      );

    case 'phone':
      return (
        <span
          className={`${sizeClass} rounded-full flex items-center justify-center shrink-0 shadow-xs`}
          style={{
            background: 'linear-gradient(135deg, #6D28D9 0%, #A855F7 100%)',
            color: '#FFFFFF',
          }}
        >
          <Phone className="w-5 h-5" fill="currentColor" />
        </span>
      );

    case 'map':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs overflow-hidden bg-white`}
        >
          <svg viewBox="0 0 40 40" className="w-full h-full" aria-hidden="true">
            <rect width="40" height="40" fill="#F8FAFC" />
            <path d="M4 30 L17 20 L35 28 L35 36 L4 36 Z" fill="#DBEAFE" />
            <path d="M6 27 L18 22 L34 29" stroke="#3B82F6" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path
              d="M20 7 C15.8 7 12.5 10.2 12.5 14.3 C12.5 19.6 20 27.5 20 27.5 C20 27.5 27.5 19.6 27.5 14.3 C27.5 10.2 24.2 7 20 7 Z"
              fill="#EF4444"
            />
            <circle cx="20" cy="14.2" r="3" fill="#FFFFFF" />
          </svg>
        </span>
      );

    case 'youtube':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#FF0000', color: '#FFFFFF' }}
        >
          <Youtube className="w-6 h-6" />
        </span>
      );

    case 'tiktok':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 border border-white/15`}
          style={{ backgroundColor: '#111115', color: '#FFFFFF' }}
        >
          <Music2 className="w-5 h-5" />
        </span>
      );

    case 'x':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 border border-white/15`}
          style={{ backgroundColor: '#000000', color: '#FFFFFF' }}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5" aria-hidden="true">
            <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
          </svg>
        </span>
      );

    case 'linkedin':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#0A66C2', color: '#FFFFFF' }}
        >
          <span className="text-base font-extrabold tracking-tight leading-none">in</span>
        </span>
      );

    case 'snapchat':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#FFFC00', color: '#09090B' }}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" className="w-6 h-6" aria-hidden="true">
            <path d="M12 2.5c-3 0-5.2 2.2-5.2 5.3v2.3c-.5.2-1 .2-1.4.4-.5.2-.7.8-.4 1.3.3.5.9.7 1.5.9-.3 1.4-1.4 2.6-3 3.2-.5.2-.8.7-.6 1.2.2.5.7.8 1.3.8.8.1 1.7.4 2.3 1 .7.7 1.7 1.1 2.8 1.1.8 0 1.7-.3 2.7-.3s1.9.3 2.7.3c1.1 0 2.1-.4 2.8-1.1.6-.6 1.5-.9 2.3-1 .6 0 1.1-.3 1.3-.8.2-.5-.1-1-.6-1.2-1.6-.6-2.7-1.8-3-3.2.6-.2 1.2-.4 1.5-.9.3-.5.1-1.1-.4-1.3-.4-.2-.9-.2-1.4-.4V7.8C17.2 4.7 15 2.5 12 2.5z" />
          </svg>
        </span>
      );

    case 'pdf':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#DC2626', color: '#FFFFFF' }}
        >
          <FileText className="w-5 h-5" />
        </span>
      );

    case 'video':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{
            background: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)',
            color: '#FFFFFF',
          }}
        >
          <Play className="w-5 h-5 translate-x-[1px]" fill="currentColor" />
        </span>
      );

    case 'audio':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#1DB954', color: '#FFFFFF' }}
        >
          <Headphones className="w-5 h-5" />
        </span>
      );

    case 'email':
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{ backgroundColor: '#2563EB', color: '#FFFFFF' }}
        >
          <Mail className="w-5 h-5" />
        </span>
      );

    case 'website':
    default:
      return (
        <span
          className={`${sizeClass} rounded-xl flex items-center justify-center shrink-0 shadow-xs`}
          style={{
            background: 'linear-gradient(135deg, #1E40AF 0%, #3B82F6 100%)',
            color: '#FFFFFF',
          }}
        >
          <Globe className="w-5 h-5" />
        </span>
      );
  }
}
