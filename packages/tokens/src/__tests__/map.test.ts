import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec';
import { mapStyle, routeLayers, ROUTE_SOURCE_ID } from '../map/style.ts';
import { colors, type ThemeName } from '../colors.ts';
import { contrastRatio } from '../contrast.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ASSETS = path.resolve(HERE, '../../../../assets/map');
const THEMES: ThemeName[] = ['dark', 'sun'];
const colorsIn = (o: unknown): string[] => JSON.stringify(o).match(/#[0-9A-Fa-f]{6}\b|rgba\([^)]*\)/g) ?? [];

for (const theme of THEMES) {
  test(`[${theme}] base map style is valid MapLibre style-spec v8`, () => {
    const errors = validateStyleMin(mapStyle(theme) as any);
    assert.deepEqual(errors.map((e: { message: string }) => e.message), []);
  });

  test(`[${theme}] route layers are valid when added to the style`, () => {
    const style = mapStyle(theme) as any;
    style.sources[ROUTE_SOURCE_ID] = { type: 'geojson', data: { type: 'FeatureCollection', features: [] } };
    style.layers.push(...routeLayers(theme));
    const errors = validateStyleMin(style);
    assert.deepEqual(errors.map((e: { message: string }) => e.message), []);
  });

  test(`[${theme}] every colour in the map comes from the tokens (no stray hex)`, () => {
    const allowed = new Set(Object.values(colors[theme].map).map((c) => c.toUpperCase()));
    for (const c of colorsIn(mapStyle(theme))) assert.ok(allowed.has(c.toUpperCase()), `stray colour ${c}`);
    const route = routeLayers(theme);
    assert.equal(route[1].paint['line-color'], colors[theme].brandInk);
  });

  test(`[${theme}] no third-party POI layers (DOM draws its own markers) and labels are readable`, () => {
    const s = mapStyle(theme);
    assert.ok(s.layers.every((l) => (l as any)['source-layer'] !== 'poi'));
    assert.ok(contrastRatio(colors[theme].map.label, colors[theme].map.land) >= 4.5);
    assert.ok(contrastRatio(colors[theme].brandInk, colors[theme].map.land) >= 3, 'route must stand out from land');
  });

  test(`[${theme}] committed assets/map/dom-${theme}.json is up to date with the generator`, () => {
    const committed = JSON.parse(readFileSync(path.join(ASSETS, `dom-${theme}.json`), 'utf8'));
    assert.deepEqual(committed, JSON.parse(JSON.stringify(mapStyle(theme))), 'run `npm run build:map`');
  });
}

test('map API key is a placeholder, never a real key', () => {
  const s = JSON.stringify(mapStyle('dark'));
  assert.ok(s.includes('{MAPTILER_KEY}'));
  assert.ok(!/key=[A-Za-z0-9]{16,}/.test(s));
});
