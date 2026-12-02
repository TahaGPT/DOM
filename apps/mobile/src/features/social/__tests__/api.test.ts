import { readFileSync } from 'node:fs';
import path from 'node:path';
import { block, cardFromRow, eventFromRow, fetchRideCards, follow, PAGE_SIZE, routeFrom, setRev, unfollow } from '../api';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
const sb = (v: unknown) => jest.requireMock('@/lib/supabase').getSupabase.mockReturnValue(v);

const row = (over: Record<string, unknown> = {}) => ({
  id: 'a1', user_id: 'u2', display_name: ' Bilal Biker ', avatar_url: null, started_at: '2026-12-01T08:00:00Z', title: 'Murree run',
  distance_m: 82000, moving_s: 6000, avg_kmh: '49.2', elev_gain_m: 600, route: [[73, 33.7], [73.1, 33.8]], rev_count: 3, revved: true, is_mine: false, ...over,
});

describe('mapping server rows', () => {
  it('a ride card keeps its numbers (numeric strings become numbers) and trims the name', () => {
    expect(cardFromRow(row())).toMatchObject({ id: 'a1', userId: 'u2', name: 'Bilal Biker', avgKmh: 49.2, distanceM: 82000, revCount: 3, revved: true, isMine: false });
  });
  it('a rider with no name shows as "Rider", a ride with no path has no route', () => {
    const c = cardFromRow(row({ display_name: null, route: null }));
    expect(c.name).toBe('Rider');
    expect(c.route).toBeNull();
  });
  it('a route needs at least 2 good points; bad points are dropped', () => {
    expect(routeFrom([[1, 2]])).toBeNull();
    expect(routeFrom([[1, 2], ['x', 3], [4, 5]])).toEqual([[1, 2], [4, 5]]);
    expect(routeFrom('nope')).toBeNull();
  });
  it('social events map for both kinds', () => {
    expect(eventFromRow({ kind: 'follower', at: 't', user_id: 'u', display_name: 'Ali' })).toEqual({ kind: 'follower', at: 't', userId: 'u', name: 'Ali' });
    expect(eventFromRow({ kind: 'revs', at: 't', user_id: 'u', display_name: 'Ali', activity_id: 'a', title: null, others: 2 })).toMatchObject({ kind: 'revs', activityId: 'a', others: 2 });
  });
});

describe('talking to the server', () => {
  it('paging: a full page returns a cursor on its last card; a short page ends the list', async () => {
    const full = Array.from({ length: PAGE_SIZE }, (_, i) => row({ id: `a${i}`, started_at: `2026-12-01T${String(10 - Math.floor(i / 3)).padStart(2, '0')}:00:00Z` }));
    const rpc = jest.fn(async () => ({ data: full, error: null }));
    sb({ rpc });
    const page = await fetchRideCards('following', null, null);
    expect(page.next).toEqual({ before: full[PAGE_SIZE - 1]!.started_at, beforeId: `a${PAGE_SIZE - 1}` });
    expect(rpc).toHaveBeenCalledWith('ride_cards', { p_scope: 'following', p_user: null, p_before: null, p_before_id: null, p_limit: PAGE_SIZE });
    rpc.mockResolvedValueOnce({ data: [row()], error: null });
    expect((await fetchRideCards('user', 'u2', page.next)).next).toBeNull();
  });
  it('a failed call throws (so the screen can say so)', async () => {
    sb({ rpc: async () => ({ data: null, error: { message: 'boom' } }) });
    await expect(fetchRideCards('following', null, null)).rejects.toThrow('boom');
  });
  it('setRev returns the server\'s truth', async () => {
    const rpc = jest.fn(async () => ({ data: [{ revved: true, rev_count: 9 }], error: null }));
    sb({ rpc });
    expect(await setRev('a1', true)).toEqual({ revved: true, count: 9 });
    expect(rpc).toHaveBeenCalledWith('set_rev', { p_activity: 'a1', p_on: true });
  });
  it('following or blocking someone twice is fine; other errors are not', async () => {
    const insert = jest.fn(async () => ({ error: { code: '23505', message: 'dup' } }));
    sb({ from: () => ({ insert }) });
    await expect(follow('me', 'u2')).resolves.toBeUndefined();
    await expect(block('me', 'u2')).resolves.toBeUndefined();
    insert.mockResolvedValueOnce({ error: { code: '42501', message: 'denied' } } as never);
    await expect(follow('me', 'u2')).rejects.toThrow('denied');
  });
  it('unfollow deletes only your own row', async () => {
    const eq2 = jest.fn(async () => ({ error: null }));
    const eq1 = jest.fn(() => ({ eq: eq2 }));
    sb({ from: () => ({ delete: () => ({ eq: eq1 }) }) });
    await unfollow('me', 'u2');
    expect(eq1).toHaveBeenCalledWith('follower_id', 'me');
    expect(eq2).toHaveBeenCalledWith('followee_id', 'u2');
  });
});

describe('what is deliberately NOT here', () => {
  const dir = path.join(__dirname, '..');
  // code only: the explanatory comments may say "no comments"
  const strip = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const src = ['api.ts', 'FeedCard.tsx', 'HomeFeed.tsx'].map((f) => strip(readFileSync(path.join(dir, f), 'utf8'))).join('\n');
  it('never reads the raw (untrimmed) ride polyline: the feed uses the server-trimmed route only', () => {
    expect(src).not.toMatch(/\bpolyline\b/);
  });
  it('has no comments feature', () => {
    expect(src.toLowerCase()).not.toMatch(/comment/);
  });
});
