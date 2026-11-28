import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createAutoPauseState, stepAutoPause } from '../autoPause.ts';
import { computeRideStats } from '../stats.ts';
import type { GpsFixture } from '../../sim/types.ts';

const stopAndGo = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../../../fixtures/gps/stop-and-go.json'), 'utf8'),
) as GpsFixture;

describe('ride/autoPause', () => {
  it('pauses only after speed < 3 km/h for 60 s and resumes after speed > 8 km/h for 5 s', () => {
    let state = createAutoPauseState();

    // 30 s stop does NOT pause
    for (let t = 0; t <= 30_000; t += 5000) {
      state = stepAutoPause(state, 0, t).state;
    }
    assert.equal(state.status, 'moving');

    // Moving again resets timer
    state = stepAutoPause(state, 5, 35_000).state;
    assert.equal(state.status, 'moving');
    assert.equal(state.pendingSinceMs, null);

    // 60 s stop DOES pause
    let changed = false;
    for (let t = 40_000; t <= 100_000; t += 10_000) {
      const res = stepAutoPause(state, 0.2, t);
      state = res.state;
      if (res.changed) changed = true;
    }
    assert.equal(changed, true);
    assert.equal(state.status, 'paused');

    // Brief 3 s creep > 8 km/h does NOT resume
    state = stepAutoPause(state, 3, 101_000).state;
    state = stepAutoPause(state, 3, 104_000).state;
    assert.equal(state.status, 'paused');

    // Sustained > 8 km/h for 5 s DOES resume
    state = stepAutoPause(state, 3, 106_000).state;
    assert.equal(state.status, 'moving');
  });

  it('does not flap on stop-and-go.json (brief stops stay moving; total elapsed > 0)', () => {
    let transitions = 0;
    let state = createAutoPauseState();
    for (const fix of stopAndGo.fixes) {
      const res = stepAutoPause(state, fix.speed, fix.t);
      state = res.state;
      if (res.changed) transitions += 1;
    }
    // stop-and-go.json has short traffic stops (< 60 s), so auto-pause must not flap
    assert.equal(transitions, 0);
    const stats = computeRideStats(stopAndGo.fixes);
    assert.ok(stats.movingMs > 0);
  });
});

