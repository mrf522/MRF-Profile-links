import { useId } from 'react';
import type { BioBackgroundEffect } from '../types';
import { hexToRgba, type BioThemeConfig } from '../lib/bioThemes';

interface BioLiveBackgroundProps {
  effect?: BioBackgroundEffect;
  theme: BioThemeConfig;
  compact?: boolean;
  /** When true, renders a tasteful living ambient light drift even when effect === 'none'. */
  ambientFallback?: boolean;
}

const PARTICLE_SEEDS = [
  { left: '6%', size: 5, delay: '0s', dur: '10.5s', opacity: 0.55 },
  { left: '14%', size: 3, delay: '-2.8s', dur: '8.2s', opacity: 0.42 },
  { left: '22%', size: 6, delay: '-5.4s', dur: '12.5s', opacity: 0.45 },
  { left: '31%', size: 4, delay: '-1.2s', dur: '9.4s', opacity: 0.58 },
  { left: '41%', size: 3, delay: '-6.8s', dur: '11.2s', opacity: 0.38 },
  { left: '50%', size: 7, delay: '-3.5s', dur: '13.4s', opacity: 0.34 },
  { left: '59%', size: 4, delay: '-8.2s', dur: '9.8s', opacity: 0.52 },
  { left: '68%', size: 5, delay: '-2.1s', dur: '11.8s', opacity: 0.48 },
  { left: '76%', size: 3, delay: '-4.9s', dur: '8.6s', opacity: 0.55 },
  { left: '84%', size: 6, delay: '-7.3s', dur: '14.2s', opacity: 0.4 },
  { left: '92%', size: 4, delay: '-1.9s', dur: '10.1s', opacity: 0.5 },
  { left: '18%', size: 8, delay: '-9.4s', dur: '15.8s', opacity: 0.24 },
  { left: '72%', size: 8, delay: '-6.1s', dur: '16.4s', opacity: 0.22 },
  { left: '37%', size: 5, delay: '-10.5s', dur: '12.1s', opacity: 0.42 },
  { left: '88%', size: 3, delay: '-3.9s', dur: '7.9s', opacity: 0.48 },
  { left: '4%', size: 4, delay: '-7.8s', dur: '10.8s', opacity: 0.44 },
];

const STAR_SEEDS = [
  { left: '8%', top: '10%', size: 2.5, delay: '0s', dur: '3.2s' },
  { left: '18%', top: '22%', size: 2, delay: '0.8s', dur: '2.5s' },
  { left: '29%', top: '7%', size: 3, delay: '1.4s', dur: '3.8s' },
  { left: '43%', top: '18%', size: 2, delay: '0.3s', dur: '2.7s' },
  { left: '57%', top: '9%', size: 2.5, delay: '1.9s', dur: '3.4s' },
  { left: '71%', top: '20%', size: 3, delay: '0.6s', dur: '4.1s' },
  { left: '84%', top: '12%', size: 2.2, delay: '1.2s', dur: '2.9s' },
  { left: '93%', top: '29%', size: 2.8, delay: '0.4s', dur: '3.6s' },
  { left: '12%', top: '44%', size: 2.2, delay: '2.1s', dur: '3.1s' },
  { left: '27%', top: '57%', size: 2.5, delay: '1.1s', dur: '3.5s' },
  { left: '48%', top: '48%', size: 1.9, delay: '0.2s', dur: '2.6s' },
  { left: '63%', top: '54%', size: 2.4, delay: '0.5s', dur: '2.8s' },
  { left: '79%', top: '60%', size: 2.6, delay: '1.7s', dur: '3.9s' },
  { left: '91%', top: '68%', size: 2, delay: '0.9s', dur: '2.7s' },
  { left: '15%', top: '76%', size: 2.4, delay: '2.4s', dur: '3.3s' },
  { left: '38%', top: '82%', size: 2, delay: '1.5s', dur: '3.6s' },
  { left: '66%', top: '84%', size: 2.5, delay: '0.7s', dur: '3.1s' },
  { left: '87%', top: '88%', size: 2, delay: '1.8s', dur: '2.4s' },
  { left: '5%', top: '89%', size: 2.6, delay: '1.3s', dur: '3.7s' },
  { left: '52%', top: '33%', size: 2.2, delay: '2.0s', dur: '3.0s' },
];

export function BioLiveBackground({
  effect = 'none',
  theme,
  compact = false,
  ambientFallback = false,
}: BioLiveBackgroundProps) {
  const uid = useId().replace(/:/g, '');
  const accent = theme.accentBg;
  const secondary = theme.isDark ? '#38BDF8' : '#0EA5E9';
  const tertiary = theme.isDark ? '#A78BFA' : '#6366F1';
  const containerClass = 'pointer-events-none absolute inset-0 overflow-hidden';

  const resolvedEffect: BioBackgroundEffect =
    (!effect || effect === 'none') && ambientFallback ? 'aurora' : effect;

  if (!resolvedEffect || resolvedEffect === 'none') return null;

  if (resolvedEffect === 'aurora') {
    const isSubtleFallback = (!effect || effect === 'none') && ambientFallback;
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-aurora-a absolute -top-28 -start-24 rounded-full blur-3xl"
          style={{
            width: compact ? '230px' : '540px',
            height: compact ? '230px' : '540px',
            background: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? (isSubtleFallback ? 0.28 : 0.48) : isSubtleFallback ? 0.2 : 0.34
            )} 0%, transparent 68%)`,
          }}
        />
        <div
          className="bio-bg-aurora-b absolute top-[18%] -end-24 rounded-full blur-3xl"
          style={{
            width: compact ? '210px' : '480px',
            height: compact ? '210px' : '480px',
            background: `radial-gradient(circle, ${hexToRgba(
              secondary,
              theme.isDark ? (isSubtleFallback ? 0.18 : 0.34) : isSubtleFallback ? 0.13 : 0.24
            )} 0%, transparent 68%)`,
          }}
        />
        <div
          className="bio-bg-aurora-c absolute -bottom-28 start-[18%] rounded-full blur-3xl"
          style={{
            width: compact ? '240px' : '560px',
            height: compact ? '240px' : '560px',
            background: `radial-gradient(circle, ${hexToRgba(
              tertiary,
              theme.isDark ? (isSubtleFallback ? 0.18 : 0.32) : isSubtleFallback ? 0.11 : 0.2
            )} 0%, transparent 70%)`,
          }}
        />
        {!compact && (
          <div
            className="bio-bg-orbit absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border"
            style={{
              width: '760px',
              height: '760px',
              borderColor: theme.isDark ? 'rgba(255,255,255,0.04)' : 'rgba(15,23,42,0.045)',
              boxShadow: `0 0 120px -40px ${hexToRgba(accent, theme.isDark ? 0.24 : 0.12)}`,
            }}
          />
        )}
      </div>
    );
  }

  if (resolvedEffect === 'mesh_shift') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-mesh absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(125deg, ${hexToRgba(
              accent,
              theme.isDark ? 0.34 : 0.22
            )}, ${hexToRgba(secondary, theme.isDark ? 0.24 : 0.16)}, ${hexToRgba(
              tertiary,
              theme.isDark ? 0.3 : 0.18
            )}, ${hexToRgba(accent, theme.isDark ? 0.22 : 0.14)})`,
            backgroundSize: '320% 320%',
          }}
        />
        <div
          className="bio-bg-aurora-a absolute top-[10%] left-[20%] rounded-full blur-3xl"
          style={{
            width: compact ? '160px' : '380px',
            height: compact ? '160px' : '380px',
            background: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.28 : 0.2
            )} 0%, transparent 70%)`,
          }}
        />
      </div>
    );
  }

  if (resolvedEffect === 'particles') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-spotlight absolute -top-24 left-1/2 -translate-x-1/2 rounded-full blur-3xl"
          style={{
            width: compact ? '220px' : '520px',
            height: compact ? '180px' : '340px',
            background: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.22 : 0.14
            )} 0%, transparent 72%)`,
          }}
        />
        {PARTICLE_SEEDS.map((p, idx) => (
          <span
            key={idx}
            className="bio-bg-particle absolute bottom-[-24px] rounded-full"
            style={{
              left: p.left,
              width: `${compact ? Math.max(2, p.size - 1) : p.size}px`,
              height: `${compact ? Math.max(2, p.size - 1) : p.size}px`,
              backgroundColor: idx % 3 === 0 ? '#FFFFFF' : accent,
              boxShadow: `0 0 ${p.size * 3.5}px ${hexToRgba(
                idx % 3 === 0 ? '#FFFFFF' : accent,
                0.78
              )}`,
              opacity: theme.isDark ? p.opacity : p.opacity * 0.72,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>
    );
  }

  if (resolvedEffect === 'grid_pulse') {
    const lineColor = theme.isDark ? 'rgba(255,255,255,0.075)' : 'rgba(15,23,42,0.075)';
    const gridSize = compact ? '22px' : '40px';
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(${lineColor} 1px, transparent 1px), linear-gradient(90deg, ${lineColor} 1px, transparent 1px)`,
            backgroundSize: `${gridSize} ${gridSize}`,
            maskImage: 'radial-gradient(ellipse 88% 78% at 50% 35%, black 32%, transparent 100%)',
          }}
        />
        <div
          className="bio-bg-grid-beam absolute inset-x-0 h-48"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${hexToRgba(
              accent,
              theme.isDark ? 0.2 : 0.14
            )} 50%, transparent 100%)`,
          }}
        />
        <div
          className="bio-bg-grid-beam-reverse absolute inset-x-0 h-32"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${hexToRgba(
              secondary,
              theme.isDark ? 0.14 : 0.1
            )} 50%, transparent 100%)`,
          }}
        />
      </div>
    );
  }

  if (resolvedEffect === 'spotlight') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-spotlight absolute -top-28 left-1/2 -translate-x-1/2 rounded-full blur-3xl"
          style={{
            width: compact ? '260px' : '640px',
            height: compact ? '220px' : '460px',
            background: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.48 : 0.28
            )} 0%, ${hexToRgba(accent, 0.1)} 48%, transparent 72%)`,
          }}
        />
        {!compact && (
          <div
            className="bio-bg-orbit absolute -top-44 left-1/2 -translate-x-1/2 rounded-full blur-2xl opacity-50"
            style={{
              width: '500px',
              height: '500px',
              background: `conic-gradient(from 0deg, transparent 0deg, ${hexToRgba(
                accent,
                0.28
              )} 60deg, transparent 140deg, ${hexToRgba(secondary, 0.18)} 220deg, transparent 360deg)`,
            }}
          />
        )}
      </div>
    );
  }

  if (resolvedEffect === 'waves') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div className="bio-bg-wave-a absolute bottom-0 left-0 w-[200%] h-44 opacity-60">
          <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="w-full h-full block">
            <path
              d="M0,90 C150,150 350,30 600,90 C850,150 1050,30 1200,90 L1200,180 L0,180 Z"
              fill={hexToRgba(accent, theme.isDark ? 0.26 : 0.18)}
            />
          </svg>
        </div>
        <div className="bio-bg-wave-b absolute bottom-0 left-0 w-[200%] h-36 opacity-75">
          <svg viewBox="0 0 1200 160" preserveAspectRatio="none" className="w-full h-full block">
            <path
              d="M0,70 C200,10 400,130 600,70 C800,10 1000,130 1200,70 L1200,160 L0,160 Z"
              fill={hexToRgba(accent, theme.isDark ? 0.18 : 0.13)}
            />
          </svg>
        </div>
        <div className="bio-bg-wave-c absolute bottom-0 left-0 w-[200%] h-24 opacity-55">
          <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="w-full h-full block">
            <path
              d="M0,55 C240,100 420,15 600,55 C780,95 960,15 1200,55 L1200,120 L0,120 Z"
              fill={hexToRgba(secondary, theme.isDark ? 0.18 : 0.12)}
            />
          </svg>
        </div>
      </div>
    );
  }

  if (resolvedEffect === 'starfield') {
    return (
      <div className={containerClass} aria-hidden="true">
        {STAR_SEEDS.map((s, idx) => (
          <span
            key={idx}
            className="bio-bg-star absolute rounded-full"
            style={{
              left: s.left,
              top: s.top,
              width: `${compact ? Math.max(1.5, s.size) : s.size + 1}px`,
              height: `${compact ? Math.max(1.5, s.size) : s.size + 1}px`,
              backgroundColor: theme.isDark ? '#FFFFFF' : accent,
              boxShadow: `0 0 10px ${theme.isDark ? hexToRgba(accent, 0.9) : hexToRgba(accent, 0.5)}`,
              animationDelay: s.delay,
              animationDuration: s.dur,
            }}
          />
        ))}
        {!compact && (
          <>
            <span
              className="bio-bg-shooting-star absolute top-[14%] -start-24 h-[2px] w-28 rounded-full"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${
                  theme.isDark ? '#FFFFFF' : accent
                } 100%)`,
                boxShadow: `0 0 12px ${hexToRgba(accent, 0.7)}`,
              }}
            />
            <span
              className="bio-bg-shooting-star-b absolute top-[42%] -start-24 h-[1.5px] w-24 rounded-full"
              style={{
                background: `linear-gradient(90deg, transparent 0%, ${hexToRgba(
                  accent,
                  0.95
                )} 100%)`,
              }}
            />
          </>
        )}
      </div>
    );
  }

  if (resolvedEffect === 'silk_grain') {
    const grainId = `bio-grain-${uid}`;
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-silk absolute -inset-12"
          style={{
            backgroundImage: `radial-gradient(ellipse 72% 56% at 25% 20%, ${hexToRgba(
              accent,
              theme.isDark ? 0.4 : 0.28
            )} 0%, transparent 65%), radial-gradient(ellipse 66% 52% at 80% 70%, ${hexToRgba(
              tertiary,
              theme.isDark ? 0.32 : 0.22
            )} 0%, transparent 68%), radial-gradient(ellipse 62% 48% at 60% 10%, ${hexToRgba(
              secondary,
              theme.isDark ? 0.24 : 0.16
            )} 0%, transparent 65%)`,
          }}
        />
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{
            opacity: theme.isDark ? 0.2 : 0.12,
            mixBlendMode: theme.isDark ? 'screen' : 'multiply',
          }}
        >
          <filter id={grainId}>
            <feTurbulence
              type="fractalNoise"
              baseFrequency={compact ? '0.9' : '0.78'}
              numOctaves="3"
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#${grainId})`} />
        </svg>
      </div>
    );
  }

  if (resolvedEffect === 'topo_lines') {
    const patternId = `bio-topo-${uid}`;
    const strokeMain = hexToRgba(accent, theme.isDark ? 0.38 : 0.26);
    const strokeSoft = theme.isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.1)';
    const tile = compact ? 140 : 220;
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-aurora-a absolute -top-20 -end-16 rounded-full blur-3xl"
          style={{
            width: compact ? '190px' : '400px',
            height: compact ? '190px' : '400px',
            backgroundImage: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.3 : 0.18
            )} 0%, transparent 72%)`,
          }}
        />
        <svg className="bio-bg-topo absolute -inset-12 w-[calc(100%+6rem)] h-[calc(100%+6rem)]">
          <defs>
            <pattern id={patternId} width={tile} height={tile} patternUnits="userSpaceOnUse">
              <g fill="none" strokeWidth="1.25">
                <path
                  d={`M0,${tile * 0.25} Q${tile * 0.25},${tile * 0.05} ${tile * 0.5},${tile * 0.25} T${tile},${tile * 0.25}`}
                  stroke={strokeMain}
                />
                <path
                  d={`M0,${tile * 0.42} Q${tile * 0.3},${tile * 0.22} ${tile * 0.55},${tile * 0.42} T${tile},${tile * 0.42}`}
                  stroke={strokeSoft}
                />
                <path
                  d={`M0,${tile * 0.62} Q${tile * 0.2},${tile * 0.44} ${tile * 0.5},${tile * 0.62} T${tile},${tile * 0.62}`}
                  stroke={strokeMain}
                />
                <path
                  d={`M0,${tile * 0.8} Q${tile * 0.28},${tile * 0.65} ${tile * 0.52},${tile * 0.8} T${tile},${tile * 0.8}`}
                  stroke={strokeSoft}
                />
                <ellipse cx={tile * 0.72} cy={tile * 0.34} rx={tile * 0.18} ry={tile * 0.1} stroke={strokeSoft} />
                <ellipse cx={tile * 0.26} cy={tile * 0.72} rx={tile * 0.16} ry={tile * 0.09} stroke={strokeMain} />
              </g>
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#${patternId})`} />
        </svg>
      </div>
    );
  }

  if (resolvedEffect === 'carbon_weave') {
    const lineA = theme.isDark ? 'rgba(255,255,255,0.075)' : 'rgba(15,23,42,0.065)';
    const lineB = theme.isDark ? 'rgba(255,255,255,0.032)' : 'rgba(15,23,42,0.038)';
    const cell = compact ? '10px' : '16px';
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `repeating-linear-gradient(45deg, ${lineA} 0px, ${lineA} 1px, transparent 1px, transparent 6px), repeating-linear-gradient(-45deg, ${lineB} 0px, ${lineB} 1px, transparent 1px, transparent 6px)`,
            backgroundSize: `${cell} ${cell}`,
          }}
        />
        <div
          className="bio-bg-sheen absolute inset-y-[-20%] w-[58%]"
          style={{
            backgroundImage: `linear-gradient(105deg, transparent 0%, ${hexToRgba(
              accent,
              theme.isDark ? 0.24 : 0.16
            )} 48%, rgba(255,255,255,${theme.isDark ? 0.1 : 0.3}) 52%, transparent 100%)`,
          }}
        />
      </div>
    );
  }

  if (resolvedEffect === 'prism_glass') {
    const slatW = compact ? 10 : 18;
    const slatEdge = theme.isDark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.6)';
    const slatShade = theme.isDark ? 'rgba(0,0,0,0.22)' : 'rgba(15,23,42,0.05)';
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-aurora-b absolute top-[-15%] start-[-10%] rounded-full blur-2xl"
          style={{
            width: compact ? '180px' : '400px',
            height: compact ? '180px' : '400px',
            backgroundImage: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.48 : 0.36
            )} 0%, transparent 70%)`,
          }}
        />
        <div
          className="bio-bg-aurora-c absolute bottom-[-15%] end-[-10%] rounded-full blur-2xl"
          style={{
            width: compact ? '170px' : '380px',
            height: compact ? '170px' : '380px',
            backgroundImage: `radial-gradient(circle, ${hexToRgba(
              secondary,
              theme.isDark ? 0.36 : 0.26
            )} 0%, transparent 70%)`,
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `repeating-linear-gradient(90deg, ${slatEdge} 0px, transparent 2px, ${slatShade} ${slatW}px, ${slatEdge} ${slatW + 1}px)`,
            backdropFilter: 'blur(4px)',
          }}
        />
      </div>
    );
  }

  if (resolvedEffect === 'dot_matrix') {
    const dotSize = compact ? '14px' : '22px';
    const dotColor = hexToRgba(accent, theme.isDark ? 0.36 : 0.28);
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(${dotColor} ${compact ? '1px' : '1.45px'}, transparent ${compact ? '1px' : '1.45px'})`,
            backgroundSize: `${dotSize} ${dotSize}`,
            maskImage: 'radial-gradient(ellipse 90% 80% at 50% 45%, black 35%, transparent 100%)',
          }}
        />
        <div
          className="bio-bg-dot-wave absolute -inset-12"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 50%, ${hexToRgba(
              accent,
              theme.isDark ? 0.26 : 0.18
            )} 0%, transparent 55%)`,
          }}
        />
      </div>
    );
  }

  if (resolvedEffect === 'marble_veins') {
    const veinA = hexToRgba(accent, theme.isDark ? 0.32 : 0.24);
    const veinB = theme.isDark ? 'rgba(255,255,255,0.1)' : 'rgba(15,23,42,0.1)';
    const veinC = hexToRgba(tertiary, theme.isDark ? 0.26 : 0.16);
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-marble absolute -inset-16"
          style={{
            backgroundImage: `radial-gradient(ellipse 80% 40% at 20% 30%, ${veinA} 0%, transparent 60%), radial-gradient(ellipse 70% 35% at 85% 65%, ${veinC} 0%, transparent 62%)`,
          }}
        />
        <svg
          viewBox="0 0 600 800"
          preserveAspectRatio="xMidYMid slice"
          className="bio-bg-marble-svg absolute -inset-8 w-[calc(100%+4rem)] h-[calc(100%+4rem)]"
        >
          <g fill="none" strokeLinecap="round">
            <path d="M-40,120 C120,180 180,40 340,160 C460,250 520,140 650,210" stroke={veinA} strokeWidth="2.2" />
            <path d="M-20,310 C150,240 240,390 410,290 C500,240 560,340 660,310" stroke={veinB} strokeWidth="1.4" />
            <path d="M-30,490 C110,560 210,410 370,530 C490,620 550,480 650,550" stroke={veinC} strokeWidth="2" />
            <path d="M-20,660 C140,610 260,740 430,650 C520,600 570,690 660,680" stroke={veinA} strokeWidth="1.5" />
            <path d="M80,-20 C140,150 40,260 150,420 C240,560 130,670 210,820" stroke={veinB} strokeWidth="1" />
          </g>
        </svg>
      </div>
    );
  }

  return null;
}
