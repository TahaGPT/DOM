import { test } from 'node:test';
import assert from 'node:assert/strict';
import { themeVars, tailwindPreset } from '../tailwind.ts';
import { colors } from '../colors.ts';
import { space, target } from '../layout.ts';

test('theme variables exist for every colour token, in both themes, with the same names', () => {
  const dark = themeVars('dark'), sun = themeVars('sun');
  assert.deepEqual(Object.keys(dark).sort(), Object.keys(sun).sort());
  const expected = Object.keys(colors.dark).filter((k) => k !== 'map').length + Object.keys(colors.dark.map).length;
  assert.equal(Object.keys(dark).length, expected);
});

test('opaque colours become "R G B" triplets; translucent ones pass through as rgba()', () => {
  const v = themeVars('dark');
  assert.equal(v['--dom-brand'], '252 107 5');
  assert.equal(v['--dom-bg'], '0 0 0');
  assert.match(v['--dom-brandTint']!, /^rgba\(/);
  assert.equal(themeVars('sun')['--dom-bg'], '255 255 255');
});

test('Tailwind preset maps colours to CSS variables (theme switch = variable swap)', () => {
  const c = tailwindPreset().theme.extend.colors as Record<string, string>;
  assert.equal(c.brand, 'rgb(var(--dom-brand) / <alpha-value>)');
  assert.equal(c.brandTint, 'var(--dom-brandTint)');
  assert.equal(c['map-land'], 'rgb(var(--dom-map-land) / <alpha-value>)');
  // no raw hex in the preset — colours only ever come from the variables
  assert.ok(Object.values(c).every((v) => !/#[0-9a-f]{3,6}/i.test(v)));
});

test('Tailwind preset exposes spacing, targets, radius, fonts and type sizes from tokens', () => {
  const e = tailwindPreset().theme.extend;
  assert.equal(e.spacing['4'], `${space[4]}px`);
  assert.equal(e.minHeight.target, `${target.min}px`);
  assert.equal(e.minHeight['target-sos'], `${target.sos}px`);
  assert.equal(e.borderRadius.pill, '999px');
  assert.deepEqual(e.fontFamily.hudBold, ['BarlowCondensed_700Bold']);
  assert.deepEqual(e.fontSize.body, ['16px', { lineHeight: '24px' }]);
});
