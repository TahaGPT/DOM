import type { GpsFix } from '@dom/engine';
import city from '@dom/engine/fixtures/gps/city-commute.json';
import { applyDevCommand } from '../commands';
import { locationHub } from '../sensors';
import { getSim } from '../simStore';

jest.mock('../sources/realLocation', () => ({ startRealLocation: jest.fn(() => () => {}) }));
const { startRealLocation } = jest.requireMock('../sources/realLocation') as { startRealLocation: jest.Mock };

beforeEach(() => {
  jest.useFakeTimers();
  applyDevCommand({ type: 'reset' });
});
afterEach(() => jest.useRealTimers());

it('a replayed trace reaches subscribers in timestamp order, with the fixture speeds (not wall-clock speeds)', () => {
  applyDevCommand({ type: 'gps', fixture: 'city-commute', speed: 10, loop: false });
  const got: GpsFix[] = [];
  const off = locationHub.subscribe((f) => got.push(f));
  jest.advanceTimersByTime(10_000); // 10 s at 10× ≈ 100 s of trace
  expect(got.length).toBeGreaterThanOrEqual(95);
  expect(got.length).toBeLessThanOrEqual(102);
  for (let i = 1; i < got.length; i++) expect(got[i]!.t).toBeGreaterThan(got[i - 1]!.t);
  expect(got.map((g) => g.speed)).toEqual(city.fixes.slice(0, got.length).map((f) => f.speed));
  expect(startRealLocation).not.toHaveBeenCalled();
  off();
});

it('switching back to real GPS stops the replay and starts the real source for the same subscribers', () => {
  applyDevCommand({ type: 'gps', fixture: 'city-commute', speed: 1, loop: false });
  const got: GpsFix[] = [];
  const off = locationHub.subscribe((f) => got.push(f));
  jest.advanceTimersByTime(3000);
  const n = got.length;
  applyDevCommand({ type: 'gps-real' });
  jest.advanceTimersByTime(10_000);
  expect(got.length).toBe(n);
  expect(startRealLocation).toHaveBeenCalledTimes(1);
  expect(getSim().location.mode).toBe('real');
  off();
});

it('the source only runs while someone is subscribed', () => {
  applyDevCommand({ type: 'gps', fixture: 'city-commute', speed: 1, loop: false });
  expect(locationHub.snapshot().status).toBe('idle');
  const off = locationHub.subscribe(() => {});
  expect(locationHub.snapshot().status).toBe('running');
  off();
  expect(locationHub.snapshot().status).toBe('idle');
});

it('a crash trace plays once through the motion hub, then motion returns to real sensors', () => {
  const { motionHub } = require('../sensors') as typeof import('../sensors');
  applyDevCommand({ type: 'crash', trace: 'simulated-lowside' });
  let peak = 0;
  const off = motionHub.subscribe((m) => (peak = Math.max(peak, Math.hypot(m.ax, m.ay, m.az))));
  jest.advanceTimersByTime(31_000);
  expect(peak).toBeGreaterThan(4.5);
  expect(getSim().motion.mode).toBe('real');
  off();
});
