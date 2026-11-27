import type { Session } from '@supabase/supabase-js';
import { applySession, markOnboarded, refreshProfile, useSession } from '../session';

const mockSingle = jest.fn();
const mockUpdate = jest.fn();
jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: () => true,
  getSupabase: () => ({
    from: () => ({
      select: () => ({ eq: () => ({ maybeSingle: mockSingle }) }),
      update: (v: unknown) => ({ eq: () => mockUpdate(v) }),
    }),
  }),
}));

const session = (id: string) => ({ user: { id, phone: '923001234567' } }) as unknown as Session;

it('signed-in riders get their phone in E.164; signing out clears everything', () => {
  applySession(session('u1'));
  expect(useSession.getState()).toMatchObject({ status: 'signedIn', userId: 'u1', phone: '+923001234567', onboarded: false });
  applySession(null);
  expect(useSession.getState()).toMatchObject({ status: 'signedOut', userId: null, phone: null });
});

it('remembers onboarding per user so an offline restart still lands on Home', async () => {
  applySession(session('u2'));
  mockUpdate.mockResolvedValueOnce({ error: null });
  await markOnboarded();
  expect(useSession.getState().onboarded).toBe(true);
  applySession(null);
  applySession(session('u2')); // app restart, no network yet
  expect(useSession.getState().onboarded).toBe(true);
  mockSingle.mockResolvedValueOnce({ data: null, error: { message: 'Network request failed' } });
  await refreshProfile();
  expect(useSession.getState().onboarded).toBe(true); // a failed fetch never un-onboards
  mockSingle.mockResolvedValueOnce({ data: { onboarded_at: null }, error: null });
  await refreshProfile();
  expect(useSession.getState().onboarded).toBe(false); // the server is the source of truth when reachable
});
