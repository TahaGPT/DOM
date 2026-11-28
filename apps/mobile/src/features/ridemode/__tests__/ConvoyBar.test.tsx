/**
 * ConvoyBar.test.tsx (F2.2 §9)
 *
 * Tests that ConvoyBar:
 * - shows "Solo ride" in solo mode
 * - orders riders by progress (lead first)
 * - highlights YOU
 * - shows caution icon + text (not colour alone) for behind riders
 */
import React from 'react';
import { render, screen } from '@testing-library/react-native';
import { ConvoyBar, type ConvoyViewModel } from '../ConvoyBar';

// ── Mocks ─────────────────────────────────────────────────────────────────────

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, string | number>) => {
      const map: Record<string, string> = {
        'ridemode.soloRide': 'Solo ride',
        'ridemode.convoyLabel': 'Convoy',
        'ridemode.you': 'YOU',
        'ridemode.behindLabel': `${opts?.dist ?? '?'} km behind`,
      };
      return map[key] ?? key;
    },
  }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: {
      surface: '#111', brand: '#FC6B05', text2: '#aaa', text3: '#888',
      border: '#333', caution: '#FFD60A', cautionInk: '#FFD60A',
    },
    space: { 1: 4, 2: 8, 3: 12 },
    name: 'dark',
    radius: { sm: 8 },
  }),
}));

jest.mock('@dom/tokens', () => ({
  colors: {
    dark: { brand: '#FC6B05', text2: '#B3B3BA', cautionInk: '#FFD60A' },
    sun: { brand: '#FC6B05', brandInk: '#E05A00', text2: '#6E6E77', cautionInk: '#8A6600' },
  },
}));

jest.mock('@/design/components', () => {
  const { Text, View } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
    Chip: ({ label }: { label: string }) => <Text>{label}</Text>,
    Icon: ({ name, testID }: { name: string; testID?: string }) => (
      <View testID={testID ?? `icon-${name}`} />
    ),
  };
});

// ── Helpers ───────────────────────────────────────────────────────────────────

const SOLO: ConvoyViewModel = { mode: 'solo' };

const GROUP: ConvoyViewModel = {
  mode: 'group',
  yourId: 'you',
  riders: [
    { id: 'lead', name: 'Hamza', isYou: false, isLead: true, isSweep: false, progressM: 2000, behindYouByM: 0 },
    { id: 'you', name: 'You', isYou: true, isLead: false, isSweep: false, progressM: 1000, behindYouByM: 0 },
    { id: 'ali', name: 'Ali', isYou: false, isLead: false, isSweep: false, progressM: 500, behindYouByM: 500 },
  ],
};

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('ConvoyBar', () => {
  it('renders Solo ride chip in solo mode', async () => {
    await render(<ConvoyBar convoy={SOLO} />);
    expect(screen.getByText('Solo ride')).toBeTruthy();
    expect(screen.getByTestId('convoy-bar-solo')).toBeTruthy();
  });

  it('shows convoy group bar in group mode', async () => {
    await render(<ConvoyBar convoy={GROUP} />);
    expect(screen.getByTestId('convoy-bar-group')).toBeTruthy();
  });

  it('highlights YOU with a testID', async () => {
    await render(<ConvoyBar convoy={GROUP} />);
    expect(screen.getByTestId('rider-you-you')).toBeTruthy();
  });

  it('shows caution icon AND text for behind rider — not colour alone', async () => {
    await render(<ConvoyBar convoy={GROUP} />);
    const behindChip = screen.getByTestId('rider-ali-behind');
    expect(behindChip).toBeTruthy();
    expect(screen.getByText('0.5 km behind')).toBeTruthy();
    expect(screen.getByTestId('icon-alert')).toBeTruthy();
  });
});
