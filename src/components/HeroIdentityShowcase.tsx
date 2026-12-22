import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Contact,
  FileText,
  Globe,
  Instagram,
  MapPin,
  Phone,
  QrCode,
  RefreshCw,
  RotateCw,
} from 'lucide-react';
import execCardBackdrop from '../assets/images/exec_card_backdrop_1797919587125.jpg';

interface HeroIdentityShowcaseProps {
  isAr: boolean;
  isLight: boolean;
  qrLightUrl: string;
  qrDarkUrl: string;
  onOpenDemo: () => void;
}

// Solid extruded slices spaced evenly from -6px to +6px so curved corners look
// genuinely thick and machined in 3D from any viewing angle without WebKit seam gaps.
const CHASSIS_SLICES = [-6, -4.5, -3, -1.5, 0, 1.5, 3, 4.5, 6];

function CameraLens({
  className,
  isLight,
}: {
  className: string;
  isLight: boolean;
}) {
  return (
    <div
      className={`absolute rounded-full flex items-center justify-center ${className}`}
      style={{
        background: isLight
          ? 'linear-gradient(145deg, #E5DDD0 0%, #9E9484 55%, #C9BFAE 100%)'
          : 'linear-gradient(145deg, #525966 0%, #171A21 55%, #373E4B 100%)',
        boxShadow:
          '0 2px 5px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,255,255,0.22)',
      }}
    >
      {/* Inner barrel */}
      <div
        className="w-[82%] h-[82%] rounded-full flex items-center justify-center"
        style={{
          background:
            'radial-gradient(circle at 35% 32%, #1D2535 0%, #090C12 65%, #040507 100%)',
          boxShadow: 'inset 0 1px 2px rgba(255,255,255,0.12)',
        }}
      >
        {/* Sapphire lens glass */}
        <div
          className="w-[54%] h-[54%] rounded-full relative"
          style={{
            background:
              'radial-gradient(circle at 35% 30%, #3E6BA8 0%, #16243D 42%, #05080F 78%)',
          }}
        >
          <span
            aria-hidden="true"
            className="absolute top-[20%] left-[22%] w-[26%] h-[26%] rounded-full bg-white/50"
          />
          <span
            aria-hidden="true"
            className="absolute bottom-[22%] right-[24%] w-[16%] h-[16%] rounded-full bg-sky-300/35"
          />
        </div>
      </div>
    </div>
  );
}

export function HeroIdentityShowcase({
  isAr,
  isLight,
  qrLightUrl,
  qrDarkUrl,
  onOpenDemo,
}: HeroIdentityShowcaseProps) {
  const [flipped, setFlipped] = useState(false);
  const [passVersion, setPassVersion] = useState<'v1' | 'v2'>('v2');
  const [portraitError, setPortraitError] = useState(false);
  const [backdropError, setBackdropError] = useState(false);
  const [tilt, setTilt] = useState<{ rx: number; ry: number } | null>(null);
  const [isMobile, setIsMobile] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 639px)');
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  const DirArrow = isAr ? ArrowLeft : ArrowRight;

  // Signature resting 3D studio angle: subtly milder on small mobile viewports
  // so text stays razor-sharp while the brushed titanium side depth clearly shows.
  const baseRy = flipped ? (isMobile ? 172 : 164) : isMobile ? -9 : -16;
  const baseRx = flipped ? (isMobile ? 4 : 5) : isMobile ? 4 : 6;
  const baseRz = flipped ? (isMobile ? 0 : -1) : isMobile ? 0.5 : 1.2;

  const activeRy = tilt ? (flipped ? 180 + tilt.ry : tilt.ry) : baseRy;
  const activeRx = tilt ? tilt.rx : baseRx;
  const activeRz = tilt ? 0 : baseRz;

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || isMobile) return;
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Math.max(-9, Math.min(9, -ny * 14)),
      ry: Math.max(-22, Math.min(18, nx * 24 + (flipped ? 0 : -6))),
    });
  };

  const handlePointerLeave = () => {
    setTilt(null);
  };

  const titaniumOuter = isLight
    ? 'linear-gradient(135deg, #D8CFBE 0%, #9E9381 28%, #EAE2D3 54%, #8F8473 82%, #CFC5B4 100%)'
    : 'linear-gradient(135deg, #525968 0%, #1F242E 28%, #474F5E 54%, #151920 82%, #3A414F 100%)';

  const titaniumSliceBg = (z: number) => {
    const abs = Math.abs(z);
    if (isLight) {
      if (abs >= 5.5) return '#CEC4B4';
      if (abs >= 3) return '#B8AE9D';
      return '#9A8F7E';
    }
    if (abs >= 5.5) return '#3B4250';
    if (abs >= 3) return '#282E3A';
    return '#1B1F28';
  };

  const linkRows = [
    {
      icon: Instagram,
      title: isAr ? 'إنستغرام' : 'Instagram',
      meta: '@mrfcorb',
    },
    {
      icon: FileText,
      title: isAr ? 'السيرة الذاتية' : 'Executive CV',
      meta: `PDF · ${passVersion.toUpperCase()}`,
    },
    {
      icon: MapPin,
      title: isAr ? 'موقع المكتب' : 'Office Location',
      meta: isAr ? 'خرائط' : 'Maps',
    },
    {
      icon: Globe,
      title: isAr ? 'الموقع والأعمال' : 'Portfolio & Web',
      meta: isAr ? 'مباشر' : 'Live',
    },
  ];

  return (
    <div className="w-full flex flex-col items-center select-none">
      {/* Sculptural 3D Stage — generous margin so nothing ever looks zoomed in */}
      <div
        ref={stageRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        className="relative flex flex-col items-center justify-center py-6 sm:py-8 px-6 sm:px-10"
        style={{ perspective: '1350px' }}
      >
        {/* Subtle studio spotlight aura behind the titanium device */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-8 bottom-12 rounded-full opacity-70"
          style={{
            background: isLight
              ? 'radial-gradient(circle, rgba(198,151,73,0.16) 0%, rgba(198,151,73,0) 70%)'
              : 'radial-gradient(circle, rgba(215,180,106,0.13) 0%, rgba(56,217,255,0.06) 42%, rgba(9,17,29,0) 72%)',
          }}
        />

        {/* Rotating 3D Device Container */}
        <div
          className={!tilt && !flipped ? 'mrf-phone-3d-float' : ''}
          style={{ transformStyle: 'preserve-3d' }}
        >
          <div
            className="mrf-phone-3d-shell relative w-[250px] h-[510px] sm:w-[270px] sm:h-[548px]"
            style={{
              transformStyle: 'preserve-3d',
              transform: `rotateX(${activeRx}deg) rotateY(${activeRy}deg) rotateZ(${activeRz}deg)`,
              transition: tilt
                ? 'transform 120ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'transform 680ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
          {/* Extruded Solid Brushed-Titanium Chassis Depth Slices */}
          {CHASSIS_SLICES.map((z) => (
            <div
              key={z}
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 rounded-[43px]"
              style={{
                transform: `translateZ(${z}px)`,
                background: titaniumSliceBg(z),
                border:
                  Math.abs(z) === 6
                    ? isLight
                      ? '1px solid rgba(255,250,240,0.65)'
                      : '1px solid rgba(255,255,255,0.18)'
                    : undefined,
              }}
            />
          ))}

          {/* Sculpted Side Hardware Buttons — Action + Volume (Left Edge) */}
          {[-2, 0, 2].map((z) => (
            <div key={`btn-l-${z}`} aria-hidden="true" className="pointer-events-none">
              <span
                className="absolute -left-[2.5px] top-[98px] w-[3px] h-[22px] rounded-l-xs"
                style={{
                  transform: `translateZ(${z}px)`,
                  background: isLight ? '#B7AC9A' : '#3C4352',
                }}
              />
              <span
                className="absolute -left-[2.5px] top-[134px] w-[3px] h-[42px] rounded-l-xs"
                style={{
                  transform: `translateZ(${z}px)`,
                  background: isLight ? '#B7AC9A' : '#3C4352',
                }}
              />
              <span
                className="absolute -left-[2.5px] top-[186px] w-[3px] h-[42px] rounded-l-xs"
                style={{
                  transform: `translateZ(${z}px)`,
                  background: isLight ? '#B7AC9A' : '#3C4352',
                }}
              />
              {/* Side / Power Button (Right Edge) */}
              <span
                className="absolute -right-[2.5px] top-[146px] w-[3px] h-[64px] rounded-r-xs"
                style={{
                  transform: `translateZ(${z}px)`,
                  background: isLight ? '#B7AC9A' : '#3C4352',
                }}
              />
            </div>
          ))}

          {/* ==========================================================
              FRONT FACE: Anodized Titanium Bezel + Crisp Executive OLED
          ========================================================== */}
          <div
            className="absolute inset-0 rounded-[43px] p-[2.5px]"
            style={{
              transform: 'translateZ(7px)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              background: titaniumOuter,
              boxShadow: isLight
                ? '0 22px 46px -14px rgba(11,18,33,0.22)'
                : '0 26px 56px -14px rgba(0,0,0,0.68)',
            }}
          >
            {/* Inner Matte Black Display Bezel */}
            <div className="relative w-full h-full rounded-[40.5px] bg-[#07090D] p-[6.5px]">
              {/* Active OLED Screen */}
              <div
                className={`relative w-full h-full rounded-[34px] overflow-hidden flex flex-col justify-between ${
                  isLight ? 'bg-[#FAF8F3] text-[#0B1221]' : 'bg-[#080F1D] text-white'
                }`}
              >
                {/* Top Status Bar + Dynamic Island */}
                <div className="relative z-20 h-[32px] px-4 pt-1 flex items-center justify-between text-[10px] font-semibold">
                  <span
                    className={`tracking-tight ${
                      isLight ? 'text-white/95' : 'text-white/90'
                    }`}
                    style={{ textShadow: '0 1px 4px rgba(0,0,0,0.45)' }}
                    dir="ltr"
                  >
                    9:41
                  </span>

                  {/* Dynamic Island Pill */}
                  <div
                    aria-hidden="true"
                    className="w-[74px] h-[20px] rounded-full bg-[#050608] flex items-center justify-end px-2 shadow-[0_1px_4px_rgba(0,0,0,0.5)]"
                  >
                    <span
                      className="w-[7px] h-[7px] rounded-full"
                      style={{
                        background:
                          'radial-gradient(circle at 35% 35%, #2D4D7C 0%, #0E1726 55%, #020305 100%)',
                      }}
                    />
                  </div>

                  {/* Minimal Signal + Battery Glyph */}
                  <div
                    aria-hidden="true"
                    className="flex items-center gap-1"
                    style={{ filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.45))' }}
                    dir="ltr"
                  >
                    <span className="flex items-end gap-[1.5px] h-[8px]">
                      <span className="w-[2px] h-[3px] rounded-xs bg-white/90" />
                      <span className="w-[2px] h-[5px] rounded-xs bg-white/90" />
                      <span className="w-[2px] h-[6.5px] rounded-xs bg-white/90" />
                      <span className="w-[2px] h-[8px] rounded-xs bg-white/90" />
                    </span>
                    <span className="w-[14px] h-[8px] rounded-[2.5px] border border-white/85 p-[1px] flex items-center">
                      <span className="w-full h-full rounded-[1px] bg-white/95" />
                    </span>
                  </div>
                </div>

                {/* Full-Bleed Architectural Cover Header (Sits Behind Status Bar) */}
                <div className="absolute inset-x-0 top-0 h-[112px] overflow-hidden bg-[#0F1B30]">
                  {!backdropError ? (
                    <img
                      src={execCardBackdrop}
                      alt=""
                      aria-hidden="true"
                      referrerPolicy="no-referrer"
                      onError={() => setBackdropError(true)}
                      className="w-full h-full object-cover object-center"
                    />
                  ) : (
                    <div
                      aria-hidden="true"
                      className="w-full h-full"
                      style={{
                        background:
                          'linear-gradient(135deg, #101D33 0%, #1F2D4A 50%, #3A2F1C 100%)',
                      }}
                    />
                  )}
                  <div
                    aria-hidden="true"
                    className="absolute inset-0"
                    style={{
                      background: isLight
                        ? 'linear-gradient(180deg, rgba(8,14,26,0.42) 0%, rgba(8,14,26,0.18) 45%, #FAF8F3 100%)'
                        : 'linear-gradient(180deg, rgba(8,14,26,0.46) 0%, rgba(8,15,29,0.22) 48%, #080F1D 100%)',
                    }}
                  />
                </div>

                {/* Main Card Body */}
                <div className="relative z-10 flex-1 flex flex-col px-3.5 pt-[38px] pb-2.5">
                  {/* Framed Un-Zoomed Circular Portrait */}
                  <div className="flex flex-col items-center text-center">
                    <div
                      className="w-[66px] h-[66px] rounded-full p-[2px] shadow-[0_10px_24px_rgba(0,0,0,0.35)]"
                      style={{
                        background: isLight
                          ? 'linear-gradient(135deg, #D7B46A 0%, #966B1D 50%, #F0D58A 100%)'
                          : 'linear-gradient(135deg, #F5E0A3 0%, #C69749 52%, #59D2FF 100%)',
                      }}
                    >
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#101B30]">
                        {!portraitError ? (
                          <img
                            src="/mrfcorb-portrait.jpg"
                            alt={isAr ? 'محمد رمزي' : 'Muhammad Ramzi'}
                            referrerPolicy="no-referrer"
                            onError={() => setPortraitError(true)}
                            className="w-full h-full object-cover object-[50%_18%]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-base font-extrabold text-[#E5C77B]">
                            MRF
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex items-center justify-center gap-1">
                      <span
                        className={`text-[14px] font-extrabold tracking-tight leading-tight ${
                          isLight ? 'text-[#0B1221]' : 'text-white'
                        }`}
                      >
                        {isAr ? 'محمد رمزي' : 'Muhammad Ramzi'}
                      </span>
                      <BadgeCheck
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isLight ? 'text-[#966B1D]' : 'text-[#E5C77B]'
                        }`}
                      />
                    </div>

                    <div
                      className={`mt-0.5 text-[10px] font-mono ${
                        isLight ? 'text-slate-500' : 'text-[#9EB0CA]'
                      }`}
                      dir="ltr"
                    >
                      @mrfcorb · mrf-qr.shop
                    </div>
                  </div>

                  {/* Primary Action Row */}
                  <div className="mt-3 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={onOpenDemo}
                      className={`flex-1 h-[33px] px-3 rounded-xl text-[10.5px] font-extrabold flex items-center justify-center gap-1.5 transition-transform active:scale-[0.98] cursor-pointer whitespace-nowrap ${
                        isLight
                          ? 'bg-[#0B1221] text-[#F0D58A]'
                          : 'bg-gradient-to-r from-[#EBD18E] via-[#D7B46A] to-[#C29242] text-[#09111D]'
                      }`}
                    >
                      <Contact className="w-3.5 h-3.5 shrink-0" />
                      <span>{isAr ? 'حفظ جهة الاتصال' : 'Save Contact'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={onOpenDemo}
                      aria-label={isAr ? 'اتصال مباشر' : 'Direct call'}
                      className={`w-[33px] h-[33px] rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        isLight
                          ? 'bg-white border-[#DDD8CC] text-[#0B1221] hover:border-[#C69749]'
                          : 'bg-white/[0.06] border-white/[0.1] text-[#F0D58A] hover:border-[#D7B46A]/50'
                      }`}
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setFlipped(true)}
                      aria-label={isAr ? 'اقلب لعرض QR' : 'Flip to QR pass'}
                      className={`w-[33px] h-[33px] rounded-xl border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                        isLight
                          ? 'bg-white border-[#DDD8CC] text-[#8A5D12] hover:border-[#C69749]'
                          : 'bg-white/[0.06] border-white/[0.1] text-[#F0D58A] hover:border-[#D7B46A]/50'
                      }`}
                    >
                      <QrCode className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Monochrome Luxury Link Stack */}
                  <div className="mt-2.5 space-y-1.5">
                    {linkRows.map((row) => {
                      const Icon = row.icon;
                      return (
                        <button
                          key={row.title}
                          type="button"
                          onClick={onOpenDemo}
                          className={`group w-full h-[36px] px-2.5 rounded-xl border flex items-center justify-between gap-2 text-start transition-colors cursor-pointer ${
                            isLight
                              ? 'bg-white border-[#E6E2D8] hover:border-[#C69749]'
                              : 'bg-white/[0.035] border-white/[0.08] hover:border-[#D7B46A]/45 hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-[22px] h-[22px] rounded-lg flex items-center justify-center shrink-0 ${
                                isLight
                                  ? 'bg-[#0B1221]/[0.05] text-[#8A5D12]'
                                  : 'bg-[#D7B46A]/12 text-[#F0D58A]'
                              }`}
                            >
                              <Icon className="w-3 h-3" />
                            </span>
                            <span
                              className={`text-[10.5px] font-bold truncate ${
                                isLight ? 'text-[#0B1221]' : 'text-[#EEF2F7]'
                              }`}
                            >
                              {row.title}
                            </span>
                          </span>

                          <span className="flex items-center gap-1 shrink-0">
                            <span
                              className={`text-[9px] font-mono ${
                                isLight ? 'text-slate-400' : 'text-[#8DA1BF]'
                              }`}
                            >
                              {row.meta}
                            </span>
                            <DirArrow
                              className={`w-3 h-3 ${
                                isLight ? 'text-[#966B1D]' : 'text-[#D7B46A]'
                              }`}
                            />
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Mini Live QR Footer Dock — clicking flips the 3D phone! */}
                  <button
                    type="button"
                    onClick={() => setFlipped(true)}
                    className={`mt-auto w-full px-2.5 py-2 rounded-xl border flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isLight
                        ? 'bg-[#F3EFE6] border-[#E0DACD] hover:border-[#C69749]'
                        : 'bg-[#0E182B] border-[#D7B46A]/20 hover:border-[#D7B46A]/55'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="w-[28px] h-[28px] rounded-md bg-white p-[2px] border border-[#D7B46A]/40 shrink-0 flex items-center justify-center">
                        {qrLightUrl ? (
                          <img
                            src={qrLightUrl}
                            alt="MRF-QR live preview"
                            className="w-full h-full object-contain block"
                          />
                        ) : (
                          <QrCode className="w-4 h-4 text-[#0B1221]" />
                        )}
                      </span>
                      <span className="text-start min-w-0">
                        <span
                          className={`block text-[9.5px] font-bold truncate ${
                            isLight ? 'text-[#0B1221]' : 'text-white'
                          }`}
                        >
                          {isAr ? 'اقلب لعرض جواز QR' : 'Flip for QR Pass'}
                        </span>
                        <span
                          className={`block text-[8.5px] font-mono truncate ${
                            isLight ? 'text-slate-500' : 'text-[#8DA1BF]'
                          }`}
                          dir="ltr"
                        >
                          mrf-qr.shop/@mrfcorb
                        </span>
                      </span>
                    </span>
                    <RotateCw
                      className={`w-3.5 h-3.5 shrink-0 ${
                        isLight ? 'text-[#966B1D]' : 'text-[#E5C77B]'
                      }`}
                    />
                  </button>

                  {/* Bottom Home Indicator Bar */}
                  <div className="pt-2 flex justify-center">
                    <span
                      aria-hidden="true"
                      className={`w-[86px] h-[3.5px] rounded-full ${
                        isLight ? 'bg-[#0B1221]/25' : 'bg-white/30'
                      }`}
                    />
                  </div>
                </div>

                {/* Subtle Diagonal Glass Reflection Sheen */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-30"
                  style={{
                    background:
                      'linear-gradient(122deg, rgba(255,255,255,0.085) 0%, rgba(255,255,255,0.025) 26%, transparent 48%)',
                  }}
                />
              </div>
            </div>
          </div>

          {/* ==========================================================
              BACK FACE: Brushed Titanium + Triple Camera + Laser QR Pass
          ========================================================== */}
          <div
            className="absolute inset-0 rounded-[43px] p-[2.5px]"
            style={{
              transform: 'rotateY(180deg) translateZ(7px)',
              backfaceVisibility: 'hidden',
              WebkitBackfaceVisibility: 'hidden',
              background: titaniumOuter,
              boxShadow: isLight
                ? '0 22px 46px -14px rgba(11,18,33,0.22)'
                : '0 26px 56px -14px rgba(0,0,0,0.68)',
            }}
          >
            <div
              className="relative w-full h-full rounded-[40.5px] p-4 flex flex-col justify-between overflow-hidden"
              style={{
                background: isLight
                  ? 'linear-gradient(160deg, #E9E2D4 0%, #D9D0BE 52%, #E2DACB 100%)'
                  : 'linear-gradient(160deg, #1E2430 0%, #11151E 54%, #1A202C 100%)',
              }}
            >
              {/* Subtle Brushed Diagonal Specular Sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    'linear-gradient(130deg, rgba(255,255,255,0.09) 0%, transparent 44%, rgba(0,0,0,0.14) 100%)',
                }}
              />

              {/* Pro Triple-Lens Camera Plateau */}
              <div className="relative z-10 flex items-start justify-between">
                <div
                  className="relative w-[92px] h-[94px] rounded-[24px]"
                  style={{
                    background: isLight
                      ? 'linear-gradient(145deg, #ECE6DA 0%, #C8BFAE 100%)'
                      : 'linear-gradient(145deg, #252B37 0%, #11151D 100%)',
                    boxShadow: isLight
                      ? '0 6px 14px rgba(11,18,33,0.16), inset 0 1px 1px rgba(255,255,255,0.85)'
                      : '0 8px 18px rgba(0,0,0,0.5), inset 0 1px 1px rgba(255,255,255,0.12)',
                  }}
                >
                  <CameraLens className="top-[9px] left-[9px] w-[34px] h-[34px]" isLight={isLight} />
                  <CameraLens className="bottom-[9px] left-[9px] w-[34px] h-[34px]" isLight={isLight} />
                  <CameraLens className="top-[30px] right-[9px] w-[34px] h-[34px]" isLight={isLight} />
                  {/* Dual-tone LED Flash */}
                  <span
                    aria-hidden="true"
                    className="absolute top-[11px] right-[18px] w-[12px] h-[12px] rounded-full bg-[#F5EEDB] border border-black/15"
                    style={{
                      background:
                        'radial-gradient(circle, #FFFBF0 0%, #E7D5AE 70%, #B89F72 100%)',
                    }}
                  />
                  {/* LiDAR Scanner Sensor */}
                  <span
                    aria-hidden="true"
                    className="absolute bottom-[11px] right-[18px] w-[11px] h-[11px] rounded-full bg-[#090B0E] border border-white/10"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => setFlipped(false)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-white/75 border-[#B7AC9A] text-[#0B1221]'
                      : 'bg-white/[0.06] border-white/[0.14] text-[#F0D58A]'
                  }`}
                >
                  <RotateCw className="w-3 h-3" />
                  <span>{isAr ? 'الأمام' : 'Front'}</span>
                </button>
              </div>

              {/* Laser-Etched Magnetic MRF-QR Smart Pass Plate */}
              <div
                className={`relative z-10 rounded-2xl p-3.5 border flex flex-col items-center gap-2.5 ${
                  isLight
                    ? 'bg-[#FAF8F3]/95 border-[#C69749]/45 shadow-md'
                    : 'bg-[#09111E]/95 border-[#D7B46A]/30 shadow-[0_14px_30px_rgba(0,0,0,0.45)]'
                }`}
              >
                <div className="w-full flex items-center justify-between text-[9.5px] font-mono">
                  <span className={isLight ? 'text-[#8A5D12] font-bold' : 'text-[#F0D58A] font-bold'}>
                    DYNAMIC QR
                  </span>
                  <span className={isLight ? 'text-slate-500' : 'text-[#8DA1BF]'}>
                    {passVersion.toUpperCase()}
                  </span>
                </div>

                <div className="p-2.5 rounded-xl bg-white border border-[#D7B46A]/35 shadow-xs">
                  {qrLightUrl || qrDarkUrl ? (
                    <img
                      src={qrLightUrl || qrDarkUrl}
                      alt="MRF-QR dynamic pass"
                      className="w-[126px] h-[126px] object-contain block"
                    />
                  ) : (
                    <div className="w-[126px] h-[126px] flex items-center justify-center">
                      <QrCode className="w-12 h-12 text-[#0B1221]" />
                    </div>
                  )}
                </div>

                <div
                  className={`text-[10px] font-mono ${
                    isLight ? 'text-slate-600' : 'text-[#9EB0CA]'
                  }`}
                  dir="ltr"
                >
                  mrf-qr.shop/@mrfcorb
                </div>

                {/* Live PDF Version Switcher */}
                <button
                  type="button"
                  onClick={() => setPassVersion((v) => (v === 'v2' ? 'v1' : 'v2'))}
                  className={`w-full py-2 px-2.5 rounded-xl border flex items-center justify-between gap-2 text-[9.5px] transition-colors cursor-pointer ${
                    isLight
                      ? 'bg-[#F4EFE4] border-[#DCD4C3] text-[#0B1221] hover:border-[#C69749]'
                      : 'bg-white/[0.04] border-white/[0.1] text-white hover:border-[#D7B46A]/50'
                  }`}
                >
                  <span className="font-mono truncate" dir="ltr">
                    {passVersion === 'v2' ? 'Profile-2026.pdf' : 'Profile-2025.pdf'}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-bold shrink-0 ${
                      isLight ? 'text-[#8A5D12]' : 'text-[#F0D58A]'
                    }`}
                  >
                    <RefreshCw className="w-2.5 h-2.5" />
                    <span>{isAr ? 'تبديل' : 'Swap'}</span>
                  </span>
                </button>
              </div>

              {/* Quiet Laser-Etched Brand Mark */}
              <div className="relative z-10 text-center space-y-0.5">
                <div
                  className={`text-xs font-extrabold tracking-[0.22em] ${
                    isLight ? 'text-[#0B1221]/55' : 'text-white/45'
                  }`}
                  dir="ltr"
                >
                  MRF-QR
                </div>
                <div
                  className={`text-[9px] ${
                    isLight ? 'text-[#0B1221]/45' : 'text-white/35'
                  }`}
                >
                  {isAr ? 'نفس الرمز · ملف متجدد دائماً' : 'Same QR · Always updated'}
                </div>
              </div>
            </div>
          </div>
          </div>
        </div>

        {/* Grounded Studio Contact Shadow */}
        <div
          aria-hidden="true"
          className="pointer-events-none mt-5 w-[184px] sm:w-[202px] h-[20px] rounded-full transition-transform duration-300"
          style={{
            background: isLight
              ? 'radial-gradient(ellipse at center, rgba(11,18,33,0.22) 0%, rgba(11,18,33,0) 74%)'
              : 'radial-gradient(ellipse at center, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0) 74%)',
            transform: `translateX(${flipped ? 6 : -6}px)`,
          }}
        />
      </div>

      {/* Minimal Interactive 3D Flip Switcher */}
      <div
        role="tablist"
        aria-label={isAr ? 'عرض الهاتف ثلاثي الأبعاد' : '3D phone view'}
        className={`inline-flex items-center gap-1 p-1 rounded-xl border ${
          isLight
            ? 'bg-white/90 border-[#DFDCD2] shadow-xs'
            : 'bg-[#0E182B]/90 border-white/[0.1]'
        }`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={!flipped}
          onClick={() => setFlipped(false)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
            !flipped
              ? isLight
                ? 'bg-[#0B1221] text-[#F0D58A]'
                : 'bg-[#D7B46A] text-[#09111D]'
              : isLight
                ? 'text-slate-600 hover:text-[#0B1221]'
                : 'text-[#A8B3C7] hover:text-white'
          }`}
        >
          <Contact className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'الواجهة الأمامية' : 'Front Card'}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={flipped}
          onClick={() => setFlipped(true)}
          className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[11.5px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
            flipped
              ? isLight
                ? 'bg-[#0B1221] text-[#F0D58A]'
                : 'bg-[#D7B46A] text-[#09111D]'
              : isLight
                ? 'text-slate-600 hover:text-[#0B1221]'
                : 'text-[#A8B3C7] hover:text-white'
          }`}
        >
          <RotateCw className="w-3.5 h-3.5 shrink-0" />
          <span>{isAr ? 'اقلب لجواز QR' : 'Back QR Pass'}</span>
        </button>
      </div>
    </div>
  );
}
