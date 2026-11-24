/**
 * F0.1 — brand asset tests.  Run:  npm test   (in tools/brand)
 * These check the GENERATED files in assets/brand/ against the platform rules in the F0.1 spec.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOL = path.resolve(HERE, '..');
const BRAND = path.resolve(TOOL, '../../assets/brand');
const f = (name) => path.join(BRAND, name);
const brand = JSON.parse(await readFile(f('brand.json'), 'utf8'));

// Expected deliverables (F0.1 §6) and their pixel sizes. SVGs have no fixed raster size.
const PNG_SIZES = {
  'emblem-1024.png': [1024, 1024],
  'emblem-on-light-1024.png': [1024, 1024],
  'icon-ios-1024.png': [1024, 1024],
  'adaptive-foreground-1024.png': [1024, 1024],
  'adaptive-background-1024.png': [1024, 1024],
  'adaptive-monochrome-1024.png': [1024, 1024],
  'notification-icon-96.png': [96, 96],
  'splash-icon-1024.png': [1024, 1024],
  'splash-2048.png': [2048, 2048],
  'favicon-48.png': [48, 48],
  'icon-192.png': [192, 192],
  'icon-512.png': [512, 512],
};
const SVGS = ['emblem.svg', 'emblem-mono.svg', 'emblem-on-light.svg', 'emblem-tight.svg', 'favicon.svg',
  'wordmark-white.svg', 'wordmark-black.svg', 'lockup-horizontal.svg'];

/** RGBA pixels + helpers */
async function pixels(name) {
  const { data, info } = await sharp(f(name)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height, at: (x, y) => data.subarray((y * info.width + x) * 4, (y * info.width + x) * 4 + 4) };
}
/** bounding box of "ink": alpha > aMin and (optionally) brighter than lMin */
function inkBox({ data, w, h }, { aMin = 8, lMin = -1 } = {}) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (data[i + 3] <= aMin || Math.max(data[i], data[i + 1], data[i + 2]) <= lMin) continue;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { x0, y0, x1, y1, w: x1 - x0 + 1, h: y1 - y0 + 1, cx: (x0 + x1 + 1) / 2, cy: (y0 + y1 + 1) / 2 };
}
const lum = (hex) => {
  const c = hex.slice(1).match(/../g).map((v) => parseInt(v, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('every expected asset exists and brand.json lists exactly what was generated', async () => {
  const expected = [...Object.keys(PNG_SIZES), ...SVGS, 'wordmark-white.png', 'wordmark-black.png', 'lockup-horizontal.png'].sort();
  for (const name of expected) await access(f(name));
  assert.deepEqual(brand.files, expected);
});

test('source logo is untouched (sha256 matches brand.json)', async () => {
  const buf = await readFile(f('source/emblem-original.png'));
  assert.equal(createHash('sha256').update(buf).digest('hex'), brand.source.sha256);
});

test('PNG assets have the required pixel sizes', async () => {
  for (const [name, [w, h]] of Object.entries(PNG_SIZES)) {
    const m = await sharp(f(name)).metadata();
    assert.deepEqual([m.width, m.height], [w, h], name);
  }
});

test('iOS app icon has no alpha channel and an opaque black background (App Store rule)', async () => {
  const m = await sharp(f('icon-ios-1024.png')).metadata();
  assert.equal(m.hasAlpha, false);
  assert.equal(m.channels, 3);
  const p = await pixels('icon-ios-1024.png');
  for (const [x, y] of [[0, 0], [1023, 0], [0, 1023], [1023, 1023], [512, 4]]) assert.deepEqual([...p.at(x, y)].slice(0, 3), [0, 0, 0]);
});

test('iOS icon: emblem fills ~70% and is centred (optically, within 3%)', async () => {
  const b = inkBox(await pixels('icon-ios-1024.png'), { lMin: 40 });
  const longest = Math.max(b.w, b.h) / 1024;
  assert.ok(Math.abs(longest - brand.config.appIconFit) < 0.02, `longest side ${longest}`);
  assert.ok(Math.abs(b.cx - 512) / 1024 < 0.03 && Math.abs(b.cy - 512) / 1024 < 0.03, `centre ${b.cx},${b.cy}`);
});

test('master emblem is transparent, ~88% fit and centred', async () => {
  const m = await sharp(f('emblem-1024.png')).metadata();
  assert.equal(m.hasAlpha, true);
  const p = await pixels('emblem-1024.png');
  assert.equal(p.at(0, 0)[3], 0, 'corner must be transparent');
  const b = inkBox(p);
  assert.ok(Math.abs(Math.max(b.w, b.h) / 1024 - brand.config.masterFit) < 0.02);
  assert.ok(Math.abs(b.cx - 512) / 1024 < 0.03 && Math.abs(b.cy - 512) / 1024 < 0.03);
});

test('Android adaptive foreground keeps all ink inside the 66dp safe zone (radius 0.3056 of canvas)', async () => {
  const p = await pixels('adaptive-foreground-1024.png');
  const limit = 1024 * (66 / 108) / 2;
  let worst = 0;
  for (let y = 0; y < p.h; y++) for (let x = 0; x < p.w; x++) {
    if (p.at(x, y)[3] <= 8) continue;
    worst = Math.max(worst, Math.hypot(x + 0.5 - 512, y + 0.5 - 512));
  }
  assert.ok(worst <= limit, `farthest ink ${worst.toFixed(1)}px > safe radius ${limit.toFixed(1)}px`);
  assert.ok(worst >= limit * 0.85, `emblem is needlessly small (${worst.toFixed(1)}px)`);
});

for (const name of ['notification-icon-96.png', 'adaptive-monochrome-1024.png']) {
  test(`${name} is a pure white silhouette (Android tints by alpha only)`, async () => {
    const p = await pixels(name);
    let ink = 0;
    for (let i = 0; i < p.data.length; i += 4) {
      if (p.data[i + 3] === 0) continue;
      ink++;
      assert.ok(p.data[i] >= 250 && p.data[i + 1] >= 250 && p.data[i + 2] >= 250, `non-white pixel in ${name}`);
    }
    assert.ok(ink > p.w * p.h * 0.05, 'silhouette is (almost) empty');
  });
}

test('SVGs are fully outlined vectors: no <text>, no embedded bitmaps, and they render', async () => {
  for (const name of SVGS) {
    const svg = await readFile(f(name), 'utf8');
    assert.ok(!/<text|<image|data:image/.test(svg), `${name} contains text or raster`);
    const m = await sharp(Buffer.from(svg)).metadata();
    assert.ok(m.width > 0 && m.height > 0, `${name} did not render`);
  }
});

test('colour emblem uses only brand orange + white; light variant swaps white for black', async () => {
  const fills = (s) => [...new Set([...s.matchAll(/fill="(#[0-9A-F]{6})"/gi)].map((x) => x[1].toUpperCase()))].sort();
  assert.deepEqual(fills(await readFile(f('emblem.svg'), 'utf8')), [brand.colours.orange.hex, '#FFFFFF'].sort());
  assert.deepEqual(fills(await readFile(f('emblem-on-light.svg'), 'utf8')), ['#000000', brand.colours.orange.hex].sort());
});

test('brand orange obeys the contrast rule: black text passes AA, white text fails (forbidden)', () => {
  const o = brand.colours.orange.hex;
  assert.match(o, /^#[0-9A-F]{6}$/);
  assert.ok(ratio('#000000', o) >= 4.5, 'black on orange must pass 4.5:1');
  assert.ok(ratio('#FFFFFF', o) < 3, 'white on orange is expected to fail — keep it forbidden in tokens');
  assert.ok(Math.abs(ratio('#000000', o) - brand.contrast.blackOnOrange) < 0.01);
});

test('build is deterministic (re-running produces byte-identical assets)', async () => {
  const hashAll = async () => Object.fromEntries(await Promise.all(brand.files.map(async (n) =>
    [n, createHash('sha256').update(await readFile(f(n))).digest('hex')])));
  const before = await hashAll();
  execFileSync(process.execPath, [path.join(TOOL, 'build.mjs')], { stdio: 'ignore' });
  assert.deepEqual(await hashAll(), before);
});
