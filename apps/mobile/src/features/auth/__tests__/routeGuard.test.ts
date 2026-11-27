import { guardRedirect } from '../routeGuard';

const out = { status: 'signedOut' as const, onboarded: false };
const fresh = { status: 'signedIn' as const, onboarded: false };
const done = { status: 'signedIn' as const, onboarded: true };

it.each([
  ['loading anywhere → wait', { status: 'loading' as const, onboarded: false }, [], null],
  ['signed out on Home → sign in', out, [], '/sign-in'],
  ['signed out on the phone screen → stay', out, ['(auth)', 'phone'], null],
  ['signed out on onboarding → sign in', out, ['(onboarding)', 'setup'], '/sign-in'],
  ['new rider on sign-in → onboarding', fresh, ['(auth)', 'otp'], '/setup'],
  ['new rider on Home → onboarding', fresh, [], '/setup'],
  ['new rider on onboarding → stay', fresh, ['(onboarding)', 'setup'], null],
  ['onboarded rider on sign-in → Home', done, ['(auth)', 'sign-in'], '/'],
  ['onboarded rider on onboarding → Home', done, ['(onboarding)', 'setup'], '/'],
  ['onboarded rider on Home → stay', done, [], null],
  ['onboarded rider back from OAuth callback → Home', done, ['auth', 'callback'], '/'],
] as const)('%s', (_name, state, segments, expected) => {
  expect(guardRedirect(state, segments, true)).toBe(expected);
});

it('dev screens stay reachable signed out in dev builds, never in production', () => {
  expect(guardRedirect(out, ['dev', 'menu'], true)).toBeNull();
  expect(guardRedirect(out, ['dev', 'menu'], false)).toBe('/sign-in');
});
