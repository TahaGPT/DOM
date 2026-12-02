#!/usr/bin/env node
/**
 * The app's glass background (dark theme): soft amber and blue light on near-black, heavily blurred, like a frosted window
 * over a night road. Reproducible: `node glass-bg.mjs` writes assets/brand/glass-bg-dark.jpg and glass-bg.json.
 *
 * READABILITY IS MEASURED, NOT EYEBALLED. The picture is darkened until its brightest pixel is at or below PEAK_LUMINANCE
 * (WCAG relative luminance). That number is what lets the app prove, in a unit test, that the lightest text colours still
 * reach 4.5:1 on the brightest spot behind a translucent card. A brighter picture would look more vivid and fail that test.
 * To use a different picture, put it through the same darkening (`--input=photo.jpg`) and keep the limit.
 */
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.resolve(here, '../../assets/brand');
const W = 540; // half size: the picture is blurred anyway, and a smaller bitmap decodes faster and uses a quarter of the memory per screen
const H = 1170;
/** relative luminance of the brightest pixel. While glass is on, secondary text is lifted (text2 #C2C2C8, text3 #A4A4AC): text3 keeps 4.5:1 up to a backdrop of about 0.046 */
export const PEAK_LUMINANCE = 0.045;

const input = process.argv.find((a) => a.startsWith('--input='))?.slice(8);

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="base" x1="0" y1="0" x2="0.35" y2="1"><stop offset="0" stop-color="#07070A"/><stop offset="1" stop-color="#0A090D"/></linearGradient>
    <radialGradient id="amber" cx="0.85" cy="0.10" r="0.80"><stop offset="0" stop-color="#FC6B05" stop-opacity="0.95"/><stop offset="0.45" stop-color="#D2520A" stop-opacity="0.55"/><stop offset="1" stop-color="#FC6B05" stop-opacity="0"/></radialGradient>
    <radialGradient id="blue" cx="0.08" cy="0.82" r="0.85"><stop offset="0" stop-color="#3FA0E8" stop-opacity="0.85"/><stop offset="0.5" stop-color="#2468B8" stop-opacity="0.42"/><stop offset="1" stop-color="#3FA0E8" stop-opacity="0"/></radialGradient>
    <radialGradient id="violet" cx="0.60" cy="0.52" r="0.60"><stop offset="0" stop-color="#7A4DD8" stop-opacity="0.55"/><stop offset="1" stop-color="#7A4DD8" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#base)"/>
  <rect width="${W}" height="${H}" fill="url(#violet)"/>
  <rect width="${W}" height="${H}" fill="url(#blue)"/>
  <rect width="${W}" height="${H}" fill="url(#amber)"/>
  <path d="M-80 1500 C 280 1150, 620 1650, 1160 1060" stroke="#FFB070" stroke-opacity="0.55" stroke-width="64" fill="none"/>
  <path d="M-80 1660 C 300 1310, 640 1800, 1160 1230" stroke="#FFFFFF" stroke-opacity="0.30" stroke-width="30" fill="none"/>
</svg>`;

const lin = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const luminance = (r, g, b) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

async function pixels(buf) {
  const { data, info } = await sharp(buf).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let peak = 0;
  let peakRgb = [0, 0, 0];
  let sum = 0;
  const n = info.width * info.height;
  for (let i = 0; i < n; i++) {
    const L = luminance(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    if (L > peak) { peak = L; peakRgb = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]]; }
    sum += L;
  }
  return { peak, mean: sum / n, peakRgb };
}

let base = await sharp(input ? input : Buffer.from(svg)).resize(W, H, { fit: 'cover' }).blur(input ? 21 : 35).png().toBuffer();
// darken with a multiply-style factor until the brightest pixel is under the limit (binary search on the factor)
let lo = 0.05;
let hi = 1;
let best = null;
for (let i = 0; i < 14; i++) {
  const f = (lo + hi) / 2;
  const buf = await sharp(base).linear(f, 0).png().toBuffer();
  const s = await pixels(buf);
  if (s.peak <= PEAK_LUMINANCE * 0.93) { best = { buf, f, ...s }; lo = f; } else hi = f;
}
if (!best) throw new Error('could not reach the luminance limit');
const jpg = await sharp(best.buf).jpeg({ quality: 90, chromaSubsampling: '4:4:4', mozjpeg: true }).toBuffer();
// measure what is actually in the saved file (JPEG rounding can nudge the peak)
const final = await pixels(jpg);
if (final.peak > PEAK_LUMINANCE) throw new Error(`saved picture peaks at ${final.peak}, over the limit`);
writeFileSync(path.join(out, 'glass-bg-dark.jpg'), jpg);
writeFileSync(path.join(out, 'glass-bg.json'), JSON.stringify({ file: 'glass-bg-dark.jpg', width: W, height: H, peakLuminanceLimit: PEAK_LUMINANCE, peakLuminance: Number(final.peak.toFixed(5)), peakColor: '#' + final.peakRgb.map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase(), meanLuminance: Number(final.mean.toFixed(5)), bytes: jpg.length, source: input ? path.basename(input) : 'generated (glass-bg.mjs)' }, null, 2) + '\n');
console.log(`glass-bg-dark.jpg ${jpg.length} bytes · peak L ${final.peak.toFixed(4)} (limit ${PEAK_LUMINANCE}) · mean L ${final.mean.toFixed(4)}`);
