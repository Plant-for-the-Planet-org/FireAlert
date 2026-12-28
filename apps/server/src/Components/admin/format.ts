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

// Fixed UTC formats, so server and client render the same text.
const dateTime = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'UTC',
});
const shortDay = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

export const formatDateTime = (iso: string | null): string =>
  iso ? `${dateTime.format(new Date(iso))} UTC` : 'never';

export const formatDay = (day: string): string =>
  shortDay.format(new Date(day));

const CHANNELS: Record<string, string> = {
  device: 'Push',
  email: 'Email',
  sms: 'SMS',
  whatsapp: 'WhatsApp',
  webhook: 'Webhook',
};

export const channelName = (method: string): string =>
  CHANNELS[method] ?? method;
