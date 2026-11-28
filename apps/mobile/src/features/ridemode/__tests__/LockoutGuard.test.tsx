/**
 * LockoutGuard.test.tsx (F2.2 §9)
 *
 * Tests that LockoutGuard:
 * - renders children when unlocked
 * - covers children and shows lockout copy + "Use voice" button when locked
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { View } from 'react-native';
import { LockoutGuard } from '../lockout';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: jest.fn(),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => {
      const map: Record<string, string> = {
        'ridemode.lockoutTitle': "Paused while you're moving.",
        'ridemode.lockoutBody': 'Pull over to continue — or use voice.',
        'ridemode.lockoutAction': 'Use voice',
      };
      return map[key] ?? key;
    },
  }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: { bg: '#000', text1: '#fff', text2: '#aaa', border: '#333', brand: '#FC6B05', onBrand: '#000' },
    space: { 4: 16, 8: 32 },
    name: 'dark',
  }),
}));

jest.mock('@/design/components', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
    Button: ({ label, onPress, testID }: { label: string; onPress: () => void; testID?: string }) => (
      <Text testID={testID} onPress={onPress}>{label}</Text>
    ),
  };
});

// ── Helpers ───────────────────────────────────────────────────────────────────

function setupMock(speedMs: number) {
  const { useRideStore } = jest.requireMock('@/features/ride/rideStore');
  (useRideStore as jest.Mock).mockImplementation(
    (sel: (s: { lastFix: { speed: number } | null }) => unknown) =>
      sel({ lastFix: { speed: speedMs } }),
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('LockoutGuard', () => {
  beforeEach(() => { jest.useFakeTimers(); });
  afterEach(() => { jest.useRealTimers(); });

  it('renders children when speed is 0 (unlocked)', async () => {
    setupMock(0);
    await render(
      <LockoutGuard>
        <View testID="child" />
      </LockoutGuard>,
    );
    expect(screen.getByTestId('child')).toBeTruthy();
    expect(screen.queryByTestId('lockout-overlay')).toBeNull();
  });

  it('shows lockout overlay and copy when speed > 10 km/h', async () => {
    setupMock(12 / 3.6); // 12 km/h → 3.33 m/s
    await render(
      <LockoutGuard>
        <View testID="child" />
      </LockoutGuard>,
    );
    expect(screen.getByTestId('lockout-title')).toBeTruthy();
    expect(screen.getByText("Paused while you're moving.")).toBeTruthy();
    expect(screen.getByTestId('lockout-body')).toBeTruthy();
  });

  it('renders "Use voice" button when onVoice is provided and locked', async () => {
    setupMock(12 / 3.6);
    const onVoice = jest.fn();
    await render(
      <LockoutGuard onVoice={onVoice}>
        <View testID="child" />
      </LockoutGuard>,
    );
    expect(screen.getByTestId('lockout-voice-btn')).toBeTruthy();
    expect(screen.getByText('Use voice')).toBeTruthy();
  });
});
