/**
 * Auth actions (F1.2): phone code, email + password, Google and Apple, all through Supabase Auth. Passwords are sent
 * to Supabase over HTTPS and never stored, logged or kept in app state after the screen closes.
 * Every failure is classified into something the rider can act on (N9): the screens map the kind to copy.
 */
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { queryClient } from '@/lib/queryClient';
import { getSupabase } from '@/lib/supabase';
import { clearDraft } from './draft';
import { clearEmailDraft } from './email';
import { applySession, forgetUser, useSession } from './session';

/** Required lazily so auth does not pull the whole convoy stack in at import time. Never blocks signing out. */
async function endConvoySharing() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { convoy } = require('@/features/convoy') as typeof import('@/features/convoy');
    await convoy.stopSharing('signed_out');
  } catch {
    // the 12-hour limit and the ride ending still close the server session
  }
}

export type AuthErrorKind =
  | 'badCode'
  | 'rateLimited'
  | 'offline'
  | 'notEnabled'
  | 'badLogin'
  | 'notConfirmed'
  | 'emailTaken'
  | 'weakPassword'
  | 'samePassword'
  | 'badEmail'
  | 'emailLimit'
  | 'emailNotSent'
  | 'generic';

type ErrLike = { name?: string; status?: number; code?: string; message?: string } | null | undefined;

export function classifyAuthError(e: unknown): AuthErrorKind {
  const err = e as ErrLike;
  const code = err?.code ?? '';
  const msg = (err?.message ?? '').toLowerCase();
  if (err?.name === 'AuthRetryableFetchError' || err?.status === 0 || msg.includes('network request failed') || msg.includes('failed to fetch'))
    return 'offline';
  if (code === 'over_email_send_rate_limit') return 'emailLimit';
  if (code === 'invalid_credentials') return 'badLogin';
  if (code === 'email_not_confirmed') return 'notConfirmed';
  if (code === 'user_already_exists' || code === 'email_exists') return 'emailTaken';
  if (code === 'weak_password') return 'weakPassword';
  if (code === 'same_password') return 'samePassword';
  if (code === 'email_address_invalid') return 'badEmail';
  // Supabase's built-in mailer only writes to the project's own team until SMTP is set up
  if (code === 'email_address_not_authorized' || msg.includes('error sending')) return 'emailNotSent';
  if (err?.status === 429 || code.startsWith('over_') || msg.includes('rate limit')) return 'rateLimited';
  // GoTrue answers "otp_expired: Token has expired or is invalid" for a wrong code as well as an old one
  if (code === 'otp_expired' || code === 'otp_disabled' || msg.includes('token has expired or is invalid')) return 'badCode';
  if (
    ['phone_provider_disabled', 'email_provider_disabled', 'signup_disabled', 'provider_disabled', 'sms_send_failed', 'oauth_provider_not_supported'].includes(code) ||
    msg.includes('unsupported phone provider') ||
    msg.includes('provider is not enabled')
  )
    return 'notEnabled';
  return 'generic';
}

export async function sendCode(e164: string) {
  const { error } = await getSupabase().auth.signInWithOtp({ phone: e164, options: { channel: 'sms' } });
  if (error) throw error;
}

export async function verifyCode(e164: string, code: string) {
  const { error } = await getSupabase().auth.verifyOtp({ phone: e164, token: code, type: 'sms' });
  if (error) throw error;
}

/** 'signedIn' when the project needs no email confirmation, else 'confirm': a code was emailed. */
export async function signUpWithEmail(email: string, password: string): Promise<'signedIn' | 'confirm'> {
  const { data, error } = await getSupabase().auth.signUp({ email, password });
  if (error) throw error;
  return data.session ? 'signedIn' : 'confirm';
}

export async function logInWithEmail(email: string, password: string) {
  const { error } = await getSupabase().auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function confirmEmail(email: string, token: string) {
  const { error } = await getSupabase().auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw error;
}

export async function resendConfirmation(email: string) {
  const { error } = await getSupabase().auth.resend({ type: 'signup', email });
  if (error) throw error;
}

/** Always looks the same to the rider, whether or not the address has an account. */
export async function requestPasswordReset(email: string) {
  const { error } = await getSupabase().auth.resetPasswordForEmail(email);
  if (error) throw error;
}

/** The emailed code proves ownership (and signs in); the new password is saved straight after. */
export async function resetPassword(email: string, token: string, password: string) {
  const sb = getSupabase();
  const { error } = await sb.auth.verifyOtp({ email, token, type: 'recovery' });
  if (error) throw error;
  const { error: saveError } = await sb.auth.updateUser({ password });
  if (saveError) throw Object.assign(saveError, { signedIn: true });
}

/** Reads `?code=` (PKCE) or `error_description` from an OAuth redirect without relying on URL.searchParams. */
export function parseRedirect(url: string): { code?: string; error?: string } {
  const out: Record<string, string> = {};
  const query = url.split(/[?#]/).slice(1).join('&');
  for (const pair of query.split('&')) {
    const [k, v = ''] = pair.split('=');
    if (k) out[decodeURIComponent(k)] = decodeURIComponent(v.replace(/\+/g, ' '));
  }
  return { code: out.code, error: out.error_description ?? out.error };
}

/**
 * Where the provider sends the rider back. In a development/production build that is dom://auth/callback. In Expo Go
 * Android only knows exp://, so the address is built from the dev server's host (add `exp://**` to Supabase's
 * Redirect URLs).
 */
export function oauthRedirectUri(): string {
  // Expo Go is recognised by its execution environment. `Constants.expoGoConfig` is NOT a safe test: a development build served
  // from a laptop receives it too, which made this return `exp://…` and send the sign-in to Expo Go (found on a phone).
  const inExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
  const expoGoHost = inExpoGo ? Constants.expoConfig?.hostUri : null;
  if (expoGoHost) return `exp://${expoGoHost}/--/auth/callback`;
  // Always the app's OWN scheme outside Expo Go. `Linking.createURL` answers `exp://<dev server>/--/…` in a development build, and
  // on a phone that also has Expo Go installed Android hands that link to Expo Go, so the sign-in never reached DOM and the
  // screen stayed on "Finishing sign-in" (found on a real phone, 2026-12-02).
  const scheme = Constants.expoConfig?.scheme;
  return `${(Array.isArray(scheme) ? scheme[0] : scheme) ?? 'dom'}://auth/callback`;
}

export type OAuthProvider = 'google' | 'apple';

/** Opens the provider in an in-app browser session and exchanges the PKCE code. 'cancelled' if the rider closes it. */
export async function signInWithProvider(provider: OAuthProvider): Promise<'ok' | 'cancelled'> {
  const sb = getSupabase();
  const redirectTo = oauthRedirectUri();
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error) throw error;
  // development help for sign-in set-up problems: shows the return address (never the login code)
  if (__DEV__) console.log(`[auth] ${provider} return address: ${redirectTo}`);
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (__DEV__) console.log(`[auth] browser closed: ${res.type}${res.type === 'success' ? ` → ${res.url.split(/[?#]/)[0]}` : ''}`);
  if (res.type !== 'success') return 'cancelled';
  const { code, error: oauthError } = parseRedirect(res.url);
  if (oauthError || !code) throw Object.assign(new Error(oauthError ?? 'No code returned'), { code: oauthError ? 'provider_disabled' : '' });
  const exchanged = await sb.auth.exchangeCodeForSession(code);
  if (exchanged.error) throw exchanged.error;
  return 'ok';
}

/** Clears everything private that this device cached for the rider (acceptance: sign out clears cached data). */
function clearLocalData(uid: string | null) {
  queryClient.clear();
  forgetUser(uid);
  clearDraft(); // the typed phone number is private too
  clearEmailDraft();
}

/** Works offline too: if the server can't be reached the local session is still removed. */
export async function signOut() {
  const uid = useSession.getState().userId;
  const sb = getSupabase();
  // end live sharing while we can still tell the server (F4.4)
  await endConvoySharing();
  const { error } = await sb.auth.signOut();
  if (error) await sb.auth.signOut({ scope: 'local' });
  clearLocalData(uid);
  applySession(null); // also covers a local-only (dev) session, where Supabase has nothing to sign out of
}

/** Asks the delete-account Edge Function to remove the rider's private data and account, then signs out locally. */
export async function deleteAccount() {
  const uid = useSession.getState().userId;
  const sb = getSupabase();
  const { error } = await sb.functions.invoke('delete-account', { method: 'POST' });
  if (error) throw error;
  await sb.auth.signOut({ scope: 'local' });
  clearLocalData(uid);
}
