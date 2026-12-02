/**
 * One place for how the DM pages show numbers and dates, so the text does not change with the browser's locale
 * (the app's text is English). Pure: the current time is passed in.
 */
const LOCALE = 'en-US';
/** A whole number or amount with thousands separators, for example 12,500. */
export function formatNumber(value: number): string {
  return value.toLocaleString(LOCALE);
}
/** A calendar date in the viewer's time zone, for example 3/14/2025. */
export function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(LOCALE);
}
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** How long ago a time was: "just now", "5 min ago", "3 h ago", "2 days ago", then a date after a week. */
export function formatAgo(ms: number, now: number): string {
  const diff = now - ms;
  if (diff < MINUTE) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} min ago`;
  if (diff < DAY) return `${Math.floor(diff / HOUR)} h ago`;
  if (diff < 7 * DAY) {
    const days = Math.floor(diff / DAY);
    return `${days} ${days === 1 ? 'day' : 'days'} ago`;
  }
  return formatDate(ms);
}
