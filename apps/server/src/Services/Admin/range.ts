/** Time ranges offered by the dashboard, in days. */
export const RANGES = [7, 30, 90] as const;
export type Range = (typeof RANGES)[number];

export function parseRange(value: unknown): Range {
  const n = Number(value);
  return RANGES.find(r => r === n) ?? 30;
}

const DAY_MS = 86_400_000;

export const hoursAgo = (hours: number) =>
  new Date(Date.now() - hours * 3_600_000);

/** Start of the first UTC day of a range that ends today. */
export function rangeStart(days: number): Date {
  const today = Math.floor(Date.now() / DAY_MS) * DAY_MS;
  return new Date(today - (days - 1) * DAY_MS);
}

export interface DayPoint {
  day: string; // YYYY-MM-DD, UTC
  values: number[];
}

/** One point per day, so days without rows show as gaps and not as missing. */
export function fillDays(
  days: number,
  series: number,
  rows: {day: Date; series: number; count: bigint | number}[],
): DayPoint[] {
  const start = rangeStart(days).getTime();
  const points: DayPoint[] = Array.from({length: days}, (_, i) => ({
    day: new Date(start + i * DAY_MS).toISOString().slice(0, 10),
    values: Array<number>(series).fill(0),
  }));
  const byDay = new Map(points.map(p => [p.day, p]));
  for (const row of rows) {
    const point = byDay.get(row.day.toISOString().slice(0, 10));
    if (point) point.values[row.series] = Number(row.count);
  }
  return points;
}
