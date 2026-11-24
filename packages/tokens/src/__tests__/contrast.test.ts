import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseColor, composite, contrastRatio, relativeLuminance, toRgbTriplet } from '../contrast.ts';

const near = (a: number, b: number, eps = 0.01) => assert.ok(Math.abs(a - b) <= eps, `${a} ≉ ${b}`);

test('parses #RGB, #RRGGBB and rgba()', () => {
  assert.deepEqual(parseColor('#fff'), { r: 255, g: 255, b: 255, a: 1 });
  assert.deepEqual(parseColor('#FC6B05'), { r: 252, g: 107, b: 5, a: 1 });
  assert.deepEqual(parseColor('rgba(252,107,5,0.14)'), { r: 252, g: 107, b: 5, a: 0.14 });
  assert.deepEqual(parseColor('rgb(1, 2, 3)'), { r: 1, g: 2, b: 3, a: 1 });
});

test('rejects malformed colours instead of guessing', () => {
  for (const bad of ['red', '#12345', 'rgba(300,0,0,1)', '#GGGGGG', '']) assert.throws(() => parseColor(bad), bad);
});

test('WCAG reference values', () => {
  near(contrastRatio('#FFFFFF', '#000000'), 21);
  near(contrastRatio('#000000', '#000000'), 1);
  near(relativeLuminance({ r: 255, g: 255, b: 255 }), 1);
  // order-independent
  near(contrastRatio('#000000', '#FC6B05'), contrastRatio('#FC6B05', '#000000'));
});

test('DOM Orange: black text passes (7.24), white text fails (2.90)', () => {
  near(contrastRatio('#000000', '#FC6B05'), 7.24);
  near(contrastRatio('#FFFFFF', '#FC6B05'), 2.9);
  assert.ok(contrastRatio('#000000', '#FC6B05') >= 4.5);
  assert.ok(contrastRatio('#FFFFFF', '#FC6B05') < 3);
});

test('translucent colours are composited over their backdrop', () => {
  assert.deepEqual(composite({ r: 255, g: 255, b: 255, a: 0.5 }, { r: 0, g: 0, b: 0 }), { r: 128, g: 128, b: 128 });
  // a 14% orange tint barely changes a black surface → white text on it stays very high contrast
  assert.ok(contrastRatio('#FFFFFF', 'rgba(252,107,5,0.14)', '#0F0F10') > 12);
  // fully transparent background == the backdrop itself
  near(contrastRatio('#FFFFFF', 'rgba(0,0,0,0)', '#FFFFFF'), 1);
});

test('toRgbTriplet produces CSS-variable-ready values and refuses translucent input', () => {
  assert.equal(toRgbTriplet('#FC6B05'), '252 107 5');
  assert.throws(() => toRgbTriplet('rgba(0,0,0,0.5)'));
});
