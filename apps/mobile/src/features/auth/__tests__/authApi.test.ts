import { classifyAuthError, parseRedirect } from '../authApi';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

describe('classifyAuthError', () => {
  it.each([
    [{ status: 400, code: 'otp_expired', message: 'Token has expired or is invalid' }, 'badCode'],
    [{ status: 429, code: 'over_sms_send_rate_limit', message: 'x' }, 'rateLimited'],
    [{ name: 'AuthRetryableFetchError', status: 0, message: 'Network request failed' }, 'offline'],
    [{ status: 400, code: 'phone_provider_disabled', message: 'x' }, 'notEnabled'],
    [{ status: 400, message: 'Unsupported phone provider' }, 'notEnabled'],
    [{ status: 400, code: 'invalid_credentials', message: 'Invalid login credentials' }, 'badLogin'],
    [{ status: 400, code: 'email_not_confirmed', message: 'x' }, 'notConfirmed'],
    [{ status: 422, code: 'user_already_exists', message: 'x' }, 'emailTaken'],
    [{ status: 422, code: 'weak_password', message: 'x' }, 'weakPassword'],
    [{ status: 429, code: 'over_email_send_rate_limit', message: 'x' }, 'emailLimit'],
    [{ status: 400, code: 'email_address_not_authorized', message: 'x' }, 'emailNotSent'],
    [{ status: 422, code: 'email_provider_disabled', message: 'x' }, 'notEnabled'],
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

describe('oauthRedirectUri', () => {
  const env = { StoreClient: 'storeClient', Bare: 'bare', Standalone: 'standalone' };
  const withConstants = (c: Record<string, unknown>) => {
    let uri = '';
    jest.isolateModules(() => {
      jest.doMock('expo-constants', () => ({ __esModule: true, default: c, ExecutionEnvironment: env }));
      uri = require('../authApi').oauthRedirectUri();
    });
    return uri;
  };

  it('Expo Go (store client) returns to the dev server through exp://', () => {
    expect(withConstants({ executionEnvironment: 'storeClient', expoGoConfig: { developer: {} }, expoConfig: { scheme: 'dom', hostUri: '192.168.1.5:8081' } })).toBe('exp://192.168.1.5:8081/--/auth/callback');
  });
  it('a development build served from a laptop uses dom:// even though it also has an Expo Go config (that mix-up sent sign-in to Expo Go)', () => {
    expect(withConstants({ executionEnvironment: 'bare', expoGoConfig: { developer: {} }, expoConfig: { scheme: 'dom', hostUri: 'localhost:8081' } })).toBe('dom://auth/callback');
  });
  it('a release build uses dom:// too, and falls back to dom when no scheme is configured', () => {
    expect(withConstants({ executionEnvironment: 'standalone', expoGoConfig: null, expoConfig: { scheme: 'dom' } })).toBe('dom://auth/callback');
    expect(withConstants({ executionEnvironment: 'standalone', expoGoConfig: null, expoConfig: {} })).toBe('dom://auth/callback');
  });
});
