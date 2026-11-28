/**
 * rainLock.test.tsx (F2.2 §9)
 *
 * Tests that when rainLock is enabled on RideModeHud:
 * - non-designated area has pointerEvents="none"
 * - root & SafeAreaView use pointerEvents="box-none"
 * - SOS and StopHold remain interactive
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { RideModeHud } from '@/app/ride/ridemode';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('expo-keep-awake', () => ({ useKeepAwake: jest.fn() }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), replace: jest.fn() } }));
jest.mock('@/features/garage/useActiveBike', () => ({ useActiveBike: () => null }));
jest.mock('@/features/ride/locationTask', () => ({ stopLocationTask: jest.fn() }));
jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: (sel: (s: object) => unknown) =>
    sel({
      mode: 'solo',
      stopRide: jest.fn(),
      stats: { distanceM: 0, movingMs: 0, elapsedMs: 0, avgKmh: 0, maxKmh: 0, elevGainM: 0, pointCount: 0, autoPauseStatus: 'moving' },
      lastFix: null,
    }),
}));
jest.mock('@/features/voice/tts', () => ({ speak: jest.fn(), subscribeCaptions: () => () => {} }));
jest.mock('@/features/voice/VoiceSheet', () => ({ VoiceSheet: () => null }));
jest.mock('@/features/voice/settingsStore', () => ({
  useVoiceSettings: () => ({ enabled: true, language: 'en', rate: 1 }),
}));
jest.mock('@/design/haptics', () => ({
  haptic: { light: jest.fn() },
  playSignature: jest.fn(),
}));
jest.mock('@/features/ridemode/gestures/GestureLayer', () => ({
  GestureLayer: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock('@/features/ridemode/gestures/speech', () => ({ speakConfirmation: jest.fn() }));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: {
      bg: '#000', surface: '#111', border: '#333', brand: '#FC6B05',
      text1: '#fff', text2: '#aaa', text3: '#888', sos: '#D70015', onSos: '#fff',
    },
    space: { 1: 4, 2: 8, 3: 12, 4: 16, 6: 24 },
    target: { min: 48, sos: 96 },
    name: 'dark',
  }),
}));

jest.mock('@/features/ridemode/StatusStrip', () => {
  const { View } = jest.requireActual('react-native');
  return { StatusStrip: () => <View testID="status-strip" /> };
});

jest.mock('@/features/ridemode/HudStats', () => {
  const { View } = jest.requireActual('react-native');
  return { HudStats: () => <View testID="hud-stats" /> };
});

jest.mock('@/features/ridemode/ConvoyBar', () => {
  const { View } = jest.requireActual('react-native');
  return { ConvoyBar: () => <View testID="convoy-bar" /> };
});

jest.mock('@/features/ridemode/AlertLayer', () => ({
  AlertProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  useAlertLayer: () => ({ showAlert: jest.fn(), dismissAlert: jest.fn() }),
}));

jest.mock('@/features/ridemode/HintChips', () => {
  const { View } = jest.requireActual('react-native');
  return { HintChips: () => <View testID="hint-chips" /> };
});

jest.mock('@/features/ridemode/StopHold', () => {
  const { View } = jest.requireActual('react-native');
  return { StopHold: () => <View testID="stop-hold" /> };
});

jest.mock('@/design/components', () => {
  const { View, Text } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
    Icon: ({ name }: { name: string }) => <View testID={`icon-${name}`} />,
    SosButton: ({ testID }: { testID?: string }) => <View testID={testID ?? 'sos-button'} />,
  };
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('RideModeHud rainLock', () => {
  it('blocks non-designated areas with pointerEvents="none" when rainLock is true', async () => {
    await render(<RideModeHud initialRainLock />);

    expect(screen.getByTestId('ridemode-screen').props.pointerEvents).toBe('box-none');
    expect(screen.getByTestId('hud-non-designated').props.pointerEvents).toBe('none');
    expect(screen.getByTestId('sos-button')).toBeTruthy();
    expect(screen.getByTestId('stop-hold')).toBeTruthy();
  });

  it('allows normal touches when rainLock is false', async () => {
    await render(<RideModeHud initialRainLock={false} />);

    expect(screen.getByTestId('ridemode-screen').props.pointerEvents).toBe('auto');
    expect(screen.getByTestId('hud-non-designated').props.pointerEvents).toBe('auto');
  });
});
