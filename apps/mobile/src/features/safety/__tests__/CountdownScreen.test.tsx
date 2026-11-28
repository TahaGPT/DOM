import { fireEvent, render, screen, act } from '@testing-library/react-native';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider } from '@/design/theme';
import { CountdownScreen } from '../CountdownScreen';
import { COUNTDOWN_SECONDS, useIncidentStore } from '../incidentStore';

jest.mock('expo-sms', () => ({
  isAvailableAsync: jest.fn(async () => false),
  sendSMSAsync: jest.fn(async () => ({ result: 'sent' })),
}));

jest.mock('expo-haptics', () => ({
  notificationAsync: jest.fn(async () => {}),
  NotificationFeedbackType: { Error: 'error' },
}));

jest.mock('expo-speech', () => ({
  speak: jest.fn(),
  stop: jest.fn(),
}));

beforeAll(() => {
  initI18n('en');
});

describe('CountdownScreen (F3.2)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    useIncidentStore.getState().resetForTests();
    useIncidentStore.getState().startCountdown({
      type: 'crash',
      userId: 'u1',
      riderName: 'Ali',
      riderPhone: '+923001112233',
      language: 'en',
      lat: 33.68,
      lng: 73.04,
    });
  });

  afterEach(() => {
    useIncidentStore.getState().resetForTests();
    jest.useRealTimers();
  });

  it('renders I\'M OK target, live-region caption updating every second, and cancels on tap', async () => {
    const onCancelled = jest.fn();
    await render(
      <ThemeProvider>
        <CountdownScreen onCancelled={onCancelled} />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('sos-countdown-number').props.children).toBe(String(COUNTDOWN_SECONDS));
    expect(screen.getByTestId('sos-countdown-caption').props.children).toContain('30 seconds');

    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId('sos-countdown-number').props.children).toBe('29');
    expect(screen.getByTestId('sos-countdown-caption').props.children).toContain('29 seconds');

    await fireEvent.press(screen.getByTestId('sos-im-ok'));
    expect(onCancelled).toHaveBeenCalledTimes(1);
    expect(useIncidentStore.getState().active?.phase).toBe('cancelled');
  });

  it('cancels when held for 1 second', async () => {
    const onCancelled = jest.fn();
    await render(
      <ThemeProvider>
        <CountdownScreen onCancelled={onCancelled} />
      </ThemeProvider>,
    );

    await fireEvent(screen.getByTestId('sos-im-ok'), 'pressIn');
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(onCancelled).toHaveBeenCalledTimes(1);
  });
});

