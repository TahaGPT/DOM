/**
 * Server-side environment for Edge Functions (secrets are set with `supabase secrets set`, never committed):
 *   DOM_APP_ENV          'prod' only on the production project. Anything else is a TEST backend: SMS get a
 *                        "[TEST]" prefix and never tell a contact to call real emergency services.
 *   LIVE_BASE_URL        Public origin of apps/live (e.g. https://dom-live.pages.dev). Without it, SMS fall back to
 *                        a Google Maps link and say nothing about a live page.
 *   TEST_EMERGENCY_NUMBER  Number named in TEST alerts instead of 1122 (optional).
 */
export type ServerEnv = {
  isProd: boolean;
  liveBaseUrl: string | null;
  /** Number a contact is told to call; null = leave the sentence out. */
  emergencyNumber: string | null;
  smsPrefix: string;
};

export function readServerEnv(get: (k: string) => string | undefined): ServerEnv {
  const isProd = get('DOM_APP_ENV') === 'prod';
  const base = (get('LIVE_BASE_URL') ?? '').trim().replace(/\/+$/, '');
  const testNumber = (get('TEST_EMERGENCY_NUMBER') ?? '').replace(/[\s-]/g, '');
  return {
    isProd,
    liveBaseUrl: /^https:\/\/[^\s/]+/.test(base) ? base : null,
    emergencyNumber: isProd ? '1122' : /^\+?\d{6,15}$/.test(testNumber) ? testNumber : null,
    smsPrefix: isProd ? '' : '[TEST] ',
  };
}

/** Live page URL for a token. One URL scheme shared by the app, the functions and apps/live. */
export const liveTrackUrl = (base: string, token: string) => `${base}/?t=${encodeURIComponent(token)}`;
export const rescueTagUrl = (base: string, token: string) => `${base}/rescue.html?t=${encodeURIComponent(token)}`;
export const mapsUrl = (lat: number, lng: number) => `https://maps.google.com/?q=${lat.toFixed(5)},${lng.toFixed(5)}`;
