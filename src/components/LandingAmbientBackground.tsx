import { useId } from 'react';

interface LandingAmbientBackgroundProps {
  isLight?: boolean;
}

const LANDING_MOTES = [
  { left: '6%', size: 4, delay: '0s', dur: '14s', tone: 'gold' },
  { left: '13%', size: 3, delay: '-4.2s', dur: '11.5s', tone: 'blue' },
  { left: '21%', size: 5, delay: '-7.6s', dur: '16.2s', tone: 'gold' },
  { left: '29%', size: 3, delay: '-2.1s', dur: '12.4s', tone: 'pearl' },
  { left: '38%', size: 4, delay: '-9.4s', dur: '15.1s', tone: 'blue' },
  { left: '47%', size: 6, delay: '-5.0s', dur: '18.0s', tone: 'gold' },
  { left: '56%', size: 3, delay: '-11.3s', dur: '12.8s', tone: 'pearl' },
  { left: '64%', size: 4, delay: '-3.4s', dur: '14.6s', tone: 'blue' },
  { left: '73%', size: 5, delay: '-8.1s', dur: '16.8s', tone: 'gold' },
  { left: '82%', size: 3, delay: '-1.7s', dur: '11.9s', tone: 'pearl' },
  { left: '90%', size: 4, delay: '-6.5s', dur: '13.7s', tone: 'gold' },
  { left: '95%', size: 3, delay: '-10.2s', dur: '12.2s', tone: 'blue' },
] as const;

export function LandingAmbientBackground({ isLight = false }: LandingAmbientBackgroundProps) {
  const uid = useId().replace(/:/g, '');
  const silkNoiseId = `mrf-silk-noise-${uid}`;

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* 1. Multi-depth flowing Aurora Clouds */}
      <div
        className="mrf-aurora-a absolute -top-36 -end-28 w-[680px] h-[680px] rounded-full blur-3xl"
        style={{
          background: isLight
            ? 'radial-gradient(circle at 32% 32%, rgba(215, 172, 92, 0.24) 0%, rgba(215, 172, 92, 0.08) 44%, transparent 72%)'
            : 'radial-gradient(circle at 32% 32%, rgba(215, 180, 106, 0.26) 0%, rgba(215, 180, 106, 0.08) 46%, transparent 72%)',
        }}
      />
      <div
        className="mrf-aurora-b absolute top-[24%] -start-32 w-[600px] h-[600px] rounded-full blur-3xl"
        style={{
          animationDelay: '-6s',
          background: isLight
            ? 'radial-gradient(circle at 42% 42%, rgba(76, 130, 246, 0.16) 0%, rgba(76, 130, 246, 0.05) 48%, transparent 72%)'
            : 'radial-gradient(circle at 42% 42%, rgba(75, 130, 255, 0.22) 0%, rgba(75, 130, 255, 0.07) 48%, transparent 72%)',
        }}
      />
      <div
        className="mrf-aurora-c absolute -bottom-32 end-[16%] w-[560px] h-[560px] rounded-full blur-3xl"
        style={{
          animationDelay: '-9s',
          background: isLight
            ? 'radial-gradient(circle at 50% 50%, rgba(232, 174, 104, 0.16) 0%, rgba(56, 189, 248, 0.07) 48%, transparent 72%)'
            : 'radial-gradient(circle at 50% 50%, rgba(45, 212, 191, 0.14) 0%, rgba(167, 139, 250, 0.09) 48%, transparent 72%)',
        }}
      />

      {/* 2. Soft Woven Linen-Silk Fabric Texture ("نسج ناعم") */}
      <div className="mrf-soft-weave absolute inset-0" />

      {/* 3. Ultra-fine Organic Silk Micro-Grain */}
      <svg
        className="absolute inset-0 w-full h-full"
        style={{
          opacity: isLight ? 0.048 : 0.065,
          mixBlendMode: isLight ? 'multiply' : 'screen',
        }}
      >
        <filter id={silkNoiseId}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.82"
            numOctaves="3"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter={`url(#${silkNoiseId})`} />
      </svg>

      {/* 4. Brushed-Silk Diagonal Sheen Sweep */}
      <div
        className="mrf-silk-sweep absolute -inset-x-[35%] -inset-y-[25%]"
        style={{
          background: isLight
            ? 'linear-gradient(112deg, transparent 28%, rgba(255, 255, 255, 0.55) 48%, rgba(215, 172, 92, 0.12) 54%, transparent 72%)'
            : 'linear-gradient(112deg, transparent 30%, rgba(215, 180, 106, 0.065) 48%, rgba(91, 140, 255, 0.06) 54%, transparent 72%)',
        }}
      />

      {/* 5. Architectural Orbital Halo */}
      <div
        className="bio-bg-orbit absolute top-[26%] left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
        style={{
          width: '920px',
          height: '920px',
          borderColor: isLight ? 'rgba(150, 107, 29, 0.08)' : 'rgba(255, 255, 255, 0.04)',
          boxShadow: isLight
            ? '0 0 120px -40px rgba(198, 151, 73, 0.14)'
            : '0 0 130px -40px rgba(215, 180, 106, 0.18)',
        }}
      />

      {/* 6. Subtle Fade Architectural Grid */}
      <div className="mrf-grid-pattern absolute inset-0" />

      {/* 7. Flowing Horizon Waves */}
      <div
        className={`bio-bg-wave-a absolute bottom-0 left-0 w-[200%] h-44 ${
          isLight ? 'opacity-55' : 'opacity-45'
        }`}
      >
        <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="w-full h-full block">
          <path
            d="M0,96 C180,152 360,36 600,96 C840,152 1020,36 1200,96 L1200,180 L0,180 Z"
            fill={isLight ? 'rgba(198, 151, 73, 0.09)' : 'rgba(215, 180, 106, 0.075)'}
          />
        </svg>
      </div>
      <div
        className={`bio-bg-wave-b absolute bottom-0 left-0 w-[200%] h-32 ${
          isLight ? 'opacity-60' : 'opacity-50'
        }`}
      >
        <svg viewBox="0 0 1200 150" preserveAspectRatio="none" className="w-full h-full block">
          <path
            d="M0,70 C210,18 390,126 600,70 C810,18 990,126 1200,70 L1200,150 L0,150 Z"
            fill={isLight ? 'rgba(59, 111, 245, 0.065)' : 'rgba(91, 140, 255, 0.07)'}
          />
        </svg>
      </div>

      {/* 8. Ascending Luminous Dust Motes */}
      {LANDING_MOTES.map((mote, idx) => {
        const bgColor =
          mote.tone === 'gold'
            ? isLight
              ? 'rgba(166, 118, 30, 0.55)'
              : 'rgba(240, 213, 138, 0.72)'
            : mote.tone === 'blue'
              ? isLight
                ? 'rgba(59, 111, 245, 0.45)'
                : 'rgba(147, 180, 255, 0.65)'
              : isLight
                ? 'rgba(15, 23, 42, 0.25)'
                : 'rgba(255, 255, 255, 0.6)';

        return (
          <span
            key={idx}
            className="mrf-mote-rise absolute -bottom-6 rounded-full"
            style={{
              left: mote.left,
              width: `${mote.size}px`,
              height: `${mote.size}px`,
              backgroundColor: bgColor,
              boxShadow: isLight
                ? `0 0 ${mote.size * 2.5}px ${bgColor}`
                : `0 0 ${mote.size * 3.5}px ${bgColor}`,
              animationDelay: mote.delay,
              animationDuration: mote.dur,
            }}
          />
        );
      })}
    </div>
  );
}
