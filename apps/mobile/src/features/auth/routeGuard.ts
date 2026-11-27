/**
 * Root route guard (F1.2): no session → sign in; session but onboarding not finished → onboarding; otherwise the
 * app. Pure so every combination is unit-tested; _layout.tsx applies it with router.replace.
 * Developer screens (/dev/*) stay reachable signed-out in non-production builds (they are stripped from prod).
 */
import type { AuthStatus } from './session';

export type GuardTarget = '/sign-in' | '/setup' | '/';

export function guardRedirect(
  state: { status: AuthStatus; onboarded: boolean },
  segments: readonly string[],
  allowDev: boolean,
): GuardTarget | null {
  if (state.status === 'loading') return null;
  const first = segments[0];
  if (allowDev && first === 'dev') return null;
  const inAuth = first === '(auth)' || first === 'auth';
  const inOnboarding = first === '(onboarding)';
  if (state.status === 'signedOut') return inAuth ? null : '/sign-in';
  if (!state.onboarded) return inOnboarding ? null : '/setup';
  return inAuth || inOnboarding ? '/' : null;
}
