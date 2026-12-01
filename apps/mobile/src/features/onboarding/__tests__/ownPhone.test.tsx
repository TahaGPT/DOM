import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { useSession, reachablePhone } from '@/features/auth/session';
import OnboardingProfile from '../../../app/(onboarding)/profile';
import { createEmptyDraft, loadOnboardingDraft, useOnboardingStore } from '../store';
import { ownPhoneE164 } from '../api';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => false }));

beforeEach(() => {
  loadOnboardingDraft('u1');
  useSession.setState({ phone: null, contactPhone: null });
});

it('asks riders without a login number for theirs, as an optional field with the reason', async () => {
  await renderUI(<OnboardingProfile />);
  expect(screen.getByTestId('profile-phone-input')).toBeTruthy();
  expect(screen.getByText(/Only shared in an emergency/)).toBeTruthy();
});

it('does not ask riders who signed in with a phone number', async () => {
  useSession.setState({ phone: '+923001234567' });
  await renderUI(<OnboardingProfile />);
  expect(screen.queryByTestId('profile-phone-input')).toBeNull();
});

it('can be skipped, but a half-typed number is refused with a reason instead of silently dropped', async () => {
  const { router } = jest.requireMock('expo-router');
  await renderUI(<OnboardingProfile />);
  await fireEvent.changeText(screen.getByTestId('profile-name-input'), 'Ali');
  await act(async () => {
    await fireEvent.press(screen.getByTestId('profile-continue'));
  });
  expect(router.push).toHaveBeenCalledTimes(1); // skipped
  expect(useOnboardingStore.getState().draft.ownPhoneDigits).toBe('');

  router.push.mockClear();
  await fireEvent.changeText(screen.getByTestId('profile-phone-input'), '300 12');
  await act(async () => {
    await fireEvent.press(screen.getByTestId('profile-continue'));
  });
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getByText(/start with 3 and have 10 digits/)).toBeTruthy();

  await fireEvent.changeText(screen.getByTestId('profile-phone-input'), '0300 1234567');
  await act(async () => {
    await fireEvent.press(screen.getByTestId('profile-continue'));
  });
  expect(router.push).toHaveBeenCalledTimes(1);
  expect(useOnboardingStore.getState().draft.ownPhoneDigits).toBe('3001234567');
});

it('converts to E.164, treats skipped as none, and emergency messages prefer the login number', () => {
  expect(ownPhoneE164('3001234567')).toBe('+923001234567');
  expect(ownPhoneE164('')).toBeNull();
  expect(ownPhoneE164('300')).toBeNull();
  expect(createEmptyDraft().ownPhoneDigits).toBe('');
  expect(reachablePhone({ phone: '+923001111111', contactPhone: '+923002222222' })).toBe('+923001111111');
  expect(reachablePhone({ phone: null, contactPhone: '+923002222222' })).toBe('+923002222222');
  expect(reachablePhone({ phone: null, contactPhone: null })).toBeNull();
});
