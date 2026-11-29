/**
 * Dev-only shortcut past sign-in (F1.7, non-production builds only; required behind an EXPO_PUBLIC_APP_ENV check so
 * the minifier removes it from release bundles). It sets a LOCAL signed-in, onboarded state so the real screens can be
 * explored in Expo Go before phone sign-in is switched on. There is no server session, so anything that needs the
 * server (saving contacts, events…) shows its normal error/empty state; offline features still work.
 */
import { useSession } from '@/features/auth/session';

export const SKIP_LABEL = 'Continue as test rider (dev)';

export const DEV_RIDER = { userId: '00000000-0000-4000-8000-00000000d0d0', phone: '+923000000001' } as const;

export function enterAsDevRider() {
  useSession.setState({ status: 'signedIn', userId: DEV_RIDER.userId, phone: DEV_RIDER.phone, onboarded: true });
}
