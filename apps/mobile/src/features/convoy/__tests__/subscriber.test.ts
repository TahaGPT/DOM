import { parsePos, type PosMessage } from '../protocol';
import { applyPos, isStale, keepSharers, positionAgeMs } from '../subscriber';

const msg = (uid: string, sentAt: number, over: Partial<PosMessage> = {}): PosMessage => ({ uid, sentAt, fixAgeMs: 0, lat: 33.7, lng: 73.05, speed: 5, heading: 0, acc: 10, battery: 50, ...over });

it('keeps only the newest position per rider and ignores late messages', () => {
  let r = applyPos({}, msg('a', 100, { lat: 1 }), 5000);
  r = applyPos(r, msg('a', 200, { lat: 2 }), 6000);
  r = applyPos(r, msg('a', 150, { lat: 9 }), 7000);
  expect(Object.keys(r)).toEqual(['a']);
  expect(r.a!.lat).toBe(2);
});

it('age counts how old the fix was when sent, so staleness is honest without comparing phone clocks', () => {
  const r = applyPos({}, msg('a', 100, { fixAgeMs: 25_000 }), 10_000).a!;
  expect(positionAgeMs(r, 14_000)).toBe(29_000);
  expect(isStale(r, 14_000)).toBe(false);
  expect(isStale(r, 17_000)).toBe(true);
});

it('drops riders the server no longer lists as sharing', () => {
  const r = applyPos(applyPos({}, msg('a', 1), 0), msg('b', 1), 0);
  expect(Object.keys(keepSharers(r, ['b']))).toEqual(['b']);
});

it('refuses malformed or impossible positions from the channel', () => {
  expect(parsePos(null)).toBeNull();
  expect(parsePos({ uid: 'a', sentAt: 1, fixAgeMs: 0, lat: 200, lng: 0 })).toBeNull();
  expect(parsePos({ uid: 'a', sentAt: 1, fixAgeMs: 0, lat: '33', lng: 73 })).toBeNull();
  expect(parsePos({ uid: 'a', sentAt: 1, fixAgeMs: -5, lat: 33, lng: 73, battery: 900 })).toMatchObject({ fixAgeMs: 0, battery: null, speed: -1 });
});
