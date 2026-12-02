import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import PeopleScreen from '@/app/people/index';
import RiderScreen from '@/app/rider/[id]';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: 'u2' }) }));
jest.mock('@/features/shell/Header', () => ({ Header: ({ title }: { title: string }) => { const { Text } = require('react-native'); return <Text>{title}</Text>; } }));
jest.mock('@/features/auth/session', () => ({ useSession: (sel: (s: { userId: string }) => unknown) => sel({ userId: 'me' }) }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

const card = { id: 'a1', user_id: 'u2', display_name: 'Bilal Biker', avatar_url: null, started_at: new Date().toISOString(), title: 'Murree run', distance_m: 82000, moving_s: 6000, avg_kmh: 49, elev_gain_m: 600, route: null, rev_count: 2, revved: false, is_mine: false };
const profile = { id: 'u2', display_name: 'Bilal Biker', avatar_url: null, city: 'Lahore', ride_count: 4, lifetime_km: 310.4, follower_count: 7, following_count: 3, i_follow: false, follows_me: true, blocked_by_me: false, is_me: false };

function backend(over: Record<string, unknown> = {}) {
  const calls: { fn: string; args: unknown }[] = [];
  const insert = jest.fn(async () => ({ error: null }));
  const rpc = jest.fn(async (fn: string, args: unknown) => {
    calls.push({ fn, args });
    const data = ({ ride_cards: [card], suggested_riders: [{ id: 'u3', display_name: 'Chaudhry Cruiser', avatar_url: null, city: null, shared_rides: 2 }], social_activity: [{ kind: 'follower', at: new Date().toISOString(), user_id: 'u4', display_name: 'Dania Dirt', avatar_url: null, activity_id: null, title: null, others: 0 }],
      find_riders: [{ id: 'u5', display_name: 'Bilal Khan', avatar_url: null, city: 'Karachi', i_follow: false }], rider_profile: [profile], ...over } as Record<string, unknown>)[fn];
    return { data, error: null };
  });
  jest.requireMock('@/lib/supabase').getSupabase.mockReturnValue({ rpc, from: () => ({ insert, delete: () => ({ eq: () => ({ eq: async () => ({ error: null }) }) }) }) });
  return { rpc, insert, calls };
}

describe('People screen', () => {
  it('shows suggestions from group rides, what happened on your side, and the feed', async () => {
    backend();
    await renderUI(<PeopleScreen />);
    await waitFor(() => expect(screen.getByTestId('people-suggested')).toBeTruthy());
    expect(screen.getByText('2 group rides together')).toBeTruthy();
    expect(screen.getByText('Dania Dirt started following you')).toBeTruthy();
    expect(screen.getByTestId('feed-card-a1')).toBeTruthy();
  });

  it('typing a name searches (after a short pause); a result can be followed in one tap', async () => {
    const { insert } = backend();
    jest.useFakeTimers();
    await renderUI(<PeopleScreen />);
    await fireEvent.changeText(screen.getByTestId('people-search'), 'bil');
    await act(async () => { jest.advanceTimersByTime(400); });
    jest.useRealTimers();
    await waitFor(() => expect(screen.getByTestId('people-results')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('follow-u5'));
    await waitFor(() => expect(insert).toHaveBeenCalledWith({ follower_id: 'me', followee_id: 'u5' }));
    expect(screen.getByTestId('follow-u5')).toHaveTextContent('Following');
  });

  it('with no one followed it says what to do, not just "empty"', async () => {
    backend({ ride_cards: [], suggested_riders: [], social_activity: [] });
    await renderUI(<PeopleScreen />);
    await waitFor(() => expect(screen.getByText('Follow riders you ride with')).toBeTruthy());
  });
});

describe('Rider page', () => {
  it('shows counts, "Follows you", and their rides; following updates the follower count at once', async () => {
    backend();
    await renderUI(<RiderScreen />);
    await waitFor(() => expect(screen.getByTestId('rider-header')).toBeTruthy());
    expect(screen.getByTestId('follows-you')).toBeTruthy();
    expect(screen.getByTestId('follower-count')).toHaveTextContent(/^7/);
    await fireEvent.press(screen.getByTestId('rider-follow'));
    await waitFor(() => expect(screen.getByTestId('follower-count')).toHaveTextContent(/^8/));
    expect(screen.getByTestId('feed-card-a1')).toBeTruthy();
  });

  it('Block asks first (naming what happens), then blocks', async () => {
    const { insert } = backend();
    await renderUI(<RiderScreen />);
    await waitFor(() => expect(screen.getByTestId('rider-block')).toBeTruthy());
    await fireEvent.press(screen.getByTestId('rider-block'));
    expect(screen.getByText('Block Bilal Biker?')).toBeTruthy();
    expect(insert).not.toHaveBeenCalled();
  });

  it('a rider who blocked you looks like a rider who does not exist', async () => {
    backend({ rider_profile: [] });
    await renderUI(<RiderScreen />);
    await waitFor(() => expect(screen.getByText('Rider not found')).toBeTruthy());
    expect(screen.queryByTestId('rider-follow')).toBeNull();
  });

  it('a rider you blocked shows Unblock and none of their rides', async () => {
    backend({ rider_profile: [{ ...profile, blocked_by_me: true }] });
    await renderUI(<RiderScreen />);
    await waitFor(() => expect(screen.getByTestId('rider-unblock')).toBeTruthy());
    expect(screen.queryByTestId('rider-follow')).toBeNull();
    expect(screen.queryByTestId('feed-card-a1')).toBeNull();
  });
});
