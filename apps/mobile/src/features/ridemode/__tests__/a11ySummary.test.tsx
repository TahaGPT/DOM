/**
 * a11ySummary.test.tsx (F2.2 §9)
 *
 * Tests that the stats panel presents a single accessible summary label
 * ("Speed 62 kilometres per hour, distance 48.3 kilometres, time 1:12:04")
 * rather than individual unlabelled numbers (Divided attention, Week 2).
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { HudStats } from '../HudStats';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: (sel: (s: object) => unknown) =>
    sel({
      stats: {
        distanceM: 48300,
        movingMs: 4324000,
        elapsedMs: 4324000,
        avgKmh: 42,
        maxKmh: 85,
        elevGainM: 120,
        pointCount: 100,
        autoPauseStatus: 'moving',
      },
      lastFix: { speed: 62 / 3.6 }, // 62 km/h in m/s
    }),
}));

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, string | number>) => {
      const map: Record<string, string> = {
        'ridemode.speed': 'km/h',
        'ridemode.distance': 'Distance',
        'ridemode.movingTime': 'Moving time',
        'ridemode.speedSummary': `Speed ${opts?.speed ?? '?'} kilometres per hour`,
        'ridemode.distanceSummary': `distance ${opts?.km ?? '?'} kilometres`,
        'ridemode.timeSummary': `time ${opts?.time ?? '?'}`,
      };
      return map[key] ?? key;
    },
  }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: { text1: '#fff', text2: '#aaa', text3: '#888', brand: '#FC6B05' },
    space: { 4: 16, 6: 24 },
    name: 'dark',
  }),
}));

jest.mock('@/design/components', () => {
  const { View, Text } = jest.requireActual('react-native');
  return {
    HudNumber: ({ value, unit, accessibilityLabel }: { value: string; unit?: string; accessibilityLabel?: string }) => (
      <View accessible accessibilityLabel={accessibilityLabel}>
        <Text>{value}</Text>
        {unit && <Text>{unit}</Text>}
      </View>
    ),
    AppText: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
  };
});

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('HudStats accessibility', () => {
  it('provides a single accessible summary label for the stats panel', async () => {
    await render(<HudStats />);

    const panel = screen.getByTestId('hud-stats');
    expect(panel).toBeTruthy();

    const label = panel.props.accessibilityLabel as string;
    expect(label).toMatch(/Speed 62 kilometres per hour/);
    expect(label).toMatch(/distance 48\.3 kilometres/);
    expect(label).toMatch(/time/);
  });

  it('marks the stats panel as a single accessible element', async () => {
    await render(<HudStats />);
    const panel = screen.getByTestId('hud-stats');
    expect(panel.props.accessible).toBe(true);
    expect(panel.props.importantForAccessibility).toBe('yes');
  });
});
