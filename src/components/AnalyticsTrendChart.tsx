import React, { useMemo, useState } from 'react';
import { Clock, Download } from 'lucide-react';
import type { AnalyticsRange, LocaleCode, PeakHourPoint } from '../types';

export interface TrendSeriesConfig {
  key: string;
  label: string;
  color: string;
}

interface AnalyticsTrendChartProps {
  locale: LocaleCode;
  range: AnalyticsRange;
  onRangeChange: (range: AnalyticsRange) => void;
  title: string;
  subtitle?: string;
  points: Array<Record<string, string | number>>;
  series: TrendSeriesConfig[];
  peakHours?: PeakHourPoint[];
  onExportCsv: () => void;
  loading?: boolean;
}

const RANGE_OPTIONS: Array<{ value: AnalyticsRange; labelAr: string; labelEn: string }> = [
  { value: '7d', labelAr: '7 أيام', labelEn: '7D' },
  { value: '30d', labelAr: '30 يوماً', labelEn: '30D' },
  { value: '90d', labelAr: '90 يوماً', labelEn: '90D' },
  { value: 'all', labelAr: 'الكل', labelEn: 'All' },
];

export const AnalyticsTrendChart: React.FC<AnalyticsTrendChartProps> = ({
  locale,
  range,
  onRangeChange,
  title,
  subtitle,
  points,
  series,
  peakHours = [],
  onExportCsv,
  loading = false,
}) => {
  const isAr = locale === 'ar';
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const chartStats = useMemo(() => {
    let maxTotal = 0;
    for (const pt of points) {
      let sum = 0;
      for (const s of series) {
        sum += Number(pt[s.key] || 0);
      }
      if (sum > maxTotal) maxTotal = sum;
    }
    return {
      maxTotal: Math.max(1, maxTotal),
      hasAnyData: maxTotal > 0,
    };
  }, [points, series]);

  const peakInfo = useMemo(() => {
    if (!peakHours.length) return null;
    let best = peakHours[0];
    let maxCount = 0;
    for (const h of peakHours) {
      if (h.count > maxCount) {
        maxCount = h.count;
        best = h;
      }
    }
    if (maxCount === 0) return null;
    return { hour: best.hour, count: maxCount, maxCount };
  }, [peakHours]);

  const svgWidth = 760;
  const svgHeight = 200;
  const padLeft = 34;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;
  const plotW = svgWidth - padLeft - padRight;
  const plotH = svgHeight - padTop - padBottom;

  const slotW = points.length > 0 ? plotW / points.length : plotW;
  const barW = Math.max(4, Math.min(26, slotW * 0.62));

  const formatShortDate = (isoDay: string) => {
    const parts = isoDay.split('-');
    if (parts.length !== 3) return isoDay;
    return `${parts[1]}/${parts[2]}`;
  };

  const labelStep = points.length <= 10 ? 1 : points.length <= 31 ? 5 : Math.ceil(points.length / 7);
  const hoveredPoint = hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;

  const gridTicks = [0, 0.5, 1].map((ratio) => {
    const val = Math.round(chartStats.maxTotal * ratio);
    const y = padTop + plotH - plotH * ratio;
    return { val, y };
  });

  return (
    <div className="bg-white border border-[#DFDCD2] rounded-xl p-5 space-y-5">
      {/* Header + Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h4 className="text-sm font-bold text-[#0F172A]">{title}</h4>
          {subtitle ? <p className="text-xs text-[#64748B] mt-0.5">{subtitle}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-lg border border-[#DFDCD2] bg-[#F8F7F4] p-0.5"
            role="group"
            aria-label={isAr ? 'الفترة الزمنية' : 'Date range'}
          >
            {RANGE_OPTIONS.map((opt) => {
              const active = range === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onRangeChange(opt.value)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white shadow-xs'
                      : 'text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {isAr ? opt.labelAr : opt.labelEn}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DFDCD2] bg-white hover:bg-[#F8F7F4] text-xs font-semibold text-[#0F172A] whitespace-nowrap shrink-0 cursor-pointer transition"
          >
            <Download className="w-3.5 h-3.5" />
            {isAr ? 'تصدير CSV' : 'Export CSV'}
          </button>
        </div>
      </div>

      {/* Legend & Live Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs min-h-[22px]">
        <div className="flex flex-wrap items-center gap-4">
          {series.map((s) => (
            <div key={s.key} className="inline-flex items-center gap-1.5 text-[#475569]">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: s.color }}
              />
              <span className="font-medium">{s.label}</span>
            </div>
          ))}
        </div>
        {hoveredPoint ? (
          <div className="inline-flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums text-[#0F172A] bg-[#F8F7F4] px-2.5 py-1 rounded-md border border-[#E2DFD7]">
            <span className="font-semibold">{String(hoveredPoint.date || '')}</span>
            {series.map((s) => (
              <span key={s.key} className="inline-flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs" style={{ backgroundColor: s.color }} />
                {s.label}: {Number(hoveredPoint[s.key] || 0)}
              </span>
            ))}
          </div>
        ) : null}
      </div>

      {/* Stacked Daily Trend SVG Chart */}
      <div className="w-full overflow-x-auto" dir="ltr">
        {loading ? (
          <div className="h-[200px] flex items-center justify-center text-xs text-[#64748B]">
            {isAr ? 'جاري تحديث المخطط...' : 'Updating trend chart...'}
          </div>
        ) : points.length === 0 ? (
          <div className="h-[200px] flex items-center justify-center text-xs text-[#64748B]">
            {isAr ? 'لا توجد بيانات زمنية بعد' : 'No time-series data yet'}
          </div>
        ) : (
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full min-w-[460px] h-[200px] block"
            role="img"
            aria-label={title}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {gridTicks.map((tick, idx) => (
              <g key={idx}>
                <line
                  x1={padLeft}
                  y1={tick.y}
                  x2={svgWidth - padRight}
                  y2={tick.y}
                  stroke="#2C2E33"
                  strokeDasharray={idx === 0 ? undefined : '3 3'}
                />
                <text
                  x={padLeft - 6}
                  y={tick.y + 3.5}
                  textAnchor="end"
                  fontSize="10"
                  fill="#848EA3"
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {tick.val}
                </text>
              </g>
            ))}

            {points.map((pt, i) => {
              const cx = padLeft + i * slotW + slotW / 2;
              const x = cx - barW / 2;
              let cursorY = padTop + plotH;
              const isHovered = hoveredIdx === i;

              return (
                <g
                  key={String(pt.date || i)}
                  onMouseEnter={() => setHoveredIdx(i)}
                  className="cursor-pointer"
                >
                  <rect
                    x={padLeft + i * slotW}
                    y={padTop}
                    width={slotW}
                    height={plotH}
                    fill={isHovered ? 'rgba(255,255,255,0.04)' : 'transparent'}
                  />
                  {series.map((s) => {
                    const val = Number(pt[s.key] || 0);
                    if (val <= 0) return null;
                    const h = Math.max(2, (val / chartStats.maxTotal) * plotH);
                    cursorY -= h;
                    return (
                      <rect
                        key={s.key}
                        x={x}
                        y={cursorY}
                        width={barW}
                        height={h}
                        rx="2"
                        fill={s.color}
                        opacity={hoveredIdx === null || isHovered ? 0.94 : 0.45}
                      />
                    );
                  })}
                  {i % labelStep === 0 || i === points.length - 1 ? (
                    <text
                      x={cx}
                      y={svgHeight - 8}
                      textAnchor="middle"
                      fontSize="10"
                      fill="#848EA3"
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {formatShortDate(String(pt.date || ''))}
                    </text>
                  ) : null}
                </g>
              );
            })}

            {!chartStats.hasAnyData ? (
              <text
                x={padLeft + plotW / 2}
                y={padTop + plotH / 2}
                textAnchor="middle"
                fontSize="12"
                fill="#848EA3"
              >
                {isAr ? 'لا توجد زيارات أو مسحات في هذه الفترة' : 'No activity recorded in this period'}
              </text>
            ) : null}
          </svg>
        )}
      </div>

      {/* Peak Hours Mini-Histogram */}
      {peakHours.length === 24 ? (
        <div className="pt-4 border-t border-[#2C2E33] space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E6EBF2]">
              <Clock className="w-3.5 h-3.5 text-[#D9AE57]" />
              {isAr ? 'ساعات الذروة (بتوقيت UTC)' : 'Peak Activity Hours (UTC)'}
            </span>
            {peakInfo ? (
              <span className="text-[11px] font-mono tabular-nums text-[#848EA3]">
                {isAr
                  ? `الذروة: ${String(peakInfo.hour).padStart(2, '0')}:00 (${peakInfo.count})`
                  : `Peak: ${String(peakInfo.hour).padStart(2, '0')}:00 (${peakInfo.count})`}
              </span>
            ) : null}
          </div>
          <div className="grid grid-cols-24 gap-1 items-end h-12" dir="ltr">
            {peakHours.map((h) => {
              const ratio = peakInfo ? h.count / peakInfo.maxCount : 0;
              const barHeightPx = h.count > 0 ? Math.max(6, Math.round(ratio * 42)) : 3;
              const isPeak = Boolean(peakInfo && h.hour === peakInfo.hour && h.count > 0);
              return (
                <div
                  key={h.hour}
                  title={`${String(h.hour).padStart(2, '0')}:00 UTC · ${h.count}`}
                  className="flex flex-col items-center justify-end h-full"
                >
                  <div
                    className="w-full rounded-t-xs transition-all"
                    style={{
                      height: `${barHeightPx}px`,
                      backgroundColor: isPeak ? '#D9AE57' : h.count > 0 ? '#38A8FF' : '#2A3038',
                    }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex justify-between text-[10px] font-mono tabular-nums text-[#94A3B8]" dir="ltr">
            <span>00:00</span>
            <span>06:00</span>
            <span>12:00</span>
            <span>18:00</span>
            <span>23:00</span>
          </div>
        </div>
      ) : null}
    </div>
  );
};
