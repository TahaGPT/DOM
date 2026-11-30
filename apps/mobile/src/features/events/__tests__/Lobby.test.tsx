import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { useSession } from '@/features/auth/session';
import RideLobby from '@/app/event/lobby/[id]';

const EV = 'ce000000-0000-4000-8000-000000000001';
const mockStart = jest.fn(async () => {});

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({ id: 'ce000000-0000-4000-8000-000000000001' }),
  useFocusEffect: () => {},
}));
jest.mock('@/features/shell/Header', () => ({ Header: () => null }));
jest.mock('@/features/events/CheckinQr', () => ({ CheckinQr: () => null }));
jest.mock('@/features/events/QrScanner', () => ({ QrScanner: () => null }));
jest.mock('@/sim/sensors', () => ({
  locationHub: { subscribe: jest.fn(() => () => {}), watch: () => () => {}, snapshot: () => ({ status: 'starting' }) },
}));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('@/features/events/api', () => ({
  getEvent: jest.fn(async () => ({
    id: 'ce000000-0000-4000-8000-000000000001', hostId: 'host', title: 'Margalla loop', status: 'published',
    startsAt: new Date(Date.now() + 5 * 60_000).toISOString(), meet: { lat: 33.7, lng: 73.05, label: 'Zero Point' },
  })),
}));
jest.mock('@/features/events/lobby', () => ({
  ...jest.requireActual('@/features/events/lobby'),
  startRide: (...a: unknown[]) => mockStart(...(a as [])),
  fetchLobby: jest.fn(async () => [
    { userId: 'host', displayName: 'Hamza', role: 'lead', checkedInAt: '2026-12-05T01:50:00Z', onTheWayEta: null },
    { userId: 'r1', displayName: 'Bilal', role: 'sweep', checkedInAt: '2026-12-05T01:55:00Z', onTheWayEta: null },
    { userId: 'r2', displayName: 'Ali', role: 'rider', checkedInAt: null, onTheWayEta: new Date(Date.now() + 6 * 60_000).toISOString() },
    { userId: 'r3', displayName: 'Usman', role: 'rider', checkedInAt: null, onTheWayEta: null },
  ]),
}));

beforeEach(() => useSession.setState({ userId: 'host' }));

it('shows Here / On the way / Not checked in with counts, and roles as words', async () => {
  await renderUI(<RideLobby />);
  await waitFor(() => expect(screen.getByText('Here (2)')).toBeTruthy());
  expect(screen.getByText('On the way (1)')).toBeTruthy();
  expect(screen.getByText('Not checked in (1)')).toBeTruthy();
  expect(screen.getByText('▲ LEAD')).toBeTruthy();
  expect(screen.getByText('▼ SWEEP')).toBeTruthy();
});

it('the host’s options are a visible button; Start names who is missing before starting', async () => {
  await renderUI(<RideLobby />);
  await waitFor(() => expect(screen.getByTestId('options-r3')).toBeTruthy());
  await fireEvent.press(screen.getByTestId('options-r3'));
  expect(screen.getByTestId('make-lead-r3')).toBeTruthy();
  expect(screen.getByTestId('mark-here-r3')).toBeTruthy();
  expect(screen.queryByTestId('scan-qr')).toBeNull(); // the host shows the code, never scans it

  await fireEvent.press(screen.getByTestId('start-ride'));
  expect(screen.getByText('2 riders not checked in. Start anyway?')).toBeTruthy();
  expect(screen.getByText(/Not here yet: Ali, Usman/)).toBeTruthy();
  expect(mockStart).not.toHaveBeenCalled();
  await act(async () => {
    await fireEvent.press(screen.getByTestId('start-dialog-confirm'));
  });
  expect(mockStart).toHaveBeenCalledWith(EV);
});

it('a rider sees no host controls', async () => {
  useSession.setState({ userId: 'r3' });
  await renderUI(<RideLobby />);
  await waitFor(() => expect(screen.getByTestId('scan-qr')).toBeTruthy());
  expect(screen.getByText('Finding your position…')).toBeTruthy();
  expect(screen.queryByTestId('options-r1')).toBeNull();
  expect(screen.queryByTestId('start-ride')).toBeNull();
});
