import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Share } from 'react-native';
import { renderUI } from '@test/render';
import WrappedScreen from '@/app/you/wrapped';
import { CARDS, WrappedStory } from '../WrappedStory';
import type { Wrapped } from '../wrapped';

jest.mock('@/features/shell/Header', () => ({ Header: ({ title }: { title: string }) => { const { Text } = require('react-native'); return <Text>{title}</Text>; } }));
const mockRides: { value: unknown[] } = { value: [] };
jest.mock('@/features/stats/useRideStats', () => ({ useRideActivities: () => ({ rides: mockRides.value, loading: false }) }));

const w: Wrapped = { year: 2026, rides: 42, km: 3120.4, hours: 88.5, avgKmPerRide: 74.3, activeDays: 37, longest: { km: 212.6, day: '2026-06-14' }, busiestMonth: { month: 5, km: 640.2 }, longestStreak: 4 };
const ride = (startedAt: string, km: number, simulated = false) => ({ clientId: startedAt, bikeId: null, eventId: null, mode: 'solo', startedAt, endedAt: startedAt, distanceM: km * 1000, movingS: 3600, avgKmh: km, maxKmh: 99, elevGainM: 0, polyline: '', simulated, queueItemId: null });

describe('Wrapped story', () => {
  it('six cards, one fact each, moved with Next and Back, never on a timer', async () => {
    await renderUI(<WrappedStory wrapped={w} />);
    expect(CARDS).toBe(6);
    expect(screen.getByTestId('wrapped-progress')).toHaveTextContent('1 of 6');
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent('Your 2026 on two wheels');
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent(/kilometres ridden\. About 74\.3 km a ride\./);
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent('88.5 hours in the saddle, over 37 days.');
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent(/Your longest ride, on 14 June\./);
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent('Your busiest month: 640 km.');
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-progress')).toHaveTextContent('6 of 6');
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent(/longest run of days in a row/);
    await fireEvent.press(screen.getByTestId('wrapped-back'));
    expect(screen.getByTestId('wrapped-progress')).toHaveTextContent('5 of 6');
  });

  it('Back is blocked on the first card with a reason; the last card offers Share instead of Next', async () => {
    await renderUI(<WrappedStory wrapped={w} />);
    expect(screen.getByTestId('wrapped-back')).toBeDisabled();
    expect(screen.queryByTestId('wrapped-share')).toBeNull();
    for (let i = 0; i < CARDS - 1; i++) await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.queryByTestId('wrapped-next')).toBeNull();
    expect(screen.getByTestId('wrapped-share')).toBeTruthy();
    expect(screen.getByText('Ride safe. See you on the road.')).toBeTruthy();
  });

  it('Share sends plain facts: distance, rides, hours, days. No speed, no ranking.', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
    await renderUI(<WrappedStory wrapped={w} />);
    for (let i = 0; i < CARDS - 1; i++) await fireEvent.press(screen.getByTestId('wrapped-next'));
    await fireEvent.press(screen.getByTestId('wrapped-share'));
    const msg = (share.mock.calls[0]![0] as { message: string }).message;
    expect(msg).toBe('My 2026 on DOM: 3120.4 km over 42 rides, 88.5 hours in the saddle, 37 days riding. Ride safe.');
    expect(msg).not.toMatch(/km\/h|fastest|top speed|rank/i);
    share.mockRestore();
  });

  it('a year with no longest ride or busiest month still reads sensibly', async () => {
    await renderUI(<WrappedStory wrapped={{ ...w, rides: 0, km: 0, longest: null, busiestMonth: null }} />);
    for (let i = 0; i < 3; i++) await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-line')).toHaveTextContent('No longest ride yet.');
  });
});

describe('Wrapped screen', () => {
  it('with no rides it says what to do', async () => {
    mockRides.value = [];
    await renderUI(<WrappedScreen />);
    expect(screen.getByText('No rides to look back on yet')).toBeTruthy();
  });

  it('shows the newest year with rides, can switch years, and never counts simulated rides', async () => {
    mockRides.value = [ride('2026-02-01T08:00:00Z', 100), ride('2026-02-02T08:00:00Z', 50), ride('2026-03-01T08:00:00Z', 400, true), ride('2025-06-01T08:00:00Z', 30)];
    await renderUI(<WrappedScreen />);
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-card-1')).toHaveTextContent(/150/);
    await fireEvent.press(screen.getByTestId('wrapped-year-2025'));
    await waitFor(() => expect(screen.getByTestId('wrapped-line')).toHaveTextContent('Your 2025 on two wheels'));
    await fireEvent.press(screen.getByTestId('wrapped-next'));
    expect(screen.getByTestId('wrapped-card-1')).toHaveTextContent(/30/);
  });
});
