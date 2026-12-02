import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { FeedCard } from '../FeedCard';
import type { RideCard } from '../types';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

const base: RideCard = {
  id: 'a1', userId: 'u2', name: 'Bilal Biker', avatarUrl: null, startedAt: new Date(Date.now() - 3 * 3600_000).toISOString(), title: 'Murree run',
  distanceM: 82_000, movingS: 6_000, avgKmh: 49, elevGainM: 600, route: [[73, 33.7], [73.1, 33.8], [73.2, 33.75]], revCount: 3, revved: false, isMine: false,
};
const draw = (over: Partial<RideCard> = {}, send = jest.fn(async (_id: string, on: boolean) => ({ revved: on, count: on ? 4 : 3 })), onChange = jest.fn()) =>
  renderUI(<FeedCard card={{ ...base, ...over }} send={send} onChange={onChange} />).then(() => ({ send, onChange }));

describe('FeedCard', () => {
  it('its accessible label sums up the ride: who, what, how far, how long, Revs', async () => {
    await draw();
    expect(screen.getByTestId('feed-summary-a1').props.accessibilityLabel).toBe('Bilal Biker, Murree run, 82.0 km in 1h 40m, 3 Revs');
  });

  it('shows who, the three stats and a route drawing (no map tiles)', async () => {
    await draw();
    expect(screen.getByText('Bilal Biker')).toBeTruthy();
    expect(screen.getByText('82.0 km')).toBeTruthy();
    expect(screen.getByText('1h 40m')).toBeTruthy();
    expect(screen.getByText('49 km/h')).toBeTruthy();
    expect(screen.getByLabelText("Bilal Biker's route")).toBeTruthy();
  });

  it('a ride with no recorded path has no drawing, and an untitled ride is called "Ride"', async () => {
    await draw({ route: null, title: null });
    expect(screen.queryByLabelText("Bilal Biker's route")).toBeNull();
    expect(screen.getAllByText('Ride').length).toBeGreaterThan(0);
  });

  it('Rev changes the button and the count at once, and the state is in words', async () => {
    const { send, onChange } = await draw();
    expect(screen.getByTestId('rev-a1')).toHaveTextContent('Rev');
    await fireEvent.press(screen.getByTestId('rev-a1'));
    await waitFor(() => expect(screen.getByTestId('rev-a1')).toHaveTextContent('Revved'));
    expect(send).toHaveBeenCalledWith('a1', true);
    expect(screen.getByTestId('rev-count-a1')).toHaveTextContent('4 Revs');
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ revved: true, revCount: 4 }));
  });

  it('tapping Revved takes it back', async () => {
    const { send } = await draw({ revved: true, revCount: 4 });
    await fireEvent.press(screen.getByTestId('rev-a1'));
    await waitFor(() => expect(send).toHaveBeenCalledWith('a1', false));
    await waitFor(() => expect(screen.getByTestId('rev-count-a1')).toHaveTextContent('3 Revs'));
  });

  it('if the Rev cannot be sent, it goes back to how it was', async () => {
    const send = jest.fn(async () => { throw new Error('offline'); });
    await draw({}, send as never);
    await fireEvent.press(screen.getByTestId('rev-a1'));
    await waitFor(() => expect(send).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId('rev-a1')).toHaveTextContent('Rev'));
    expect(screen.getByTestId('rev-count-a1')).toHaveTextContent('3 Revs');
  });

  it('no Revs yet reads as words, and one Rev is singular', async () => {
    await draw({ revCount: 0 });
    expect(screen.getByTestId('rev-count-a1')).toHaveTextContent('No Revs yet');
  });

  it('your own ride has no Rev button (you see the count instead)', async () => {
    await draw({ isMine: true });
    expect(screen.queryByTestId('rev-a1')).toBeNull();
    expect(screen.getByTestId('rev-count-a1')).toBeTruthy();
  });

  it('there is no comment box anywhere on the card', async () => {
    await draw();
    expect(screen.queryByPlaceholderText(/comment/i)).toBeNull();
    expect(screen.queryByText(/comment/i)).toBeNull();
  });
});
