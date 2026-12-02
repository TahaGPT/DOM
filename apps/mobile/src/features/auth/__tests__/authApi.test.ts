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
  it('uses the exp:// address in Expo Go and dom:// in a build', () => {
    jest.isolateModules(() => {
      jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoGoConfig: { developer: {} }, expoConfig: { hostUri: '192.168.1.5:8081' } } }));
       
      expect(require('../authApi').oauthRedirectUri()).toBe('exp://192.168.1.5:8081/--/auth/callback');
    });
    jest.isolateModules(() => {
      jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoGoConfig: null, expoConfig: { scheme: 'dom', hostUri: '192.168.1.5:8081' } } }));
      // a development build's createURL answers exp://<dev server>/…, which Android gives to Expo Go: it must never be used
      jest.doMock('expo-linking', () => ({ createURL: (path: string) => `exp://192.168.1.5:8081/--/${path}` }));
      expect(require('../authApi').oauthRedirectUri()).toBe('dom://auth/callback');
    });
    jest.isolateModules(() => {
      jest.doMock('expo-constants', () => ({ __esModule: true, default: { expoGoConfig: null, expoConfig: {} } }));
      expect(require('../authApi').oauthRedirectUri()).toBe('dom://auth/callback');
    });
  });
});
