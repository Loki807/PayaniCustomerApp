/** Formatting in Sri Lanka time (Asia/Colombo) and rupees, whatever the phone's own time zone is. */
export const timeZone = 'Asia/Colombo';

const localeFor: Record<string, string> = { en: 'en-LK', ta: 'ta-LK', si: 'si-LK' };

function locale(language: string): string {
  return localeFor[language] ?? 'en-LK';
}

export function formatMoney(amount: number, language: string, currency = 'LKR'): string {
  const number = new Intl.NumberFormat(locale(language), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
  return `${currency === 'LKR' ? 'Rs.' : currency} ${number}`;
}

export function formatTime(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: language === 'en',
  }).format(new Date(iso));
}

export function formatDate(iso: string, language: string): string {
  return new Intl.DateTimeFormat(locale(language), {
    timeZone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(new Date(iso));
}

export function formatDateTime(iso: string, language: string): string {
  return `${formatDate(iso, language)}, ${formatTime(iso, language)}`;
}

/** "8h 30m" style duration; the unit letters come from the caller's translations. */
export function splitDuration(minutes: number): { hours: number; minutes: number } {
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

/** Today's date in Sri Lanka as yyyy-MM-dd, the format the search API takes. */
export function colomboToday(now = new Date()): string {
  return toIsoDate(now);
}

/** Sri Lanka keeps UTC+05:30 all year (no daylight saving), so plain arithmetic gives its calendar date and hour. */
const colomboOffsetMs = 330 * 60_000;

export function toIsoDate(date: Date): string {
  return new Date(date.getTime() + colomboOffsetMs).toISOString().slice(0, 10);
}

/** Adds whole days to a yyyy-MM-dd date. */
export function addDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/** A yyyy-MM-dd date shown as "Tue 9 Dec" (noon UTC keeps the day the same in Colombo). */
export function formatIsoDate(isoDate: string, language: string): string {
  return formatDate(`${isoDate}T12:00:00Z`, language);
}

/** mm:ss for the seat hold countdown. */
export function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

/** Hour of departure in Sri Lanka (0-23), used by the time-of-day filter. */
export function colomboHour(iso: string): number {
  return new Date(Date.parse(iso) + colomboOffsetMs).getUTCHours();
}
