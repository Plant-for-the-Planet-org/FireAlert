/** "12 min", "3.5 h", "2.1 d". Null-safe, for durations in minutes. */
export function formatMinutes(min: number | null): string {
  if (min === null) return '-';
  const abs = Math.abs(min);
  const sign = min < 0 ? '-' : '';
  if (abs < 60) return `${sign}${Math.round(abs)} min`;
  if (abs < 60 * 48) return `${sign}${(abs / 60).toFixed(1)} h`;
  return `${sign}${(abs / 1440).toFixed(1)} d`;
}

/** Relative to a fixed reference time, so server and client render the same text. */
export function formatAgo(dateIso: string | null, nowIso: string): string {
  if (!dateIso) return 'never';
  const min = (Date.parse(nowIso) - Date.parse(dateIso)) / 60000;
  if (min < 1) return 'just now';
  return `${formatMinutes(min)} ago`;
}

export function formatCount(n: number): string {
  return new Intl.NumberFormat('en-US').format(n);
}
