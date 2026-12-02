/** Pure helpers for the Family Beacon page (F7.7). Unit-tested with node:test; built for the browser by build.mjs. */

export type BeaconView =
  | { status: 'active'; displayName: string; destination: { label: string; lat: number | null; lng: number | null } | null; lat: number | null; lng: number | null; battery: number | null; speedKmh: number | null; lastSeenAt: string | null }
  | { status: 'arrived'; displayName: string; arrivedAt: string; destination: { label: string } | null };

export type BeaconEnd = { reason: 'stopped' | 'timeout'; displayName: string };

export const beaconEndpoint = (supabaseUrl: string, token: string) => `${supabaseUrl}/functions/v1/beacon-track?token=${encodeURIComponent(token)}`;

/** Poll every 15 s; a family member watching does not need 10 s updates, and it saves their data. */
export const BEACON_POLL_MS = 15_000;
export const BEACON_POLL_SLOW_MS = 45_000;

/** Straight-line distance in km (haversine). It is NOT road distance and the page says so. */
export function distanceKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(bLat - aLat);
  const dLng = rad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "Stopped" under 5 km/h, otherwise the speed; unknown speed says nothing rather than guessing. */
export function movementOf(speedKmh: number | null): { moving: boolean; kmh: number } | null {
  if (speedKmh === null || !Number.isFinite(speedKmh)) return null;
  return speedKmh < 5 ? { moving: false, kmh: 0 } : { moving: true, kmh: Math.round(speedKmh) };
}

/** "3:36 PM" in the viewer's own clock */
export function clockText(iso: string): string {
  const d = new Date(iso);
  const h = d.getHours();
  return `${h % 12 === 0 ? 12 : h % 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

export const COPY = {
  en: {
    title: 'DOM · Ride beacon',
    loading: 'Loading…',
    notFound: 'This link is not valid. Check that you opened the full link from the message.',
    notConfigured: 'This page is not set up yet (missing server address).',
    offline: 'No internet. Showing the last known position; retrying…',
    sharing: (n: string) => `${n} is sharing their ride with you`,
    toward: (d: string) => `Riding to ${d}`,
    away: (km: string, d: string) => `About ${km} km from ${d} in a straight line (the road is longer)`,
    moving: (kmh: number) => `Moving · ${kmh} km/h`,
    stopped: 'Stopped',
    battery: (p: number) => `Phone battery ${p}%`,
    noPosition: 'No position received yet.',
    arrived: (n: string, d: string | null, t: string) => `${n} reached ${d ?? 'their destination'} safely at ${t} ✓`,
    endedStopped: (n: string) => `${n} stopped sharing this ride.`,
    endedTimeout: (n: string) => `${n}'s beacon has ended.`,
    openMaps: 'Open in Google Maps',
    note: 'This is a ride-sharing page, not an emergency service. If you think they need help, call them, or call 1122.',
    call1122: 'Call 1122',
  },
  ur: {
    title: 'DOM · رائیڈ بیکن',
    loading: 'لوڈ ہو رہا ہے…',
    notFound: 'یہ لنک درست نہیں۔ میسج میں سے پورا لنک کھولیں۔',
    notConfigured: 'یہ صفحہ ابھی سیٹ اپ نہیں ہوا۔',
    offline: 'انٹرنیٹ نہیں۔ آخری معلوم لوکیشن دکھائی جا رہی ہے…',
    sharing: (n: string) => `${n} اپنی رائیڈ آپ کے ساتھ شیئر کر رہے ہیں`,
    toward: (d: string) => `${d} کی طرف سفر`,
    away: (km: string, d: string) => `${d} سے سیدھی لکیر میں تقریباً ${km} کلومیٹر (سڑک کا راستہ زیادہ ہوگا)`,
    moving: (kmh: number) => `چل رہے ہیں · ${kmh} کلومیٹر فی گھنٹہ`,
    stopped: 'رکے ہوئے ہیں',
    battery: (p: number) => `فون بیٹری ${p}%`,
    noPosition: 'ابھی کوئی لوکیشن موصول نہیں ہوئی۔',
    arrived: (n: string, d: string | null, t: string) => `${n} ${t} پر ${d ?? 'اپنی منزل'} پر خیریت سے پہنچ گئے ✓`,
    endedStopped: (n: string) => `${n} نے یہ رائیڈ شیئر کرنا بند کر دیا۔`,
    endedTimeout: (n: string) => `${n} کا بیکن ختم ہو گیا۔`,
    openMaps: 'گوگل میپس میں کھولیں',
    note: 'یہ رائیڈ شیئرنگ کا صفحہ ہے، ایمرجنسی سروس نہیں۔ اگر آپ کو لگے کہ انہیں مدد چاہیے تو انہیں کال کریں یا 1122 پر کال کریں۔',
    call1122: '1122 پر کال کریں',
  },
};
