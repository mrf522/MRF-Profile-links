export function MrfQrBrandLogo({
  size = 34,
  variant = 'gold',
}: {
  size?: number;
  variant?: 'gold' | 'navy';
}) {
  const isGold = variant === 'gold';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <defs>
        <linearGradient id="mrfqr_corp_gold" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D9AE57" />
          <stop offset="100%" stopColor="#A67928" />
        </linearGradient>
        <linearGradient id="mrfqr_corp_navy" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#16223B" />
          <stop offset="100%" stopColor="#0B1221" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="8"
        fill={isGold ? 'url(#mrfqr_corp_gold)' : 'url(#mrfqr_corp_navy)'}
        stroke={isGold ? '#E5C478' : '#C69749'}
        strokeWidth="1"
      />
      {/* Top-left QR Finder */}
      <rect
        x="8.5"
        y="8.5"
        width="9"
        height="9"
        rx="1.5"
        stroke={isGold ? '#0B1221' : '#F8FAFC'}
        strokeWidth="2.1"
      />
      <rect x="11.5" y="11.5" width="3" height="3" rx="0.5" fill={isGold ? '#0B1221' : '#D9AE57'} />
      {/* Top-right QR Finder */}
      <rect
        x="22.5"
        y="8.5"
        width="9"
        height="9"
        rx="1.5"
        stroke={isGold ? '#0B1221' : '#F8FAFC'}
        strokeWidth="2.1"
      />
      <rect x="25.5" y="11.5" width="3" height="3" rx="0.5" fill={isGold ? '#0B1221' : '#D9AE57'} />
      {/* Bottom-left QR Finder */}
      <rect
        x="8.5"
        y="22.5"
        width="9"
        height="9"
        rx="1.5"
        stroke={isGold ? '#0B1221' : '#F8FAFC'}
        strokeWidth="2.1"
      />
      <rect x="11.5" y="25.5" width="3" height="3" rx="0.5" fill={isGold ? '#0B1221' : '#D9AE57'} />
      {/* Bottom-right Dynamic Document Fold */}
      <path
        d="M22.5 22.5H27.5L31.5 26.5V31.5H22.5V22.5Z"
        fill={isGold ? '#0B1221' : '#D9AE57'}
      />
      <path
        d="M27.5 22.5V26.5H31.5"
        stroke={isGold ? '#D9AE57' : '#0B1221'}
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function PdfToQrEmblem() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="44" height="44" rx="10" fill="#0B1221" />
      <path
        d="M13 11.5C13 10.67 13.67 10 14.5 10H23.5L29 15.5V31.5C29 32.33 28.33 33 27.5 33H14.5C13.67 33 13 32.33 13 31.5V11.5Z"
        fill="#152138"
        stroke="#D9AE57"
        strokeWidth="1.6"
      />
      <path d="M23.5 10V15.5H29" stroke="#D9AE57" strokeWidth="1.6" strokeLinejoin="round" />
      <rect x="17" y="19" width="4.5" height="4.5" rx="0.8" fill="#F8FAFC" />
      <rect x="23" y="19" width="2.2" height="2.2" rx="0.4" fill="#D9AE57" />
      <rect x="17" y="25" width="2.2" height="2.2" rx="0.4" fill="#D9AE57" />
      <rect x="20.5" y="25" width="4.5" height="4.5" rx="0.8" fill="#F8FAFC" />
    </svg>
  );
}

export function InstantSwapEmblem() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="44" height="44" rx="10" fill="#0B1221" />
      <path
        d="M14 21C14 16.58 17.58 13 22 13C24.76 13 27.19 14.4 28.62 16.52"
        stroke="#D9AE57"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M29.5 13.5V17.5H25.5"
        stroke="#D9AE57"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M30 23C30 27.42 26.42 31 22 31C19.24 31 16.81 29.6 15.38 27.48"
        stroke="#F8FAFC"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M14.5 30.5V26.5H18.5"
        stroke="#F8FAFC"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect x="19" y="19" width="6" height="6" rx="1.2" fill="#D9AE57" fillOpacity="0.22" stroke="#D9AE57" strokeWidth="1.5" />
    </svg>
  );
}

export function SerialLicenseEmblem() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="44" height="44" rx="10" fill="#0B1221" />
      <rect x="10" y="14" width="24" height="16" rx="3" fill="#152138" stroke="#D9AE57" strokeWidth="1.6" />
      <circle cx="17" cy="22" r="2.8" stroke="#F8FAFC" strokeWidth="1.8" />
      <path d="M20 22H29.5M26.5 22V25M29.5 22V24.5" stroke="#D9AE57" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

export function ScanAnalyticsEmblem() {
  return (
    <svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true" className="shrink-0">
      <rect width="44" height="44" rx="10" fill="#0B1221" />
      <rect x="12" y="24" width="4.5" height="9" rx="1" fill="#64748B" />
      <rect x="19.75" y="18" width="4.5" height="15" rx="1" fill="#F8FAFC" />
      <rect x="27.5" y="12" width="4.5" height="21" rx="1" fill="#D9AE57" />
    </svg>
  );
}

export function EmptyDocsArtwork() {
  return (
    <svg width="112" height="84" viewBox="0 0 112 84" fill="none" aria-hidden="true" className="mx-auto">
      <rect x="12" y="10" width="88" height="64" rx="12" fill="#ECEAE3" />
      <rect x="24" y="18" width="38" height="48" rx="5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.5" />
      <path d="M32 30H54M32 37H50M32 44H46" stroke="#94A3B8" strokeWidth="2" strokeLinecap="round" />
      <rect x="52" y="28" width="36" height="36" rx="6" fill="#0B1221" stroke="#C69749" strokeWidth="1.6" />
      <rect x="59" y="35" width="8" height="8" rx="1.2" stroke="#F8FAFC" strokeWidth="1.7" />
      <rect x="73" y="35" width="8" height="8" rx="1.2" stroke="#F8FAFC" strokeWidth="1.7" />
      <rect x="59" y="49" width="8" height="8" rx="1.2" stroke="#F8FAFC" strokeWidth="1.7" />
      <rect x="73" y="49" width="8" height="8" rx="1.2" fill="#D9AE57" />
    </svg>
  );
}
