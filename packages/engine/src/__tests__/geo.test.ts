import { test } from 'node:test';
import assert from 'node:assert/strict';
import { haversineMeters } from '../geo.ts';

test('zero distance for the same point', () => {
  assert.equal(haversineMeters({ lat: 33.6844, lng: 73.0479 }, { lat: 33.6844, lng: 73.0479 }), 0);
});

test('1° of latitude ≈ 111.2 km', () => {
  const d = haversineMeters({ lat: 0, lng: 0 }, { lat: 1, lng: 0 });
  assert.ok(Math.abs(d - 111_195) < 50, `${d}`);
});

test('Islamabad (Zero Point) → Murree GPO straight-line ≈ 31 km', () => {
  const d = haversineMeters({ lat: 33.6938, lng: 73.0652 }, { lat: 33.9070, lng: 73.3943 });
  assert.ok(d > 30_000 && d < 41_000, `${d}`);
});

test('symmetric', () => {
  const a = { lat: 33.7, lng: 73.0 }, b = { lat: 34.0, lng: 73.4 };
  assert.equal(haversineMeters(a, b), haversineMeters(b, a));
});
