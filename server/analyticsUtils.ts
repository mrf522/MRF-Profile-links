export type AnalyticsRange = '7d' | '30d' | '90d' | 'all';

export function parseAnalyticsRange(raw: unknown): AnalyticsRange {
  if (raw === '7d' || raw === '30d' || raw === '90d' || raw === 'all') {
    return raw;
  }
  return '30d';
}

export function getRangeCutoffIso(range: AnalyticsRange, nowMs: number = Date.now()): string | null {
  if (range === 'all') return null;
  const days = range === '7d' ? 7 : range === '30d' ? 30 : 90;
  const utcMidnight = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate()
  );
  const startMs = utcMidnight - (days - 1) * 24 * 60 * 60 * 1000;
  return new Date(startMs).toISOString();
}

export function toUtcDayKey(isoString: string): string {
  const ms = Date.parse(isoString);
  if (!Number.isFinite(ms)) {
    return new Date().toISOString().slice(0, 10);
  }
  return new Date(ms).toISOString().slice(0, 10);
}

export function buildUtcDayKeys(
  range: AnalyticsRange,
  earliestIso: string | null,
  nowMs: number = Date.now()
): string[] {
  const todayUtc = new Date(nowMs);
  const endMidnight = Date.UTC(
    todayUtc.getUTCFullYear(),
    todayUtc.getUTCMonth(),
    todayUtc.getUTCDate()
  );

  let days: number;
  if (range === '7d') days = 7;
  else if (range === '30d') days = 30;
  else if (range === '90d') days = 90;
  else {
    if (!earliestIso) {
      days = 14;
    } else {
      const earliestMs = Date.parse(earliestIso);
      if (!Number.isFinite(earliestMs)) {
        days = 14;
      } else {
        const earliestDate = new Date(earliestMs);
        const startMidnight = Date.UTC(
          earliestDate.getUTCFullYear(),
          earliestDate.getUTCMonth(),
          earliestDate.getUTCDate()
        );
        const span = Math.floor((endMidnight - startMidnight) / (24 * 60 * 60 * 1000)) + 1;
        days = Math.min(180, Math.max(7, span));
      }
    }
  }

  const keys: string[] = [];
  for (let i = days - 1; i >= 0; i -= 1) {
    const dayMs = endMidnight - i * 24 * 60 * 60 * 1000;
    keys.push(new Date(dayMs).toISOString().slice(0, 10));
  }
  return keys;
}

export function buildPeakHours(isoTimestamps: string[]): Array<{ hour: number; count: number }> {
  const counts = new Array<number>(24).fill(0);
  for (const iso of isoTimestamps) {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) continue;
    const h = new Date(ms).getUTCHours();
    if (h >= 0 && h < 24) {
      counts[h] += 1;
    }
  }
  return counts.map((count, hour) => ({ hour, count }));
}
