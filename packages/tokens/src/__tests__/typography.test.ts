import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textStyles, fontFamily, fontManifest, forLanguage, MIN_FONT_SIZE, MAX_FONT_SCALE } from '../typography.ts';

test('no text style is smaller than the 12px minimum', () => {
  for (const [name, s] of Object.entries(textStyles)) assert.ok(s.fontSize >= MIN_FONT_SIZE, `${name} = ${s.fontSize}`);
});

test('line heights are never tighter than the font size (no clipped ascenders)', () => {
  for (const [name, s] of Object.entries(textStyles)) assert.ok(s.lineHeight >= s.fontSize, name);
});

test('HUD and stat numerals use tabular figures (Barlow digits are proportional by default)', () => {
  for (const name of ['hudXl', 'hudL', 'display'] as const) {
    assert.deepEqual(textStyles[name].fontVariant, ['tabular-nums'], name);
  }
});

test('HUD ignores OS font scaling; every other style honours it up to 2.0×', () => {
  assert.equal(textStyles.hudXl.allowFontScaling, false);
  assert.equal(textStyles.hudL.allowFontScaling, false);
  for (const name of ['display', 'h1', 'h2', 'body', 'label', 'caption'] as const) {
    assert.equal(textStyles[name].allowFontScaling, true, name);
    assert.equal(textStyles[name].maxFontSizeMultiplier, MAX_FONT_SCALE, name);
  }
});

test('the RideMode speed is the largest text in the system', () => {
  const sizes = Object.values(textStyles).map((s) => s.fontSize);
  assert.equal(textStyles.hudXl.fontSize, Math.max(...sizes));
});

test('every family used by a text style is in the font manifest Part B must load', () => {
  const loaded = new Set(Object.values(fontManifest).flat());
  for (const [name, s] of Object.entries(textStyles)) assert.ok(loaded.has(s.fontFamily), `${name}: ${s.fontFamily} not loaded`);
  for (const fam of Object.values(fontFamily)) assert.ok(loaded.has(fam), `${fam} declared but never loaded`);
});

test('Urdu: Nastaliq font, +10% size, taller lines; numerals stay Latin', () => {
  const ur = forLanguage('body', 'ur');
  assert.equal(ur.fontFamily, fontFamily.urduRegular);
  assert.equal(ur.fontSize, Math.round(16 * 1.1));
  assert.ok(ur.lineHeight >= Math.round(24 * 1.3));
  assert.equal(forLanguage('h1', 'ur').fontFamily, fontFamily.urduSemiBold);
  assert.deepEqual(forLanguage('hudXl', 'ur'), textStyles.hudXl);
  assert.deepEqual(forLanguage('body', 'en'), textStyles.body);
});
