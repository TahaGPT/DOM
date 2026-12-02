import { fireEvent, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { renderUI } from '@test/render';
import { HomeFeed } from '../HomeFeed';
import type { RideCards } from '../useRideCards';
import type { RideCard } from '../types';

jest.mock('expo-router', () => ({ router: { push: jest.fn(), navigate: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

const card = (id: string): RideCard => ({ id, userId: 'u2', name: 'Bilal Biker', avatarUrl: null, startedAt: new Date().toISOString(), title: `Ride ${id}`, distanceM: 10000, movingS: 1800, avgKmh: 40, elevGainM: 10, route: null, revCount: 0, revved: false, isMine: false });
const feed = (over: Partial<RideCards> = {}): RideCards => ({ cards: [card('a'), card('b'), card('c'), card('d'), card('e')], loading: false, failed: false, hasMore: false, refresh: jest.fn(async () => {}), loadMore: jest.fn(async () => {}), replace: jest.fn(), ...over });

describe('Home feed', () => {
  it('shows every ride loaded, not just the first few', async () => {
    await renderUI(<HomeFeed feed={feed()} />);
    for (const id of ['a', 'b', 'c', 'd', 'e']) expect(screen.getByTestId(`feed-card-${id}`)).toBeTruthy();
  });

  it('at the end of the feed it says so and offers Discover; the button does what the swipe does', async () => {
    await renderUI(<HomeFeed feed={feed()} />);
    expect(screen.getByText("You're all caught up")).toBeTruthy();
    await fireEvent.press(screen.getByTestId('home-feed-discover'));
    expect(router.navigate).toHaveBeenCalledWith('/(tabs)/rides');
  });

  it('while more rides can load there is no end card (the swipe would just keep scrolling)', async () => {
    await renderUI(<HomeFeed feed={feed({ hasMore: true })} />);
    expect(screen.queryByTestId('home-feed-end')).toBeNull();
  });

  it('while loading, no end card yet', async () => {
    await renderUI(<HomeFeed feed={feed({ cards: [], loading: true, hasMore: false })} />);
    expect(screen.queryByTestId('home-feed-end')).toBeNull();
  });

  it('following nobody: it explains how to start and still offers Discover', async () => {
    await renderUI(<HomeFeed feed={feed({ cards: [] })} />);
    expect(screen.getByText('Follow riders you ride with')).toBeTruthy();
    expect(screen.getByTestId('home-feed-discover')).toBeTruthy();
  });

  it('a failed load says so with a way to retry, and does not claim the feed ended', async () => {
    const f = feed({ cards: [], failed: true });
    await renderUI(<HomeFeed feed={f} />);
    expect(screen.getByTestId('home-feed-failed')).toBeTruthy();
    expect(screen.queryByTestId('home-feed-end')).toBeNull();
    await fireEvent.press(screen.getByText('Try again'));
    expect(f.refresh).toHaveBeenCalled();
  });

  it('People stays one tap away', async () => {
    await renderUI(<HomeFeed feed={feed()} />);
    await fireEvent.press(screen.getByTestId('home-people'));
    expect(router.push).toHaveBeenCalledWith('/people');
  });
});
