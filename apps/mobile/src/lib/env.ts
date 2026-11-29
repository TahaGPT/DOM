/**
 * Environment + the emergency-number guard (F1.1, safety-critical).
 *
 * THE ONLY PLACE EMERGENCY NUMBERS COME FROM. Every non-production build (local, dev, study) resolves every
 * emergency number to TEST_EMERGENCY_NUMBER — a team member's phone — so testing can never dial Rescue 1122
 * or Motorway Police. An unknown or missing APP_ENV is treated as `local` (non-production), never as prod.
 * Enforced by src/lib/__tests__/env.test.ts and, later, the release check (F8.4).
 */

export type AppEnv = 'local' | 'dev' | 'study' | 'prod';

export function parseAppEnv(value: string | undefined | null): AppEnv {
  return value === 'dev' || value === 'study' || value === 'prod' ? value : 'local';
}

// Dot access only: Expo inlines `process.env.EXPO_PUBLIC_*` at build time (bracket access is not inlined).
export const APP_ENV: AppEnv = parseAppEnv(process.env.EXPO_PUBLIC_APP_ENV);
export const IS_PROD = APP_ENV === 'prod';

export const config = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? '',
  // Supabase's newer publishable key (sb_publishable_…). EXPO_PUBLIC_SUPABASE_KEY and the legacy anon JWT are
  // accepted as fallbacks so an existing .env.local keeps working.
  supabaseKey:
    process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.EXPO_PUBLIC_SUPABASE_KEY || process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || '',
  sentryDsn: process.env.EXPO_PUBLIC_SENTRY_DSN ?? '',
  posthogKey: process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '',
  posthogHost: process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://eu.i.posthog.com',
  maptilerKey: process.env.EXPO_PUBLIC_MAPTILER_KEY ?? '',
  /**
   * Public origin of the live-location / rescue-tag web pages (apps/live), e.g. https://dom-live.pages.dev.
   * Must match the Edge Functions' LIVE_BASE_URL secret. Empty → the app shows no live link (never a dead one).
   */
  liveBaseUrl: (process.env.EXPO_PUBLIC_LIVE_BASE_URL ?? '').trim().replace(/\/+$/, ''),
} as const;

/** Live page for an SOS token (same URL scheme as supabase/functions/_shared/env.ts). */
export const liveTrackUrl = (token: string) => (config.liveBaseUrl ? `${config.liveBaseUrl}/?t=${encodeURIComponent(token)}` : null);
/** Public rescue-tag page for a tag token. */
export const rescueTagUrl = (token: string) => (config.liveBaseUrl ? `${config.liveBaseUrl}/rescue.html?t=${encodeURIComponent(token)}` : null);

/** Configured per developer / study device. `null` means "not configured" → callers must not dial anything. */
export const TEST_EMERGENCY_NUMBER: string | null = normalizeTestNumber(process.env.EXPO_PUBLIC_TEST_EMERGENCY_NUMBER);

function normalizeTestNumber(v: string | undefined): string | null {
  const s = (v ?? '').replace(/[\s-]/g, '');
  return /^\+?\d{6,15}$/.test(s) ? s : null;
}

export type EmergencyService = 'rescue' | 'motorway' | 'ambulance_edhi' | 'police';
export type Region = 'PK';

/** Production numbers. Only ever returned when env === 'prod'. */
const PROD_NUMBERS: Record<Region, Record<EmergencyService, string>> = {
  PK: { rescue: '1122', motorway: '130', ambulance_edhi: '115', police: '15' },
};

export type EmergencyNumber = {
  number: string | null;
  /** true when this is the test stand-in, so the UI can say "TEST NUMBER" */
  isTest: boolean;
  service: EmergencyService;
};

/**
 * Resolve the number to call. `env` defaults to the build's APP_ENV; it is a parameter only so tests can prove
 * both branches. `testNumber` likewise defaults to the configured value.
 */
export function emergencyNumber(
  service: EmergencyService = 'rescue',
  region: Region = 'PK',
  env: AppEnv = APP_ENV,
  testNumber: string | null = TEST_EMERGENCY_NUMBER,
): EmergencyNumber {
  if (env !== 'prod') return { number: testNumber, isTest: true, service };
  return { number: PROD_NUMBERS[region][service], isTest: false, service };
}
