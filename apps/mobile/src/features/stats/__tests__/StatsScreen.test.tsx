import { fireEvent, screen } from '@testing-library/react-native';
import { Share } from 'react-native';
import { renderUI } from '@test/render';
import StatsScreen from '@/app/you/stats';

const mockBook: { records: unknown[]; fills: unknown[] } = { records: [], fills: [] };
const mockRides: { list: unknown[] } = { list: [] };
jest.mock('@/features/maintenance/api', () => ({ readAllMaintenance: () => ({ ...mockBook, rules: [] }) }));
jest.mock('../useRideStats', () => ({ useRideActivities: () => ({ rides: mockRides.list, loading: false }) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() } }));

describe('Stats screen', () => {
  beforeEach(() => { mockBook.records = []; mockBook.fills = []; mockRides.list = []; jest.restoreAllMocks(); });
  it('no costs yet: says what to do, no empty chart', async () => {
    await renderUI(<StatsScreen />);
    expect(screen.getByTestId('stats-cost-empty')).toHaveTextContent(/Log fuel fill-ups/);
    expect(screen.queryByTestId('stats-cost')).toBeNull();
    expect(screen.getByText(/saved on this phone only/)).toBeTruthy();
  });
  it('costs: a stacked chart and fuel cost per km', async () => {
    const m = new Date().toISOString().slice(0, 10);
    mockBook.fills = [
      { id: 'a', bikeId: 'b', filledOn: m, litres: 5, costPkr: 1500, odometerKm: 1000, fullTank: true },
      { id: 'b', bikeId: 'b', filledOn: m, litres: 5, costPkr: 1500, odometerKm: 1100, fullTank: true },
    ];
    await renderUI(<StatsScreen />);
    expect(screen.getByTestId('stats-cost')).toBeTruthy();
    expect(screen.getByTestId('stats-perkm')).toHaveTextContent(/PKR 15 per km/);
    expect(screen.getByText('Fuel')).toBeTruthy();
    expect(screen.getByText('Service')).toBeTruthy();
  });
  it('exporting with nothing to export says so and shares nothing', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderUI(<StatsScreen />);
    await fireEvent.press(screen.getByTestId('export-rides'));
    await fireEvent.press(screen.getByTestId('export-bike'));
    expect(share).not.toHaveBeenCalled();
  });
  it('exports rides as CSV text', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    mockRides.list = [{ clientId: 'x', startedAt: '2026-11-01T05:00:00Z', endedAt: '2026-11-01T06:00:00Z', distanceM: 10_000, movingS: 3600, avgKmh: 30, maxKmh: 60, elevGainM: 5, mode: 'solo', simulated: false }];
    await renderUI(<StatsScreen />);
    await fireEvent.press(screen.getByTestId('export-rides'));
    expect(share).toHaveBeenCalledTimes(1);
    expect((share.mock.calls[0]![0] as { message: string }).message).toMatch(/^started,ended,distance_km[\s\S]*2026-11-01/);
  });
});
