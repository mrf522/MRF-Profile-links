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

  return null;
}
