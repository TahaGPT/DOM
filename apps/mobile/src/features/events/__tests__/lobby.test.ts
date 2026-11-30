import { canStartNow, classifyLobbyError, estimateEtaMin, lobbyOpen, lobbySections, notHereNames, type LobbyRider } from '../lobby';
import { shouldAutoCheckIn } from '../geofence';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('@/sim/sensors', () => ({ locationHub: { subscribe: jest.fn(() => () => {}) } }));

const start = Date.parse('2026-12-05T02:00:00Z');
const ev = { status: 'published' as const, startsAt: new Date(start).toISOString() };
const rider = (userId: string, over: Partial<LobbyRider> = {}): LobbyRider => ({ userId, displayName: userId, role: 'rider', checkedInAt: null, onTheWayEta: null, ...over });

it('the lobby opens 60 min before and the ride can start 15 min before', () => {
  expect(lobbyOpen(ev, start - 61 * 60_000)).toBe(false);
  expect(lobbyOpen(ev, start - 59 * 60_000)).toBe(true);
  expect(lobbyOpen(ev, start + 13 * 3_600_000)).toBe(false);
  expect(lobbyOpen({ ...ev, status: 'live' }, start + 13 * 3_600_000)).toBe(true);
  expect(lobbyOpen({ ...ev, status: 'cancelled' }, start)).toBe(false);
  expect(canStartNow(ev, start - 16 * 60_000)).toBe(false);
  expect(canStartNow(ev, start - 15 * 60_000)).toBe(true);
});

it('groups riders (Lead and Sweep first) and names everyone not here yet', () => {
  const riders = [
    rider('Usman'),
    rider('Sara', { checkedInAt: 'x' }),
    rider('Hamza', { checkedInAt: 'x', role: 'lead' }),
    rider('Late', { onTheWayEta: '2026-12-05T02:20:00Z' }),
    rider('Soon', { onTheWayEta: '2026-12-05T02:05:00Z' }),
  ];
  const s = lobbySections([...riders]);
  expect(s.here.map((r) => r.userId)).toEqual(['Hamza', 'Sara']);
  expect(s.onTheWay.map((r) => r.userId)).toEqual(['Soon', 'Late']);
  expect(s.missing.map((r) => r.userId)).toEqual(['Usman']);
  expect(notHereNames(riders, 'Rider')).toEqual(['Usman', 'Late', 'Soon']);
});

it('auto check-in only inside 150 m with a usable GPS fix', () => {
  const meet = { lat: 33.7, lng: 73.05 };
  expect(shouldAutoCheckIn({ lat: 33.7012, lng: 73.05, acc: 12 }, meet)).toBe(true); // ~133 m
  expect(shouldAutoCheckIn({ lat: 33.7016, lng: 73.05, acc: 12 }, meet)).toBe(false); // ~178 m
  expect(shouldAutoCheckIn({ lat: 33.7, lng: 73.05, acc: 400 }, meet)).toBe(false);
});

it('estimates the ride-in time and explains server refusals', () => {
  expect(estimateEtaMin(2400)).toBe(8);
  expect(estimateEtaMin(10)).toBe(1);
  expect(classifyLobbyError({ message: 'CODE_EXPIRED' })).toBe('codeExpired');
  expect(classifyLobbyError({ message: 'START_TOO_EARLY' })).toBe('tooEarly');
  expect(classifyLobbyError(new TypeError('Network request failed'))).toBe('offline');
});
