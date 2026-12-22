import type { LocaleCode } from '../types';

interface AppLoadingScreenProps {
  locale: LocaleCode;
  isLight?: boolean;
  exiting?: boolean;
  inline?: boolean;
}

export function AppLoadingScreen({
  locale,
  isLight = false,
  exiting = false,
  inline = false,
}: AppLoadingScreenProps) {
  const isAr = locale === 'ar';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={isAr ? 'جارٍ تحميل التطبيق' : 'Loading application'}
      className={`${
        inline
          ? 'min-h-[65vh] w-full'
          : 'fixed inset-0 z-[100] h-[100dvh] w-screen'
      } flex flex-col items-center justify-center px-6 select-none transition-opacity duration-300 ease-out ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      } ${
        isLight
          ? 'bg-[#FAF9F6] text-[#0B1221]'
          : 'bg-[#09111D] text-[#F5F7FB]'
      }`}
    >
      {/* Pure radial ambient glow (no expensive GPU blur filters) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: isLight
            ? 'radial-gradient(circle at 50% 46%, rgba(198,151,73,0.18) 0%, rgba(198,151,73,0.05) 30%, transparent 62%)'
            : 'radial-gradient(circle at 50% 46%, rgba(215,180,106,0.22) 0%, rgba(56,217,255,0.07) 30%, transparent 62%)',
        }}
      />

      {/* Crest stage with concentric pulsing halos + masked specular sweep */}
      <div className="relative flex items-center justify-center w-[260px] h-[240px] sm:w-[300px] sm:h-[275px]">
        <span
          aria-hidden="true"
          className={`mrf-splash-ring absolute w-[205px] h-[205px] sm:w-[235px] sm:h-[235px] rounded-full border ${
            isLight ? 'border-[#C69749]/35' : 'border-[#D7B46A]/35'
          }`}
        />
        <span
          aria-hidden="true"
          className={`mrf-splash-ring mrf-splash-ring-delayed absolute w-[205px] h-[205px] sm:w-[235px] sm:h-[235px] rounded-full border ${
            isLight ? 'border-[#2563EB]/20' : 'border-[#38D9FF]/25'
          }`}
        />

        <div className="mrf-splash-float relative z-10 w-[225px] sm:w-[265px]">
          <img
            src="/loading-emblem.png"
            alt="MRF-QR — All your links in one QR"
            draggable={false}
            decoding="sync"
            loading="eager"
            className="block w-full h-auto object-contain"
            style={{
              filter: isLight
                ? 'drop-shadow(0 16px 26px rgba(11,18,33,0.2))'
                : 'drop-shadow(0 18px 30px rgba(0,0,0,0.55))',
            }}
          />
          <div
            aria-hidden="true"
            className="mrf-splash-sheen-mask pointer-events-none absolute inset-0 overflow-hidden"
          >
            <span className="mrf-splash-sheen-beam" />
          </div>
        </div>
      </div>

      {/* Minimal progress bar + subtle label */}
      <div className="relative z-10 mt-3 flex flex-col items-center gap-3">
        <div
          className={`relative h-[3px] w-44 sm:w-52 overflow-hidden rounded-full ${
            isLight ? 'bg-[#E2DFD5]' : 'bg-white/[0.1]'
          }`}
        >
          <span
            className={`mrf-splash-bar absolute inset-y-0 w-1/2 rounded-full ${
              isLight
                ? 'bg-gradient-to-r from-[#966B1D] via-[#D7B46A] to-[#2563EB]'
                : 'bg-gradient-to-r from-[#D7B46A] via-[#FFF0BE] to-[#38D9FF]'
            }`}
          />
        </div>
        <span
          className={`text-xs font-semibold tracking-wide ${
            isLight ? 'text-slate-600' : 'text-[#9EB0CA]'
          }`}
          dir={isAr ? 'rtl' : 'ltr'}
        >
          {isAr ? 'جارٍ تحميل MRF-QR...' : 'Loading MRF-QR...'}
        </span>
      </div>
    </div>
  );
}
