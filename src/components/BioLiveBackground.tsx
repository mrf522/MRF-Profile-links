import { useId } from 'react';
import type { BioBackgroundEffect } from '../types';
import { hexToRgba, type BioThemeConfig } from '../lib/bioThemes';

interface BioLiveBackgroundProps {
  effect?: BioBackgroundEffect;
  theme: BioThemeConfig;
  compact?: boolean;
}

const PARTICLE_SEEDS = [
  { left: '8%', size: 5, delay: '0s', dur: '11s', opacity: 0.45 },
  { left: '19%', size: 3, delay: '-3s', dur: '9s', opacity: 0.35 },
  { left: '31%', size: 6, delay: '-6s', dur: '13s', opacity: 0.38 },
  { left: '44%', size: 4, delay: '-1.5s', dur: '10s', opacity: 0.5 },
  { left: '57%', size: 5, delay: '-5s', dur: '12s', opacity: 0.42 },
  { left: '68%', size: 3, delay: '-2.5s', dur: '8.5s', opacity: 0.46 },
  { left: '79%', size: 6, delay: '-7.5s', dur: '14s', opacity: 0.35 },
  { left: '91%', size: 4, delay: '-4s', dur: '10.5s', opacity: 0.44 },
  { left: '14%', size: 4, delay: '-8s', dur: '12.5s', opacity: 0.3 },
  { left: '63%', size: 7, delay: '-9s', dur: '15s', opacity: 0.28 },
];

const STAR_SEEDS = [
  { left: '10%', top: '12%', size: 2.5, delay: '0s', dur: '3.2s' },
  { left: '24%', top: '28%', size: 2, delay: '0.8s', dur: '2.7s' },
  { left: '38%', top: '9%', size: 3, delay: '1.4s', dur: '3.8s' },
  { left: '54%', top: '22%', size: 2, delay: '0.3s', dur: '2.9s' },
  { left: '72%', top: '11%', size: 2.5, delay: '1.9s', dur: '3.4s' },
  { left: '86%', top: '25%', size: 3, delay: '0.6s', dur: '4.1s' },
  { left: '16%', top: '52%', size: 2, delay: '2.1s', dur: '3.1s' },
  { left: '33%', top: '67%', size: 2.5, delay: '1.1s', dur: '3.5s' },
  { left: '62%', top: '58%', size: 2, delay: '0.4s', dur: '2.8s' },
  { left: '82%', top: '64%', size: 2.5, delay: '1.7s', dur: '3.9s' },
  { left: '47%', top: '82%', size: 2, delay: '2.4s', dur: '3.3s' },
  { left: '90%', top: '86%', size: 2, delay: '0.9s', dur: '2.6s' },
  { left: '8%', top: '84%', size: 2.5, delay: '1.5s', dur: '3.6s' },
  { left: '28%', top: '42%', size: 1.8, delay: '0.2s', dur: '2.5s' },
];

export function BioLiveBackground({ effect = 'none', theme, compact = false }: BioLiveBackgroundProps) {
  const uid = useId().replace(/:/g, '');
  if (!effect || effect === 'none') return null;

  const accent = theme.accentBg;
  const secondary = theme.isDark ? '#38BDF8' : '#0EA5E9';
  const tertiary = theme.isDark ? '#A78BFA' : '#6366F1';
  const containerClass = 'pointer-events-none absolute inset-0 overflow-hidden';

  if (effect === 'aurora') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-aurora-a absolute -top-24 -start-24 rounded-full blur-3xl"
          style={{
            width: compact ? '220px' : '420px',
            height: compact ? '220px' : '420px',
            background: `radial-gradient(circle, ${hexToRgba(accent, theme.isDark ? 0.42 : 0.28)} 0%, transparent 70%)`,
          }}
        />
        <div
          className="bio-bg-aurora-b absolute top-1/4 -end-20 rounded-full blur-3xl"
          style={{
            width: compact ? '200px' : '380px',
            height: compact ? '200px' : '380px',
            background: `radial-gradient(circle, ${hexToRgba(secondary, theme.isDark ? 0.28 : 0.22)} 0%, transparent 70%)`,
          }}
        />
        <div
          className="bio-bg-aurora-c absolute -bottom-24 start-1/4 rounded-full blur-3xl"
          style={{
            width: compact ? '240px' : '460px',
            height: compact ? '240px' : '460px',
            background: `radial-gradient(circle, ${hexToRgba(tertiary, theme.isDark ? 0.24 : 0.16)} 0%, transparent 72%)`,
          }}
        />
      </div>
    );
  }

  if (effect === 'mesh_shift') {
    return (
      <div
        className={`${containerClass} bio-bg-mesh`}
        aria-hidden="true"
        style={{
          backgroundImage: `linear-gradient(125deg, ${hexToRgba(accent, theme.isDark ? 0.28 : 0.18)}, ${hexToRgba(
            secondary,
            theme.isDark ? 0.2 : 0.14
          )}, ${hexToRgba(tertiary, theme.isDark ? 0.26 : 0.16)}, ${hexToRgba(
            accent,
            theme.isDark ? 0.18 : 0.12
          )})`,
          backgroundSize: '300% 300%',
        }}
      />
    );
  }

  if (effect === 'particles') {
    return (
      <div className={containerClass} aria-hidden="true">
        {PARTICLE_SEEDS.map((p, idx) => (
          <span
            key={idx}
            className="bio-bg-particle absolute bottom-[-20px] rounded-full"
            style={{
              left: p.left,
              width: `${compact ? Math.max(2, p.size - 1) : p.size}px`,
              height: `${compact ? Math.max(2, p.size - 1) : p.size}px`,
              backgroundColor: accent,
              boxShadow: `0 0 ${p.size * 3}px ${hexToRgba(accent, 0.7)}`,
              opacity: theme.isDark ? p.opacity : p.opacity * 0.7,
              animationDelay: p.delay,
              animationDuration: p.dur,
            }}
          />
        ))}
      </div>
    );
  }

  if (effect === 'grid_pulse') {
    const lineColor = theme.isDark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.065)';
    const gridSize = compact ? '22px' : '38px';
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `linear-gradient(${lineColor} 1px, transparent 1px), linear-gradient(90deg, ${lineColor} 1px, transparent 1px)`,
            backgroundSize: `${gridSize} ${gridSize}`,
            maskImage: 'radial-gradient(ellipse 85% 75% at 50% 35%, black 30%, transparent 100%)',
          }}
        />
        <div
          className="bio-bg-grid-beam absolute inset-x-0 h-44"
          style={{
            background: `linear-gradient(180deg, transparent 0%, ${hexToRgba(
              accent,
              theme.isDark ? 0.16 : 0.12
            )} 50%, transparent 100%)`,
          }}
        />
      </div>
    );
  }

  if (effect === 'spotlight') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-spotlight absolute -top-28 left-1/2 -translate-x-1/2 rounded-full blur-3xl"
          style={{
            width: compact ? '260px' : '560px',
            height: compact ? '220px' : '420px',
            background: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.42 : 0.25
            )} 0%, ${hexToRgba(accent, 0.08)} 45%, transparent 72%)`,
          }}
        />
      </div>
    );
  }

  if (effect === 'waves') {
    return (
      <div className={containerClass} aria-hidden="true">
        <div className="bio-bg-wave-a absolute bottom-0 left-0 w-[200%] h-40 opacity-55">
          <svg viewBox="0 0 1200 180" preserveAspectRatio="none" className="w-full h-full block">
            <path
              d="M0,90 C150,150 350,30 600,90 C850,150 1050,30 1200,90 L1200,180 L0,180 Z"
              fill={hexToRgba(accent, theme.isDark ? 0.24 : 0.16)}
            />
          </svg>
        </div>
        <div className="bio-bg-wave-b absolute bottom-0 left-0 w-[200%] h-32 opacity-70">
          <svg viewBox="0 0 1200 160" preserveAspectRatio="none" className="w-full h-full block">
            <path
              d="M0,70 C200,10 400,130 600,70 C800,10 1000,130 1200,70 L1200,160 L0,160 Z"
              fill={hexToRgba(accent, theme.isDark ? 0.16 : 0.11)}
            />
          </svg>
        </div>
      </div>
    );
  }

  if (effect === 'starfield') {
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
              boxShadow: `0 0 8px ${theme.isDark ? hexToRgba(accent, 0.85) : hexToRgba(accent, 0.45)}`,
              animationDelay: s.delay,
              animationDuration: s.dur,
            }}
          />
        ))}
      </div>
    );
  }

  if (effect === 'silk_grain') {
    const grainId = `bio-grain-${uid}`;
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-silk absolute -inset-12"
          style={{
            backgroundImage: `radial-gradient(ellipse 70% 55% at 25% 20%, ${hexToRgba(
              accent,
              theme.isDark ? 0.36 : 0.24
            )} 0%, transparent 65%), radial-gradient(ellipse 65% 50% at 80% 70%, ${hexToRgba(
              tertiary,
              theme.isDark ? 0.28 : 0.18
            )} 0%, transparent 68%), radial-gradient(ellipse 60% 45% at 60% 10%, ${hexToRgba(
              secondary,
              theme.isDark ? 0.2 : 0.14
            )} 0%, transparent 65%)`,
          }}
        />
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          style={{ opacity: theme.isDark ? 0.22 : 0.14, mixBlendMode: theme.isDark ? 'screen' : 'multiply' }}
        >
          <filter id={grainId}>
            <feTurbulence type="fractalNoise" baseFrequency={compact ? '0.9' : '0.78'} numOctaves="3" stitchTiles="stitch" />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter={`url(#${grainId})`} />
        </svg>
      </div>
    );
  }

  if (effect === 'topo_lines') {
    const patternId = `bio-topo-${uid}`;
    const strokeMain = hexToRgba(accent, theme.isDark ? 0.34 : 0.24);
    const strokeSoft = theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)';
    const tile = compact ? 140 : 220;
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-aurora-a absolute -top-20 -end-16 rounded-full blur-3xl"
          style={{
            width: compact ? '190px' : '360px',
            height: compact ? '190px' : '360px',
            backgroundImage: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.26 : 0.16
            )} 0%, transparent 72%)`,
          }}
        />
        <svg className="bio-bg-topo absolute -inset-12 w-[calc(100%+6rem)] h-[calc(100%+6rem)]">
          <defs>
            <pattern id={patternId} width={tile} height={tile} patternUnits="userSpaceOnUse">
              <g fill="none" strokeWidth="1.2">
                <path d={`M0,${tile * 0.25} Q${tile * 0.25},${tile * 0.05} ${tile * 0.5},${tile * 0.25} T${tile},${tile * 0.25}`} stroke={strokeMain} />
                <path d={`M0,${tile * 0.42} Q${tile * 0.3},${tile * 0.22} ${tile * 0.55},${tile * 0.42} T${tile},${tile * 0.42}`} stroke={strokeSoft} />
                <path d={`M0,${tile * 0.62} Q${tile * 0.2},${tile * 0.44} ${tile * 0.5},${tile * 0.62} T${tile},${tile * 0.62}`} stroke={strokeMain} />
                <path d={`M0,${tile * 0.8} Q${tile * 0.28},${tile * 0.65} ${tile * 0.52},${tile * 0.8} T${tile},${tile * 0.8}`} stroke={strokeSoft} />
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

  if (effect === 'carbon_weave') {
    const lineA = theme.isDark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.06)';
    const lineB = theme.isDark ? 'rgba(255,255,255,0.03)' : 'rgba(15,23,42,0.035)';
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
          className="bio-bg-sheen absolute inset-y-[-20%] w-[55%]"
          style={{
            backgroundImage: `linear-gradient(105deg, transparent 0%, ${hexToRgba(
              accent,
              theme.isDark ? 0.2 : 0.14
            )} 48%, rgba(255,255,255,${theme.isDark ? 0.08 : 0.28}) 52%, transparent 100%)`,
          }}
        />
      </div>
    );
  }

  if (effect === 'prism_glass') {
    const slatW = compact ? 10 : 18;
    const slatEdge = theme.isDark ? 'rgba(255,255,255,0.08)' : 'rgba(255,255,255,0.55)';
    const slatShade = theme.isDark ? 'rgba(0,0,0,0.22)' : 'rgba(15,23,42,0.05)';
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="bio-bg-aurora-b absolute top-[-15%] start-[-10%] rounded-full blur-2xl"
          style={{
            width: compact ? '180px' : '360px',
            height: compact ? '180px' : '360px',
            backgroundImage: `radial-gradient(circle, ${hexToRgba(
              accent,
              theme.isDark ? 0.45 : 0.34
            )} 0%, transparent 70%)`,
          }}
        />
        <div
          className="bio-bg-aurora-c absolute bottom-[-15%] end-[-10%] rounded-full blur-2xl"
          style={{
            width: compact ? '170px' : '340px',
            height: compact ? '170px' : '340px',
            backgroundImage: `radial-gradient(circle, ${hexToRgba(
              secondary,
              theme.isDark ? 0.34 : 0.24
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

  if (effect === 'dot_matrix') {
    const dotSize = compact ? '14px' : '22px';
    const dotColor = hexToRgba(accent, theme.isDark ? 0.32 : 0.26);
    return (
      <div className={containerClass} aria-hidden="true">
        <div
          className="absolute inset-0"
          style={{
            backgroundImage: `radial-gradient(${dotColor} ${compact ? '1px' : '1.4px'}, transparent ${compact ? '1px' : '1.4px'})`,
            backgroundSize: `${dotSize} ${dotSize}`,
            maskImage: 'radial-gradient(ellipse 90% 80% at 50% 45%, black 35%, transparent 100%)',
          }}
        />
        <div
          className="bio-bg-dot-wave absolute -inset-12"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 50%, ${hexToRgba(
              accent,
              theme.isDark ? 0.22 : 0.16
            )} 0%, transparent 55%)`,
          }}
        />
      </div>
    );
  }

  if (effect === 'marble_veins') {
    const veinA = hexToRgba(accent, theme.isDark ? 0.28 : 0.22);
    const veinB = theme.isDark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.09)';
    const veinC = hexToRgba(tertiary, theme.isDark ? 0.22 : 0.14);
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
