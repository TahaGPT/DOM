import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider } from '@/design/theme';
import { ToastProvider } from '@/design/components';
import { ManualSos } from '../ManualSos';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn(), replace: jest.fn(), canGoBack: jest.fn(() => true) },
}));

beforeAll(() => {
  initI18n('en');
});

describe('ManualSos (F3.3)', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('release at 2.9 s sends nothing; hold 3.0 s calls onDispatchSos once', async () => {
    const onDispatchSos = jest.fn();
    await render(
      <SafeAreaProvider
        initialMetrics={{
          frame: { x: 0, y: 0, width: 390, height: 844 },
          insets: { top: 0, left: 0, right: 0, bottom: 0 },
        }}
      >
        <ThemeProvider>
          <ToastProvider>
            <ManualSos speedKmh={0} onDispatchSos={onDispatchSos} onOpenNonUrgent={jest.fn()} />
          </ToastProvider>
        </ThemeProvider>
      </SafeAreaProvider>,
    );

    const btn = screen.getByTestId('sos-hold-button');

    // Hold 2.9 s then release -> no dispatch
    await fireEvent(btn, 'pressIn');
    await act(async () => {
      jest.advanceTimersByTime(2900);
    });
    await fireEvent(btn, 'pressOut');
    expect(onDispatchSos).not.toHaveBeenCalled();

    // Hold full 3.0 s -> dispatches once
    await fireEvent(btn, 'pressIn');
    await act(async () => {
      jest.advanceTimersByTime(3000);
    });
    expect(onDispatchSos).toHaveBeenCalledTimes(1);
    expect(onDispatchSos).toHaveBeenCalledWith('hold');
  });
});

