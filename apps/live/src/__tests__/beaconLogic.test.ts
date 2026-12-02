import assert from 'node:assert/strict';
import test from 'node:test';
import { BEACON_POLL_MS, COPY, beaconEndpoint, clockText, distanceKm, movementOf } from '../beaconLogic.ts';

test('the page asks the beacon-track function for the token, URL-encoded', () => {
  assert.equal(beaconEndpoint('https://x.supabase.co', 'ab-_cd'), 'https://x.supabase.co/functions/v1/beacon-track?token=ab-_cd');
  assert.ok(!beaconEndpoint('https://x.supabase.co', 'a b&c').includes('a b&c'));
});

test('straight-line distance: Islamabad to Murree is about 45 km, zero for the same point', () => {
  const km = distanceKm(33.6844, 73.0479, 33.9070, 73.3943);
  assert.ok(km > 38 && km < 48, String(km));
  assert.equal(distanceKm(33.7, 73.0, 33.7, 73.0), 0);
});

test('movement: under 5 km/h is "stopped"; unknown speed says nothing', () => {
  assert.deepEqual(movementOf(54.3), { moving: true, kmh: 54 });
  assert.deepEqual(movementOf(3), { moving: false, kmh: 0 });
  assert.equal(movementOf(null), null);
  assert.equal(movementOf(Number.NaN), null);
});

test('clock text uses a 12-hour clock', () => {
  const d = new Date(2026, 11, 10, 15, 36);
  assert.equal(clockText(d.toISOString()), '3:36 PM');
  assert.equal(clockText(new Date(2026, 11, 10, 0, 5).toISOString()), '12:05 AM');
});

test('wording is factual in both languages: arrival, ended, and that this is not an emergency service', () => {
  assert.equal(COPY.en.arrived('Ali', 'Naran', '3:36 PM'), 'Ali reached Naran safely at 3:36 PM ✓');
  assert.equal(COPY.en.arrived('Ali', null, '3:36 PM'), 'Ali reached their destination safely at 3:36 PM ✓');
  assert.match(COPY.en.away('42', 'Naran'), /straight line/);
  assert.match(COPY.en.note, /not an emergency service/);
  assert.match(COPY.ur.arrived('علی', 'ناران', '3:36 PM'), /ناران/);
  assert.equal(Object.keys(COPY.en).sort().join(), Object.keys(COPY.ur).sort().join());
});

test('polling is gentler than the emergency page', () => assert.ok(BEACON_POLL_MS >= 15_000));
