import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { RidingStatsCard } from '../RidingStatsCard';

const NOW = Date.UTC(2026, 11, 2, 7, 0);
const mockRides: { list: unknown[] } = { list: [] };
const mockPush = jest.fn();
jest.mock('../useRideStats', () => ({ useRideActivities: () => ({ rides: mockRides.list, loading: false }) }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a) } }));
const ride = (startedAt: string, distanceM: number, simulated = false) => ({ clientId: startedAt, startedAt, endedAt: startedAt, distanceM, movingS: 3600, simulated });

describe('RidingStatsCard', () => {
  beforeEach(() => { mockRides.list = []; mockPush.mockClear(); });
  it('no rides: an invitation, not an empty chart', async () => {
    await renderUI(<RidingStatsCard now={NOW} />);
    expect(screen.getByTestId('stats-empty')).toHaveTextContent(/Record a ride/);
    expect(screen.queryByTestId('stats-weeks')).toBeNull();
  });
  it('shows weeks and the three totals', async () => {
    mockRides.list = [ride('2026-12-01T05:00:00Z', 85_200), ride('2026-11-20T05:00:00Z', 20_000)];
    await renderUI(<RidingStatsCard now={NOW} />);
    expect(screen.getByTestId('stats-weeks-readout')).toHaveTextContent(/Week of 11-30: 85.2 km/);
    expect(screen.getByTestId('stats-thisWeek')).toHaveTextContent(/^85.2 km · 1 ride$/);
    expect(screen.getByTestId('stats-thisYear')).toHaveTextContent(/^105.2 km · 2 rides$/);
  });
  it('switching to Rides changes the numbers to counts', async () => {
    mockRides.list = [ride('2026-12-01T05:00:00Z', 85_200)];
    await renderUI(<RidingStatsCard now={NOW} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Rides' }));
    expect(screen.getByTestId('stats-weeks-readout')).toHaveTextContent(/: 1$/);
  });
  it('only simulated rides still counts as having no rides', async () => {
    mockRides.list = [ride('2026-12-01T05:00:00Z', 85_200, true)];
    await renderUI(<RidingStatsCard now={NOW} />);
    expect(screen.getByTestId('stats-empty')).toBeTruthy();
  });
  it('More stats opens the stats screen', async () => {
    await renderUI(<RidingStatsCard now={NOW} />);
    await fireEvent.press(screen.getByTestId('stats-more'));
    expect(mockPush).toHaveBeenCalledWith('/you/stats');
  });
});
