export const SIGNAL_LOST_AFTER_MS = 60_000;

export type LiveTrackViewStatus = 'loading' | 'active' | 'expired' | 'not_found';

export function isSignalLost(lastSeenMs: number | null, nowMs: number): boolean {
  if (lastSeenMs === null || !Number.isFinite(lastSeenMs)) return true;
  return Math.max(0, nowMs - lastSeenMs) > SIGNAL_LOST_AFTER_MS;
}

export function formatTimeHHMM(ms: number): string {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatUpdatedAgo(
  lastSeenMs: number | null,
  nowMs: number,
  lang: 'en' | 'ur' = 'en',
): { text: string; signalLost: boolean } {
  if (lastSeenMs === null || !Number.isFinite(lastSeenMs)) {
    return {
      text: lang === 'ur' ? 'سگنل منقطع — آخری لوکیشن دستیاب نہیں' : 'Signal lost — no recent fix',
      signalLost: true,
    };
  }
  const ageMs = Math.max(0, nowMs - lastSeenMs);
  if (ageMs > SIGNAL_LOST_AFTER_MS) {
    const timeStr = formatTimeHHMM(lastSeenMs);
    return {
      text:
        lang === 'ur'
          ? `سگنل منقطع — آخری بار ${timeStr} پر دیکھا گیا`
          : `Signal lost — last seen ${timeStr}`,
      signalLost: true,
    };
  }
  const secs = Math.floor(ageMs / 1000);
  return {
    text: lang === 'ur' ? `${secs} سیکنڈ پہلے اپڈیٹ ہوا` : `Updated ${secs} s ago`,
    signalLost: false,
  };
}

export function shouldSubscribeLiveTrack(status: LiveTrackViewStatus): boolean {
  return status === 'active';
}

export function formatExpiredBanner(
  reason: 'resolved' | 'timeout',
  resolvedAtIso: string | null,
  displayName: string,
  lang: 'en' | 'ur' = 'en',
): string {
  const name = displayName.trim() || 'Rider';
  if (reason === 'resolved') {
    const timeLabel = resolvedAtIso ? formatTimeHHMM(Date.parse(resolvedAtIso)) : '';
    if (lang === 'ur') {
      return `یہ لائیو لنک ختم ہو گیا ہے۔ ${name} نے ${timeLabel} پر خود کو محفوظ مارک کر دیا ہے۔`;
    }
    return `This live link has ended. ${name} marked themselves safe${timeLabel ? ` at ${timeLabel}` : ''}.`;
  }
  if (lang === 'ur') {
    return 'یہ لائیو لنک 2 گھنٹے بعد ختم ہو گیا ہے۔';
  }
  return 'This live link has ended (expired after 2 hours).';
}

