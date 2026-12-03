/**
 * Tests for Summary screen (F2.5)
 */
import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';

// ── Mocks ──────────────────────────────────────────────────────────────────────
const mockLastSaved = {
  clientId: 'test-client-id-001',
  bikeId: null,
  eventId: null,
  mode: 'solo' as const,
  startedAt: new Date(2026, 10, 1, 7, 0, 0).toISOString(),
  endedAt: new Date(2026, 10, 1, 8, 30, 0).toISOString(),
  distanceM: 42_000,
  movingS: 3600,
  avgKmh: 42,
  maxKmh: 95,
  elevGainM: 120,
  polyline: '',
  simulated: false,
  queueItemId: null,
};

// the route map is a WebView on a phone; it has its own tests (features/maps)
jest.mock('@/features/maps/RideMap', () => ({ RideMap: () => null }));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ localId: 'test-client-id-001' }),
  router: { back: jest.fn(), replace: jest.fn(), push: jest.fn() },
}));

jest.mock('@/features/ride/rideStore', () => ({
  useRideStore: (sel: (s: { lastSavedActivity: typeof mockLastSaved }) => unknown) =>
    sel({ lastSavedActivity: mockLastSaved }),
}));

jest.mock('@/features/ride/rideStorage', () => ({
  getRideStorage: () => ({
    listCompletedActivities: () => [mockLastSaved],
  }),
}));

jest.mock('@/features/activity/api', () => ({
  updateActivity: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/features/activity/autoTitle', () => ({
  buildAutoTitle: jest.fn().mockResolvedValue('Morning ride'),
}));

jest.mock('@/features/activity/gpx', () => ({
  trimPolyline: (p: string) => p,
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: { bg: '#000', surface2: '#111', border: '#333', text3: '#888', brandInk: '#FF6600', okInk: '#4CAF50', sosInk: '#F44336' },
    space: { 2: 8, 3: 12, 4: 16 },
  }),
}));

jest.mock('@/design/components', () => {
  const { Text, View, TouchableOpacity, TextInput } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children?: React.ReactNode; testID?: string; tone?: string; variant?: string; style?: unknown }) =>
      <Text testID={testID}>{children}</Text>,
    Button: ({ label, onPress, testID }: { label: string; onPress?: () => void; testID?: string; variant?: string; size?: string }) =>
      <TouchableOpacity onPress={onPress} testID={testID}><Text>{label}</Text></TouchableOpacity>,
    Card: ({ children, testID }: { children?: React.ReactNode; testID?: string }) =>
      <View testID={testID}>{children}</View>,
    Chip: ({ label, onPress, testID }: { label: string; onPress?: () => void; testID?: string; selected?: boolean }) =>
      <TouchableOpacity onPress={onPress} testID={testID}><Text>{label}</Text></TouchableOpacity>,
    Dialog: ({ visible, title, confirmLabel, cancelLabel, onConfirm, onCancel, testID }: {
      visible: boolean; title: string; body?: string; confirmLabel?: string; cancelLabel?: string;
      onConfirm?: () => void; onCancel?: () => void; testID?: string; destructive?: boolean;
    }) =>
      visible ? (
        <View testID={testID}>
          <Text>{title}</Text>
          <TouchableOpacity onPress={onConfirm} testID={`${testID}-confirm`}><Text>{confirmLabel}</Text></TouchableOpacity>
          <TouchableOpacity onPress={onCancel} testID={`${testID}-cancel`}><Text>{cancelLabel}</Text></TouchableOpacity>
        </View>
      ) : null,
    Divider: () => <View />,
    HudNumber: ({ value, unit }: { value: string; unit: string }) =>
      <Text>{value} {unit}</Text>,
    Icon: ({ name }: { name: string }) => <Text>{name}</Text>,
    PressableX: ({ children, onPress, testID }: { children?: React.ReactNode; onPress?: () => void; testID?: string }) =>
      <TouchableOpacity onPress={onPress} testID={testID}>{children}</TouchableOpacity>,
    Sheet: ({ visible, title, onClose, testID, children }: {
      visible: boolean; title: string; onClose?: () => void; testID?: string; children?: React.ReactNode;
    }) =>
      visible ? (
        <View testID={testID}>
          <Text>{title}</Text>
          {children}
          <TouchableOpacity onPress={onClose} testID={`${testID}-close`}><Text>Close</Text></TouchableOpacity>
        </View>
      ) : null,
    Skeleton: () => <View />,
    TextField: ({ value, onChangeText, testID, placeholder }: {
      label?: string; value?: string; onChangeText?: (v: string) => void; testID?: string; placeholder?: string; multiline?: boolean; numberOfLines?: number;
    }) =>
      <TextInput testID={testID} value={value} onChangeText={onChangeText} placeholder={placeholder} />,
    useToast: () => ({ show: jest.fn(), showUndo: jest.fn(), hide: jest.fn() }),
  };
});

jest.mock('@/features/shell/Header', () => ({
  Header: ({ title }: { title: string; onBack?: () => void }) => {
    const { Text } = jest.requireActual('react-native');
    return <Text>{title}</Text>;
  },
}));

jest.mock('@/features/activity/ShareCard', () => ({
  ShareCard: ({ testID }: { testID?: string; data: unknown; template?: string; aspect?: string }) => {
    const { View } = jest.requireActual('react-native');
    return <View testID={testID ?? 'share-card'} />;
  },
}));

// ── Tests ──────────────────────────────────────────────────────────────────────
import RideSummaryScreen from '@/app/ride/summary/[localId]';

describe('RideSummaryScreen', () => {
  it('renders stat grid with distance', async () => {
    const { findByTestId } = await render(<RideSummaryScreen />);
    const grid = await findByTestId('stat-grid');
    expect(grid).toBeTruthy();
  });

  it('shows Discard button in unsaved state', async () => {
    const { findByTestId } = await render(<RideSummaryScreen />);
    const btn = await findByTestId('discard-button');
    expect(btn).toBeTruthy();
  });

  it('shows Save button in unsaved state', async () => {
    const { findByTestId } = await render(<RideSummaryScreen />);
    const btn = await findByTestId('save-button');
    expect(btn).toBeTruthy();
  });

  it('opens Discard dialog when Discard button pressed', async () => {
    const { findByTestId } = await render(<RideSummaryScreen />);
    const btn = await findByTestId('discard-button');
    await fireEvent.press(btn);
    const dialog = await findByTestId('discard-dialog');
    expect(dialog).toBeTruthy();
  });

  it('closes Discard dialog when Keep ride pressed', async () => {
    const { findByTestId, queryByTestId } = await render(<RideSummaryScreen />);
    const btn = await findByTestId('discard-button');
    await fireEvent.press(btn);
    const cancel = await findByTestId('discard-dialog-cancel');
    await fireEvent.press(cancel);
    await waitFor(() => {
      expect(queryByTestId('discard-dialog')).toBeNull();
    });
  });

  it('shows saving label then saved banner after save', async () => {
    const { findByTestId } = await render(<RideSummaryScreen />);
    const save = await findByTestId('save-button');
    await fireEvent.press(save);
    const banner = await findByTestId('saved-banner');
    expect(banner).toBeTruthy();
  });

  it('renders route map placeholder', async () => {
    const { findByTestId } = await render(<RideSummaryScreen />);
    const map = await findByTestId('route-map');
    expect(map).toBeTruthy();
  });
});
