import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ARRIVED_VISIBLE_MS, handle, type BeaconRow } from './handler.ts';

const NOW = Date.parse('2026-12-10T10:00:00Z');
const TOKEN = 'abcdefghijklmnopqrstuvwx';
const row = (over: Partial<BeaconRow> = {}): BeaconRow => ({ userId: 'u1', expiresAt: '2026-12-10T22:00:00Z', arrivedAt: null, stoppedAt: null, destLat: 35.3, destLng: 74.0, destLabel: 'Naran', lastLat: 34.9, lastLng: 73.9, lastBattery: 80, lastSpeedKmh: 54.3, lastSeenAt: '2026-12-10T09:59:50Z', ...over });
const call = async (r: BeaconRow | null, url = `https://x/f?token=${TOKEN}`, method = 'GET') => {
  const res = await handle(new Request(url, { method }), { now: () => NOW, getBeaconByToken: async () => r, getRiderName: async () => 'Ali' });
  return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, any> | null, headers: res.headers };
};

describe('beacon-track', () => {
  it('an active beacon returns the position, battery and destination, and is never cached', async () => {
    const r = await call(row());
    assert.equal(r.status, 200);
    assert.deepEqual([r.body!.status, r.body!.displayName, r.body!.lat, r.body!.battery, r.body!.destination.label], ['active', 'Ali', 34.9, 80, 'Naran']);
    assert.equal(r.headers.get('Cache-Control'), 'no-store');
  });
  it('no destination: the page just follows the rider', async () => {
    const r = await call(row({ destLabel: null, destLat: null, destLng: null }));
    assert.equal(r.body!.destination, null);
  });
  it('after arrival it says so and returns NO position', async () => {
    const r = await call(row({ arrivedAt: '2026-12-10T09:30:00Z', stoppedAt: '2026-12-10T09:30:00Z' }));
    assert.equal(r.status, 200);
    assert.deepEqual([r.body!.status, r.body!.arrivedAt, r.body!.destination], ['arrived', '2026-12-10T09:30:00Z', { label: 'Naran' }]);
    assert.ok(!('lat' in r.body!) && !('lng' in r.body!));
  });
  it('the "arrived" notice ends after 12 hours', async () => {
    const r = await call(row({ arrivedAt: new Date(NOW - ARRIVED_VISIBLE_MS - 1000).toISOString(), stoppedAt: '2026-12-09T20:00:00Z' }));
    assert.equal(r.status, 410);
  });
  it('a stopped beacon ends: reason "stopped", and no position leaks', async () => {
    const r = await call(row({ stoppedAt: '2026-12-10T09:00:00Z' }));
    assert.equal(r.status, 410);
    assert.equal(r.body!.reason, 'stopped');
    assert.ok(!('lat' in r.body!));
  });
  it('an expired beacon ends: reason "timeout"', async () => {
    const r = await call(row({ expiresAt: '2026-12-10T09:59:00Z' }));
    assert.equal(r.status, 410);
    assert.equal(r.body!.reason, 'timeout');
  });
  it('unknown token 404; bad token 400; other methods 405; preflight 204', async () => {
    assert.equal((await call(null)).status, 404);
    assert.equal((await call(row(), 'https://x/f?token=short')).status, 400);
    assert.equal((await call(row(), 'https://x/f')).status, 400);
    assert.equal((await call(row(), `https://x/f?token=${TOKEN}`, 'POST')).status, 405);
    assert.equal((await call(row(), `https://x/f?token=${TOKEN}`, 'OPTIONS')).status, 204);
  });
});
