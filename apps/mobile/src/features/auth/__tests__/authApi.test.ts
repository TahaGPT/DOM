import { canAttemptAuth, classifyAuthError, parseRedirect } from '../authApi';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

describe('classifyAuthError', () => {
  it.each([
    [{ status: 400, code: 'otp_expired', message: 'Token has expired or is invalid' }, 'badCode'],
    [{ status: 429, code: 'over_sms_send_rate_limit', message: 'x' }, 'rateLimited'],
    [{ name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' }, 'offline'],
    [{ status: 400, code: 'phone_provider_disabled', message: 'x' }, 'notEnabled'],
    [{ status: 400, message: 'Unsupported phone provider' }, 'notEnabled'],
    [{ status: 500, message: 'boom' }, 'generic'],
    [undefined, 'generic'],
  ])('%j → %s', (err, kind) => expect(classifyAuthError(err)).toBe(kind));
});

it('reads the PKCE code or the provider error from a redirect URL', () => {
  expect(parseRedirect('dom://auth/callback?code=abc123')).toEqual({ code: 'abc123', error: undefined });
  expect(parseRedirect('exp://192.168.1.2:8081/--/auth/callback?error=access_denied&error_description=Provider+is+not+enabled')).toEqual({
    code: undefined,
    error: 'Provider is not enabled',
  });
});

describe('canAttemptAuth', () => {
  it('allows local auth when internet reachability is false but Supabase is on loopback', () => {
    expect(canAttemptAuth(false, 'local', 'http://127.0.0.1:54321')).toBe(true);
    expect(canAttemptAuth(false, 'local', 'http://localhost:54321')).toBe(true);
  });

  it('still blocks hosted auth offline and all production auth offline', () => {
    expect(canAttemptAuth(false, 'local', 'https://project.supabase.co')).toBe(false);
    expect(canAttemptAuth(false, 'prod', 'http://127.0.0.1:54321')).toBe(false);
    expect(canAttemptAuth(true, 'prod', 'https://project.supabase.co')).toBe(true);
  });
});
