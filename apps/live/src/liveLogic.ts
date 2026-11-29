/** Pure helpers for the live-location page (unit-tested with node:test; bundled for the browser by build.mjs). */

/** Token from `?t=` (current links), `?token=` or the last path segment (older links). */
export function parseToken(search: string, pathname: string): string {
  const q = new URLSearchParams(search);
  const fromQuery = (q.get('t') ?? q.get('token') ?? '').trim();
  if (fromQuery) return fromQuery;
  const last = pathname.replace(/\/+$/, '').split('/').pop() ?? '';
  return /^[A-Za-z0-9_-]{16,64}$/.test(last) ? last : '';
}

export type LiveConfig = { supabaseUrl: string; publishableKey: string; appEnv: string };

export function readConfig(w: { DOM_CONFIG?: Partial<LiveConfig> }): LiveConfig | null {
  const c = w.DOM_CONFIG ?? {};
  const supabaseUrl = (c.supabaseUrl ?? '').replace(/\/+$/, '');
  // https only (plain http allowed for localhost so the page can be tested against a local stack)
  if (!/^(https:\/\/|http:\/\/(127\.0\.0\.1|localhost)(:\d+)?($|\/))/.test(supabaseUrl)) return null;
  return { supabaseUrl, publishableKey: c.publishableKey ?? '', appEnv: c.appEnv ?? 'dev' };
}

export const liveTrackEndpoint = (cfg: LiveConfig, token: string) =>
  `${cfg.supabaseUrl}/functions/v1/live-track?token=${encodeURIComponent(token)}`;

export const mapsLink = (lat: number, lng: number) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** Poll faster while the rider's position is fresh, slower once the signal is lost (saves the viewer's data). */
export const pollDelayMs = (signalLost: boolean) => (signalLost ? 30_000 : 10_000);

export type ReplyKind = 'on_my_way' | 'call_me' | 'cant_come';
export const REPLIES: ReplyKind[] = ['on_my_way', 'call_me', 'cant_come'];

export const COPY = {
  en: {
    title: 'DOM · Live location',
    loading: 'Loading live location…',
    notFound: 'This link is not valid. Check that you opened the full link from the SMS.',
    notConfigured: 'This page is not set up yet (missing server address).',
    offline: 'No internet. Showing the last known position; retrying…',
    sharing: (name: string) => `${name} is sharing their location with you`,
    callRider: (name: string) => `Call ${name}`,
    call1122: 'Call 1122',
    openMaps: 'Open in Google Maps',
    battery: (pct: number) => `Phone battery ${pct}%`,
    noPosition: 'No position received yet.',
    replyTitle: 'Let them know',
    replies: { on_my_way: 'On my way', call_me: 'Call me', cant_come: "Can't come" } as Record<ReplyKind, string>,
    replySent: 'Sent — they can see your reply.',
    replyFailed: "Couldn't send. Try again or call them.",
    test: 'TEST — not a real emergency',
  },
  ur: {
    title: 'DOM · لائیو لوکیشن',
    loading: 'لائیو لوکیشن لوڈ ہو رہی ہے…',
    notFound: 'یہ لنک درست نہیں۔ SMS میں سے پورا لنک کھولیں۔',
    notConfigured: 'یہ صفحہ ابھی سیٹ اپ نہیں ہوا۔',
    offline: 'انٹرنیٹ نہیں۔ آخری معلوم لوکیشن دکھائی جا رہی ہے…',
    sharing: (name: string) => `${name} آپ کے ساتھ اپنی لوکیشن شیئر کر رہے ہیں`,
    callRider: (name: string) => `${name} کو کال کریں`,
    call1122: '1122 پر کال کریں',
    openMaps: 'گوگل میپس میں کھولیں',
    battery: (pct: number) => `فون بیٹری ${pct}%`,
    noPosition: 'ابھی کوئی لوکیشن موصول نہیں ہوئی۔',
    replyTitle: 'انہیں بتائیں',
    replies: { on_my_way: 'آ رہا ہوں', call_me: 'مجھے کال کریں', cant_come: 'نہیں آ سکتا' } as Record<ReplyKind, string>,
    replySent: 'بھیج دیا گیا — وہ آپ کا جواب دیکھ سکتے ہیں۔',
    replyFailed: 'نہیں بھیجا جا سکا۔ دوبارہ کوشش کریں یا کال کریں۔',
    test: 'ٹیسٹ — اصل ایمرجنسی نہیں',
  },
};
