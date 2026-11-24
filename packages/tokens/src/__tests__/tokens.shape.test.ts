import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { colors, BRAND_ORANGE_MEASURED } from '../colors.ts';
import { parseColor } from '../contrast.ts';
import { space, target, radius, motion, glow } from '../layout.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const keyPaths = (o: object, prefix = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keyPaths(v, `${prefix}${k}.`) : [`${prefix}${k}`])).sort();

test('dark and Sun themes define exactly the same tokens (nothing missing in either)', () => {
  assert.deepEqual(keyPaths(colors.dark), keyPaths(colors.sun));
});

test('every colour token is a valid colour', () => {
  for (const theme of ['dark', 'sun'] as const) {
    for (const p of keyPaths(colors[theme])) {
      const v = p.split('.').reduce<any>((o, k) => o[k], colors[theme]);
      assert.doesNotThrow(() => parseColor(v), `${theme}.${p} = ${v}`);
    }
  }
});

test('dark-theme brand equals the orange measured from the logo (assets/brand/brand.json, F0.1)', () => {
  const brand = JSON.parse(readFileSync(path.resolve(HERE, '../../../../assets/brand/brand.json'), 'utf8'));
  assert.equal(BRAND_ORANGE_MEASURED, brand.colours.orange.hex);
  assert.equal(colors.dark.brand, brand.colours.orange.hex);
});

test('semantic colours are distinct tokens (brand ≠ sos ≠ caution ≠ ok) in both themes', () => {
  for (const t of ['dark', 'sun'] as const) {
    const c = colors[t];
    const set = new Set([c.brand, c.sos, c.caution, c.ok, c.info].map((v) => v.toUpperCase()));
    assert.equal(set.size, 5, `${t}: semantic colours collide`);
  }
});

test('spacing is a 4-pt scale', () => {
  for (const v of Object.values(space)) assert.equal(v % 4, 0, `${v} is off-grid`);
  assert.deepEqual(Object.values(space), [...Object.values(space)].sort((a, b) => a - b));
});

test('touch targets: app ≥ 48, RideMode ≥ 72, SOS ≥ 96 (Fitts + gloves)', () => {
  assert.ok(target.min >= 48 && target.ride >= 72 && target.sos >= 96);
  assert.ok(target.min < target.ride && target.ride < target.sos);
});

test('motion stays short and functional (150–250 ms; RideMode ≤ 150 ms)', () => {
  for (const v of Object.values(motion.duration)) assert.ok(v >= 150 && v <= 250, `${v}ms`);
  assert.ok(motion.rideModeMaxDuration <= 150);
  assert.equal(motion.easing.standard.length, 4);
});

test('radius ladder is increasing and glow follows the theme brand colour', () => {
  assert.ok(radius.sm < radius.md && radius.md < radius.lg && radius.lg < radius.pill);
  assert.equal(glow('dark').shadowColor, colors.dark.brand);
  assert.equal(glow('sun').shadowColor, colors.sun.brand);
  assert.equal(glow('dark', 'none').shadowOpacity, 0);
});
