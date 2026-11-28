/**
 * AlertLayer.test.tsx (F2.2 §9)
 *
 * Tests that AlertProvider / useAlertLayer:
 * - shows the highest-priority alert (crash > sos > gap > hazard > info)
 * - auto-dismisses at TTL
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { View, Pressable } from 'react-native';
import { AlertProvider, useAlertLayer } from '../AlertLayer';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('react-native', () => {
  const rn = jest.requireActual('react-native');
  rn.AccessibilityInfo.announceForAccessibility = jest.fn();
  return rn;
});

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({ colors: {}, name: 'dark' }),
}));

jest.mock('@dom/tokens', () => ({
  colors: {
    dark: { sos: '#D70015', onSos: '#fff', caution: '#FFD60A', onCaution: '#000', info: '#64D2FF', onInfo: '#000' },
    sun: { sos: '#D70015', onSos: '#fff', caution: '#FFD60A', onCaution: '#000', info: '#64D2FF', onInfo: '#000' },
  },
}));

jest.mock('@/design/components', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
  };
});

jest.mock('@/design/haptics', () => ({
  haptic: { heavy: jest.fn(), medium: jest.fn(), light: jest.fn() },
}));

// ── Helper component ──────────────────────────────────────────────────────────

function TestHarness() {
  const { showAlert } = useAlertLayer();

  return (
    <View>
      <Pressable testID="btn-info" onPress={() => showAlert({ level: 'info', text: 'Info alert', ttl: 5000 })} />
      <Pressable testID="btn-crash" onPress={() => showAlert({ level: 'crash', text: 'Crash detected!', ttl: 5000 })} />
      <Pressable testID="btn-gap" onPress={() => showAlert({ level: 'gap', text: 'Gap alert', ttl: 5000 })} />
    </View>
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('AlertProvider', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.clearAllTimers(); jest.useRealTimers(); });

  async function setup() {
    return render(
      <AlertProvider>
        <TestHarness />
      </AlertProvider>,
    );
  }

  it('shows no banner initially', async () => {
    await setup();
    expect(screen.queryByTestId('alert-banner')).toBeNull();
  });

  it('orders alerts by priority (crash > gap > info)', async () => {
    await setup();
    await fireEvent.press(screen.getByTestId('btn-info'));
    expect(screen.getByTestId('alert-text').props.children).toBe('Info alert');

    await fireEvent.press(screen.getByTestId('btn-gap'));
    expect(screen.getByTestId('alert-text').props.children).toBe('Gap alert');

    await fireEvent.press(screen.getByTestId('btn-crash'));
    expect(screen.getByTestId('alert-text').props.children).toBe('Crash detected!');
  });

  it('auto-dismisses at TTL', async () => {
    await setup();
    await fireEvent.press(screen.getByTestId('btn-info'));
    expect(screen.queryByTestId('alert-banner')).toBeTruthy();

    await act(async () => { jest.advanceTimersByTime(5001); });
    expect(screen.queryByTestId('alert-banner')).toBeNull();
  });
});
