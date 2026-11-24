import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluatePairs, assertPairs, pairs, forbiddenPairs, resolveToken } from '../pairs.ts';
import { contrastRatio, THRESHOLDS } from '../contrast.ts';
import { colors, type ThemeName } from '../colors.ts';

const THEMES: ThemeName[] = ['dark', 'sun'];

for (const theme of THEMES) {
  test(`[${theme}] every allowed colour pair meets its WCAG threshold`, () => {
    const failures = assertPairs(theme);
    assert.equal(failures.length, 0,
      failures.map((f) => `${f.fg} on ${f.bg}${f.over ? ` (over ${f.over})` : ''}: ${f.ratio.toFixed(2)} < ${f.required} [${f.use}]`).join('\n'));
  });

  test(`[${theme}] filled controls use their on-colour and pass AA text contrast`, () => {
    for (const fill of ['brand', 'sos', 'caution', 'ok', 'info'] as const) {
      const on = `on${fill[0]!.toUpperCase()}${fill.slice(1)}`;
      const r = contrastRatio(resolveToken(theme, on), resolveToken(theme, fill));
      assert.ok(r >= THRESHOLDS.text, `${on} on ${fill} = ${r.toFixed(2)}`);
    }
  });

  test(`[${theme}] decorative border is NOT used for meaningful outlines (borderStrong is)`, () => {
    // `border` is intentionally low-contrast; if it ever crosses 3:1 the two tokens should be merged.
    const decorative = contrastRatio(colors[theme].border, colors[theme].bg);
    assert.ok(decorative < THRESHOLDS.ui, `border is ${decorative.toFixed(2)} — reconsider having two border tokens`);
    assert.ok(pairs.every((p) => p.fg !== 'border' && p.bg !== 'border'), 'border must not appear in pairs[]');
  });
}

test('pairs cover text, large and non-text (ui) checks, with a use description each', () => {
  const kinds = new Set(pairs.map((p) => p.kind));
  for (const k of ['text', 'large', 'ui'] as const) assert.ok(kinds.has(k), `no ${k} pairs`);
  assert.ok(pairs.every((p) => p.use.length > 5));
  assert.equal(evaluatePairs('dark').length, pairs.length);
});

test('forbidden pairs really fail (keeps the rule honest) and never appear among allowed pairs', () => {
  for (const f of forbiddenPairs) {
    const r = contrastRatio(f.fg, resolveToken(f.theme, f.bg));
    assert.ok(r < THRESHOLDS.text, `${f.fg} on ${f.bg} = ${r.toFixed(2)} — no longer forbidden? ${f.reason}`);
    const allowed = evaluatePairs(f.theme).some((p) => p.bg === f.bg && p.fgHex.toUpperCase() === f.fg.toUpperCase());
    assert.equal(allowed, false, `forbidden ${f.fg} on ${f.bg} is listed as allowed`);
  }
});

test('primary text reaches AAA (≥ 7:1) on the background in both themes', () => {
  for (const t of THEMES) {
    const r = contrastRatio(colors[t].text1, colors[t].bg);
    assert.ok(r >= 7, `${t} text1 on bg = ${r.toFixed(2)} (AAA needs 7)`);
  }
});
