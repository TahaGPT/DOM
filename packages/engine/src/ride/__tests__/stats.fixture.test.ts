import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { computeRideStats } from '../stats.ts';
import type { GpsFixture } from '../../sim/types.ts';

const isbMurree = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../../../fixtures/gps/isb-murree-solo.json'), 'utf8'),
) as GpsFixture;

describe('ride/stats fixture', () => {
  it('computes isb-murree-solo.json distance within 2% of 38.9 km reference', () => {
    const REFERENCE_M = 38_900;
    const stats = computeRideStats(isbMurree.fixes);
    const errRatio = Math.abs(stats.distanceM - REFERENCE_M) / REFERENCE_M;
    assert.ok(errRatio <= 0.02, `expected <= 2% error vs ${REFERENCE_M} m, got ${stats.distanceM} m (${(errRatio * 100).toFixed(2)}%)`);
  });
});

