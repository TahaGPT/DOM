import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { composite, contrastRatio, parseColor, relativeLuminance, THRESHOLDS } from '../contrast.ts';
import { colors } from '../colors.ts';
import { GLASS_BACKDROP, glassExtras, glassOverrides } from '../glass.ts';

const dark = { ...colors.dark, ...glassOverrides } as typeof colors.dark; // the colours the screen actually uses while glass is on
const json = JSON.parse(readFileSync(new URL('../../../../assets/brand/glass-bg.json', import.meta.url), 'utf8')) as { peakLuminance: number; peakLuminanceLimit: number; peakColor: string };

/** `fill` over an opaque colour, as an opaque hex-like triplet (the same maths the screen does) */
const over = (fill: string, under: string): string => {
  const c = composite(parseColor(fill), parseColor(under));
  return `rgba(${c.r},${c.g},${c.b},1)`;
};

test('the constants match the picture file that is shipped (regenerate with tools/brand/glass-bg.mjs if this fails)', () => {
  assert.equal(GLASS_BACKDROP.peakColor.toUpperCase(), json.peakColor.toUpperCase());
  assert.ok(Math.abs(GLASS_BACKDROP.peakLuminance - json.peakLuminanceLimit) < 1e-9);
  assert.ok(json.peakLuminance <= GLASS_BACKDROP.peakLuminance, `picture peaks at ${json.peakLuminance}`);
  assert.ok(relativeLuminance(parseColor(GLASS_BACKDROP.peakColor)) <= GLASS_BACKDROP.peakLuminance * 1.02);
});

// the worst case behind any text: the glass layers over the brightest pixel of the picture
const peak = GLASS_BACKDROP.peakColor;
const behind: Record<string, string> = {
  'the picture itself (text straight on the background)': peak,
  'surface (card)': over(glassOverrides.surface, peak),
  'surface2 (raised card or input)': over(glassOverrides.surface2, peak),
  'surface3 (control inside a card)': over(glassOverrides.surface3, peak),
  'a raised card inside a card': over(glassOverrides.surface2, over(glassOverrides.surface, peak)),
  'a control inside a card': over(glassOverrides.surface3, over(glassOverrides.surface, peak)),
  'a control inside a raised card': over(glassOverrides.surface3, over(glassOverrides.surface2, over(glassOverrides.surface, peak))),
};
const TEXT = ['text1', 'text2', 'text3', 'brandInk', 'cautionInk', 'okInk', 'infoInk', 'sosInk'] as const;

for (const [where, bg] of Object.entries(behind)) {
  test(`glass: every text colour reaches 4.5:1 on ${where}`, () => {
    for (const t of TEXT) {
      const r = contrastRatio(dark[t], bg);
      assert.ok(r >= THRESHOLDS.text, `${t} on ${where}: ${r.toFixed(2)}`);
    }
  });
  test(`glass: meaningful outlines (borderStrong) reach 3:1 on ${where}`, () => {
    const r = contrastRatio(dark.borderStrong, bg);
    assert.ok(r >= THRESHOLDS.ui, `borderStrong on ${where}: ${r.toFixed(2)}`);
  });
}

test('glass: labels on filled controls are unaffected (fills stay opaque)', () => {
  for (const [on, fill] of [['onBrand', 'brand'], ['onSos', 'sos'], ['onCaution', 'caution'], ['onOk', 'ok'], ['onInfo', 'info']] as const) {
    assert.ok(contrastRatio(dark[on], dark[fill]) >= THRESHOLDS.text, `${on} on ${fill}`);
  }
});

test('glass: sheets, dialogs, toasts and bars (the near-opaque fill) keep text readable even over the BRIGHTEST possible content (white)', () => {
  const worst = over(glassExtras.solid, '#FFFFFF');
  for (const t of TEXT) {
    const r = contrastRatio(dark[t], worst);
    assert.ok(r >= THRESHOLDS.text, `${t} on a near-opaque panel over white: ${r.toFixed(2)}`);
  }
});

test('glass: the hairline border and the rim highlight are decoration only (they carry no meaning)', () => {
  assert.ok(parseColor(glassOverrides.border).a <= 0.2);
  assert.ok(parseColor(glassExtras.highlight).a <= 0.3);
});

test('glass: cards are translucent enough to show the picture, and dark enough to be safe', () => {
  for (const k of ['surface', 'surface2', 'surface3'] as const) {
    const c = parseColor(glassOverrides[k]);
    assert.ok(c.a >= 0.5 && c.a <= 0.8, `${k} alpha ${c.a}`);
    assert.ok(relativeLuminance(c) <= 0.05, `${k} must stay dark`);
  }
});
