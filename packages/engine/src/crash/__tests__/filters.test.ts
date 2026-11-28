import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HighPassGravityFilter, PeakWindow, StillnessVarianceTracker } from '../filters.ts';

test('HighPassGravityFilter removes constant 1 g gravity in any orientation', () => {
  const f = new HighPassGravityFilter(0.9);
  let lastMag = 1;
  for (let i = 0; i < 100; i++) {
    // Phone tilted so 1 g is along X/Z diagonal
    const res = f.push(0.6, 0, 0.8);
    lastMag = res.mag;
  }
  assert.ok(lastMag < 0.01, `expected gravity removed, got ${lastMag}`);
});

test('PeakWindow resists an isolated single-sample spike', () => {
  const pw = new PeakWindow();
  assert.equal(pw.push(0.1), 0);
  assert.equal(pw.push(9.5), 0);
  // 3rd sample returns to baseline -> median of [0.1, 9.5, 0.1] = 0.1
  assert.equal(pw.push(0.1), 0.1);
});

test('PeakWindow preserves sustained multi-sample impact', () => {
  const pw = new PeakWindow();
  pw.push(5.0);
  pw.push(6.2);
  const out = pw.push(5.8);
  assert.equal(out, 5.8);
});

test('StillnessVarianceTracker computes low variance when stationary', () => {
  const st = new StillnessVarianceTracker();
  for (let t = 0; t <= 8000; t += 20) {
    st.push(t, 0.01, 8000);
  }
  assert.ok(st.variance() < 0.001);
  assert.ok(st.spanMs() >= 7900);
});

