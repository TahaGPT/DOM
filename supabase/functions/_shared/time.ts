/** Times shown to people in Pakistan (SMS bodies). Edge Functions run in UTC, so never use Date#getHours here. */
export const DEFAULT_TIME_ZONE = 'Asia/Karachi';

export function formatLocalTime(ms: number, timeZone = DEFAULT_TIME_ZONE): string {
  return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone }).format(new Date(ms));
}
