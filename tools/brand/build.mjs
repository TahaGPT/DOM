#!/usr/bin/env node
/**
 * DOM brand asset pipeline — feature F0.1.
 *
 * Rebuilds EVERY brand asset from the single source file
 *   assets/brand/source/emblem-original.png   (1536×1024, emblem off-centre on black)
 * so nobody ever hand-exports icons again. Run:  npm run build   (in tools/brand)
 *
 * Steps
 *  1. Measure the emblem: bounding box, visual-mass centroid, brand orange (median of orange pixels).
 *  2. Trace the white and the orange shapes separately (potrace, 4× supersampled) → one clean SVG.
 *  3. Render all sizes FROM THE VECTOR (never by upscaling the bitmap): app icons, adaptive icon,
 *     monochrome/notification icons, splash, favicons, wordmark + lockup (Michroma, outlined).
 *  4. Write brand.json (measured values) + preview sheets for human review.
 *
 * Output is deterministic (no timestamps) so asset diffs in git are meaningful.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import potrace from 'potrace';
import opentype from 'opentype.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const SRC = path.join(ROOT, 'assets/brand/source/emblem-original.png');
const OUT = path.join(ROOT, 'assets/brand');
const PREVIEW = path.join(OUT, 'previews');
const FONT = path.join(ROOT, 'assets/fonts/michroma/Michroma-Regular.ttf');

// ── Tunables (documented in BRAND_SHEET.md) ──────────────────────────────────────────────
export const CONFIG = {
  bgThreshold: 40,        // a pixel whose brightest channel is above this belongs to the emblem
  solidThreshold: 128,    // "definitely ink" (used for safe-zone distance)
  pad: 16,                // source-px padding around the bbox before tracing
  upscale: 4,             // supersampling factor for tracing (smoother curves)
  opticalBlend: 0.5,      // 0 = centre the bounding box, 1 = centre the visual-mass centroid
  appIconFit: 0.70,       // emblem's longest side as a fraction of the iOS/master app icon
  masterFit: 0.88,        // emblem-1024.png / splash-icon.png
  adaptiveSafeRadius: 0.30, // farthest ink pixel from centre, as a fraction of the canvas (safe zone = 0.3056)
  notificationFit: 0.92,
  faviconFit: 0.80,
  splashFit: 0.32,
  wordmarkTracking: 0.08, // +8% letter-spacing (em)
  black: '#000000',
  white: '#FFFFFF',
};

const U = CONFIG.upscale;

// ── Colour helpers ────────────────────────────────────────────────────────────────────────
const toHex = ([r, g, b]) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase();
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6; else if (max === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6; if (h < 0) h += 1;
  }
  return [h, max ? d / max : 0, max];
}
export function relLuminance(hex) {
  const c = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) {
  const [l1, l2] = [relLuminance(a), relLuminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}
const round = (n, d = 2) => Math.round(n * 10 ** d) / 10 ** d;

// ── 1. Measure ────────────────────────────────────────────────────────────────────────────
async function measure() {
  const srcBuf = await readFile(SRC);
  const { data, info } = await sharp(srcBuf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = info;
  let x0 = W, y0 = H, x1 = -1, y1 = -1, mx = 0, my = 0, mw = 0;
  const R = [], G = [], B = [];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
      const l = Math.max(r, g, b);
      if (l <= CONFIG.bgThreshold) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      const w = l / 255; mx += x * w; my += y * w; mw += w;
      const [h, s, v] = rgbToHsv(r, g, b);
      if (s > 0.6 && v > 0.7 && h > 0.03 && h < 0.12) { R.push(r); G.push(g); B.push(b); }
    }
  }
  const med = (a) => a.sort((p, q) => p - q)[a.length >> 1];
  const orangeRgb = [med(R), med(G), med(B)];
  const bbox = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  const bboxCentre = { x: x0 + bbox.w / 2, y: y0 + bbox.h / 2 };
  const mass = { x: mx / mw, y: my / mw };
  const optical = {
    x: bboxCentre.x + CONFIG.opticalBlend * (mass.x - bboxCentre.x),
    y: bboxCentre.y + CONFIG.opticalBlend * (mass.y - bboxCentre.y),
  };
  // farthest solid-ink pixel from the optical centre (drives the adaptive-icon safe zone)
  let maxDist = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const i = (y * W + x) * 3;
    if (Math.max(data[i], data[i + 1], data[i + 2]) <= CONFIG.solidThreshold) continue;
    const d = Math.hypot(x + 0.5 - optical.x, y + 0.5 - optical.y);
    if (d > maxDist) maxDist = d;
  }
  return {
    srcBuf, data, W, H, bbox, bboxCentre, mass, optical, maxDist, orangeRgb, orangeHex: toHex(orangeRgb),
    sha256: createHash('sha256').update(srcBuf).digest('hex'), orangeSamples: R.length,
  };
}

// ── 2. Trace ──────────────────────────────────────────────────────────────────────────────
/** Coverage maps (0..1) for the white and the orange ink inside the padded crop. */
async function coverageImages(m) {
  const { data, W, bbox, orangeRgb } = m;
  const cx0 = bbox.x - CONFIG.pad, cy0 = bbox.y - CONFIG.pad;
  const cw = bbox.w + 2 * CONFIG.pad, ch = bbox.h + 2 * CONFIG.pad;
  const white = Buffer.alloc(cw * ch), orange = Buffer.alloc(cw * ch);
  const orangeSpan = orangeRgb[0] - orangeRgb[2];
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const i = ((y + cy0) * W + (x + cx0)) * 3, r = data[i], g = data[i + 1], b = data[i + 2];
    const wCov = Math.min(r, g, b) / 255;                                  // white: all channels high
    const oCov = Math.max(0, Math.min(1, (r - b) / orangeSpan));          // orange: red ≫ blue
    // potrace traces DARK shapes on a light background → invert coverage
    white[y * cw + x] = 255 - Math.round(255 * wCov);
    orange[y * cw + x] = 255 - Math.round(255 * oCov);
  }
  const up = (buf) => sharp(buf, { raw: { width: cw, height: ch, channels: 1 } })
    .resize(cw * U, ch * U, { kernel: 'lanczos3' }).png().toBuffer();
  return { white: await up(white), orange: await up(orange), cw, ch };
}

function tracePath(pngBuf) {
  return new Promise((resolve, reject) => {
    const p = new potrace.Potrace({
      threshold: 128, blackOnWhite: true, turdSize: 40, alphaMax: 1, optCurve: true, optTolerance: 0.3,
      turnPolicy: potrace.Potrace.TURNPOLICY_MINORITY,
    });
    p.loadImage(pngBuf, (err) => {
      if (err) return reject(err);
      const d = (p.getPathTag('#000').match(/ d="([^"]+)"/) || [])[1];
      if (!d) return reject(new Error('potrace produced no path'));
      resolve(d.replace(/-?\d+\.\d+/g, (n) => (+n).toFixed(1)).replace(/\s+/g, ' ').trim());
    });
  });
}

// ── 3. Composition helpers (all coordinates in traced "path space" = upscaled crop) ──────
function geometry(m) {
  const toPath = (p) => ({ x: (p.x - m.bbox.x + CONFIG.pad) * U, y: (p.y - m.bbox.y + CONFIG.pad) * U });
  return {
    bbox: { x: CONFIG.pad * U, y: CONFIG.pad * U, w: m.bbox.w * U, h: m.bbox.h * U },
    optical: toPath(m.optical),
    maxDist: m.maxDist * U,
  };
}

/**
 * A <g> placing the emblem on a square canvas.
 *  fitBy 'box'    → longest bbox side = fit × size
 *  fitBy 'radius' → farthest ink pixel = fit × size from the centre (safe-zone driven)
 *  mono           → single fill colour (silhouette)
 */
function emblemGroup(paths, geo, { size, fit, fitBy = 'box', mono = null, centre = 'optical', orange }) {
  const k = fitBy === 'radius' ? (fit * size) / geo.maxDist : (fit * size) / Math.max(geo.bbox.w, geo.bbox.h);
  const c = centre === 'optical' ? geo.optical : { x: geo.bbox.x + geo.bbox.w / 2, y: geo.bbox.y + geo.bbox.h / 2 };
  const tx = size / 2 - c.x * k, ty = size / 2 - c.y * k;
  const fillO = mono ?? orange, fillW = mono ?? CONFIG.white;
  return `<g transform="translate(${round(tx, 3)} ${round(ty, 3)}) scale(${round(k, 6)})">` +
    `<path fill="${fillO}" fill-rule="evenodd" d="${paths.orange}"/>` +
    `<path fill="${fillW}" fill-rule="evenodd" d="${paths.white}"/></g>`;
}

const svgDoc = (w, h, inner, { bg = null, vb = null } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="${vb ?? `0 0 ${w} ${h}`}">` +
  (bg ? `<rect width="100%" height="100%" fill="${bg}"/>` : '') + inner + '</svg>\n';

async function renderPng(svg, file, { opaque = false } = {}) {
  let img = sharp(Buffer.from(svg));
  if (opaque) img = img.flatten({ background: CONFIG.black }).removeAlpha();
  await img.png({ compressionLevel: 9 }).toFile(file);
}

// ── Wordmark ─────────────────────────────────────────────────────────────────────────────
async function wordmark() {
  const buf = await readFile(FONT);
  const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  const size = 1000, tracking = CONFIG.wordmarkTracking * size, scale = size / font.unitsPerEm;
  const glyphs = font.stringToGlyphs('DOM');
  const full = new opentype.Path();
  let x = 0;
  glyphs.forEach((g, i) => {
    full.extend(g.getPath(x, 0, size));
    if (i < glyphs.length - 1) x += g.advanceWidth * scale + tracking + font.getKerningValue(g, glyphs[i + 1]) * scale;
  });
  const bb = full.getBoundingBox();
  return { d: full.toPathData(1), x: bb.x1, y: bb.y1, w: bb.x2 - bb.x1, h: bb.y2 - bb.y1, font: font.names.fullName.en };
}

// ── Main ─────────────────────────────────────────────────────────────────────────────────
async function main() {
  await mkdir(PREVIEW, { recursive: true });
  const m = await measure();
  const cov = await coverageImages(m);
  const paths = { white: await tracePath(cov.white), orange: await tracePath(cov.orange) };
  const geo = geometry(m);
  const orange = m.orangeHex;
  const files = [];
  const out = (name) => { files.push(name); return path.join(OUT, name); };
  const E = (opts) => emblemGroup(paths, geo, { orange, ...opts });

  // Vector masters
  await writeFile(out('emblem.svg'), svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.masterFit })));
  await writeFile(out('emblem-mono.svg'), svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.masterFit, mono: CONFIG.white })));
  // light-background variant (Sun mode, light web pages): white strokes become black, orange stays
  const onLight = E({ size: 1024, fit: CONFIG.masterFit }).replace(`fill="${CONFIG.white}"`, `fill="${CONFIG.black}"`);
  await writeFile(out('emblem-on-light.svg'), svgDoc(1024, 1024, onLight));
  await renderPng(svgDoc(1024, 1024, onLight), out('emblem-on-light-1024.png'));
  // tight-viewBox version for layouts (lockup, live page header)
  const tb = geo.bbox, tpad = 8 * U;
  await writeFile(out('emblem-tight.svg'), svgDoc(round(tb.w / U + 16), round(tb.h / U + 16),
    `<path fill="${orange}" fill-rule="evenodd" d="${paths.orange}"/><path fill="${CONFIG.white}" fill-rule="evenodd" d="${paths.white}"/>`,
    { vb: `${tb.x - tpad} ${tb.y - tpad} ${tb.w + 2 * tpad} ${tb.h + 2 * tpad}` }));

  // App icons
  await renderPng(svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.masterFit })), out('emblem-1024.png'));
  await renderPng(svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.appIconFit }), { bg: CONFIG.black }), out('icon-ios-1024.png'), { opaque: true });
  await renderPng(svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.adaptiveSafeRadius, fitBy: 'radius' })), out('adaptive-foreground-1024.png'));
  await renderPng(svgDoc(1024, 1024, '', { bg: CONFIG.black }), out('adaptive-background-1024.png'), { opaque: true });
  await renderPng(svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.adaptiveSafeRadius, fitBy: 'radius', mono: CONFIG.white })), out('adaptive-monochrome-1024.png'));
  await renderPng(svgDoc(96, 96, E({ size: 96, fit: CONFIG.notificationFit, mono: CONFIG.white })), out('notification-icon-96.png'));

  // Splash
  await renderPng(svgDoc(1024, 1024, E({ size: 1024, fit: CONFIG.masterFit })), out('splash-icon-1024.png'));
  await renderPng(svgDoc(2048, 2048, E({ size: 2048, fit: CONFIG.splashFit }), { bg: CONFIG.black }), out('splash-2048.png'), { opaque: true });

  // Favicons / web icons (black rounded tile so the white emblem shows on light browser chrome)
  const tile = (s) => svgDoc(s, s, `<rect width="${s}" height="${s}" rx="${round(s * 0.22)}" fill="${CONFIG.black}"/>` + E({ size: s, fit: CONFIG.faviconFit }));
  await writeFile(out('favicon.svg'), tile(64));
  for (const s of [48, 192, 512]) await renderPng(tile(s), out(s === 48 ? 'favicon-48.png' : `icon-${s}.png`));

  // Wordmark + lockup
  const wm = await wordmark();
  const wpad = wm.h * 0.08;
  const wmSvg = (fill) => svgDoc(round(wm.w + 2 * wpad), round(wm.h + 2 * wpad), `<path fill="${fill}" d="${wm.d}"/>`,
    { vb: `${round(wm.x - wpad)} ${round(wm.y - wpad)} ${round(wm.w + 2 * wpad)} ${round(wm.h + 2 * wpad)}` });
  await writeFile(out('wordmark-white.svg'), wmSvg(CONFIG.white));
  await writeFile(out('wordmark-black.svg'), wmSvg(CONFIG.black));
  await sharp(Buffer.from(wmSvg(CONFIG.white))).resize({ width: 2048 }).png().toFile(out('wordmark-white.png'));
  await sharp(Buffer.from(wmSvg(CONFIG.black))).resize({ width: 2048 }).png().toFile(out('wordmark-black.png'));

  const capH = wm.h, emH = 2.0 * capH, gap = 0.45 * capH;
  const ek = emH / geo.bbox.h, emW = geo.bbox.w * ek;
  const lockW = emW + gap + wm.w, lockH = emH, lpad = capH * 0.3;
  const lockup = (wordFill) => svgDoc(round(lockW + 2 * lpad), round(lockH + 2 * lpad),
    `<g transform="translate(${round(lpad - geo.bbox.x * ek, 3)} ${round(lpad - geo.bbox.y * ek, 3)}) scale(${round(ek, 6)})">` +
    `<path fill="${orange}" fill-rule="evenodd" d="${paths.orange}"/><path fill="${CONFIG.white}" fill-rule="evenodd" d="${paths.white}"/></g>` +
    `<path fill="${wordFill}" transform="translate(${round(lpad + emW + gap - wm.x, 3)} ${round(lpad + (lockH - capH) / 2 - wm.y, 3)})" d="${wm.d}"/>`);
  await writeFile(out('lockup-horizontal.svg'), lockup(CONFIG.white));
  await sharp(Buffer.from(lockup(CONFIG.white))).resize({ width: 2048 }).png().toFile(out('lockup-horizontal.png'));

  // Review sheet: lockup + wordmark on dark, light-variant emblem + black wordmark on light
  const lk = lockup(CONFIG.white), lkW = round(lockW + 2 * lpad), lkH = round(lockH + 2 * lpad);
  const sheetW = 1200, lkScale = 1000 / lkW, rowH = lkH * lkScale + 80;
  const lightLockup = lockup(CONFIG.black).replace(`fill="${CONFIG.white}" fill-rule`, `fill="${CONFIG.black}" fill-rule`);
  const inner = (svg) => svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  const sheet = svgDoc(sheetW, round(rowH * 2),
    `<rect width="${sheetW}" height="${round(rowH)}" fill="#000"/><rect y="${round(rowH)}" width="${sheetW}" height="${round(rowH)}" fill="#F4F4F5"/>` +
    `<g transform="translate(100 40) scale(${round(lkScale, 5)})">${inner(lk)}</g>` +
    `<g transform="translate(100 ${round(rowH + 40)}) scale(${round(lkScale, 5)})">${inner(lightLockup)}</g>`);
  await renderPng(sheet, path.join(PREVIEW, 'lockups.png'));

  // ── Previews for human review (not shipped) ──
  await previews(paths, geo, orange);

  // ── brand.json ──
  const brand = {
    generatedBy: 'tools/brand/build.mjs',
    source: { file: 'assets/brand/source/emblem-original.png', sha256: m.sha256, width: m.W, height: m.H },
    emblem: {
      bbox: m.bbox,
      bboxCentre: { x: round(m.bboxCentre.x, 1), y: round(m.bboxCentre.y, 1) },
      massCentroid: { x: round(m.mass.x, 1), y: round(m.mass.y, 1) },
      opticalCentre: { x: round(m.optical.x, 1), y: round(m.optical.y, 1) },
      maxInkRadiusFromOpticalCentre: round(m.maxDist, 1),
    },
    colours: {
      orange: { hex: orange, rgb: m.orangeRgb, measuredFromPixels: m.orangeSamples },
      white: CONFIG.white, black: CONFIG.black,
    },
    contrast: {
      blackOnOrange: round(contrast(CONFIG.black, orange)),
      whiteOnOrange: round(contrast(CONFIG.white, orange)),
      orangeOnBlack: round(contrast(orange, CONFIG.black)),
    },
    wordmark: { font: wm.font, tracking: CONFIG.wordmarkTracking },
    config: CONFIG,
    files: files.sort(),
  };
  await writeFile(path.join(OUT, 'brand.json'), JSON.stringify(brand, null, 2) + '\n');
  console.log(`✓ ${files.length} assets written to assets/brand/ · orange ${orange} · black-on-orange ${brand.contrast.blackOnOrange}:1 · white-on-orange ${brand.contrast.whiteOnOrange}:1`);
}

async function previews(paths, geo, orange) {
  const E = (opts) => emblemGroup(paths, geo, { orange, ...opts });
  const S = 256, fg = E({ size: S, fit: CONFIG.adaptiveSafeRadius, fitBy: 'radius' });
  const r = S / 2;
  const squircle = `M${r},0 C${S * 0.9},0 ${S},${S * 0.1} ${S},${r} C${S},${S * 0.9} ${S * 0.9},${S} ${r},${S} C${S * 0.1},${S} 0,${S * 0.9} 0,${r} C0,${S * 0.1} ${S * 0.1},0 ${r},0Z`;
  const teardrop = `M${r},0 L${S},0 L${S},${r} A${r},${r} 0 0 1 ${r},${S} A${r},${r} 0 0 1 0,${r} A${r},${r} 0 0 1 ${r},0Z`;
  const masks = [
    ['circle', `<circle cx="${r}" cy="${r}" r="${r}"/>`],
    ['squircle', `<path d="${squircle}"/>`],
    ['rounded', `<rect width="${S}" height="${S}" rx="${S * 0.18}"/>`],
    ['teardrop', `<path d="${teardrop}"/>`],
  ];
  const gapX = 32, W = masks.length * (S + gapX) + gapX, H = S + 2 * gapX + 40;
  let inner = `<rect width="100%" height="100%" fill="#3A3A40"/>`;
  masks.forEach(([name, shape], i) => {
    const x = gapX + i * (S + gapX);
    inner += `<defs><clipPath id="m${i}">${shape}</clipPath></defs>` +
      `<g transform="translate(${x} ${gapX})"><g clip-path="url(#m${i})"><rect width="${S}" height="${S}" fill="#000"/>${fg}</g>` +
      `<circle cx="${r}" cy="${r}" r="${S * 0.3056}" fill="none" stroke="#30D158" stroke-width="1" stroke-dasharray="4 4"/></g>` +
      `<text x="${x + r}" y="${gapX + S + 30}" fill="#FFF" font-family="sans-serif" font-size="16" text-anchor="middle">${name}</text>`;
  });
  await renderPng(svgDoc(W, H, inner), path.join(PREVIEW, 'adaptive-masks.png'));

  // App icon at real home-screen sizes
  const sizes = [180, 120, 87, 60, 40];
  let x = 24; let ic = `<rect width="100%" height="100%" fill="#1C1C1F"/>`;
  for (const s of sizes) {
    ic += `<g transform="translate(${x} 24)"><clipPath id="c${s}"><rect width="${s}" height="${s}" rx="${s * 0.225}"/></clipPath>` +
      `<g clip-path="url(#c${s})"><rect width="${s}" height="${s}" fill="#000"/>${E({ size: s, fit: CONFIG.appIconFit })}</g></g>`;
    x += s + 24;
  }
  await renderPng(svgDoc(x, 228, ic), path.join(PREVIEW, 'icon-sizes.png'));

  // Notification icon at status-bar sizes, on dark and light bars
  const ns = [24, 36, 48, 72, 96], bar = 112;
  let nx = 16; let ni = `<rect width="100%" height="${bar}" fill="#000"/><rect y="${bar}" width="100%" height="${bar}" fill="#F2F2F2"/>`;
  for (const s of ns) {
    ni += `<g transform="translate(${nx} ${(bar - s) / 2})">${E({ size: s, fit: CONFIG.notificationFit, mono: '#FFFFFF' })}</g>`;
    ni += `<g transform="translate(${nx} ${bar + (bar - s) / 2})">${E({ size: s, fit: CONFIG.notificationFit, mono: '#5F6368' })}</g>`;
    nx += s + 16;
  }
  await renderPng(svgDoc(nx, 2 * bar, ni), path.join(PREVIEW, 'notification-sizes.png'));
}

main().catch((e) => { console.error(e); process.exit(1); });
