import { Platform } from 'react-native';
import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import OnboardingCrashScreen from '@/app/(onboarding)/crash';
import { loadOnboardingDraft } from '../store';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
}));

describe('onboarding crash & auto-dial opt-in', () => {
  const originalOs = Platform.OS;

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', { value: originalOs, configurable: true });
  });

  it('defaults crash detection ON and auto-dial OFF on Android', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    loadOnboardingDraft('rider-android');

    await renderUI(<OnboardingCrashScreen />);
    expect(screen.getByTestId('auto-dial-android-section')).toBeTruthy();
    const crashSwitch = screen.getByTestId('crash-detection-toggle');
    const autoDialSwitch = screen.getByTestId('auto-dial-toggle');
    expect(crashSwitch.props.accessibilityState?.checked).toBe(true);
    expect(autoDialSwitch.props.accessibilityState?.checked).toBe(false);
  });

  it('hides auto-dial toggle on iOS and shows platform explanation', async () => {
    Object.defineProperty(Platform, 'OS', { value: 'ios', configurable: true });
    loadOnboardingDraft('rider-ios');

    await renderUI(<OnboardingCrashScreen />);
    expect(screen.queryByTestId('auto-dial-android-section')).toBeNull();
    expect(screen.getByTestId('auto-dial-ios-note')).toHaveTextContent(/Android-only/i);
  });
});

