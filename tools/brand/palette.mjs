#!/usr/bin/env node
/**
 * Renders packages/tokens/previews/palette-{dark,sun}.png — a visual review sheet of the F0.2 tokens:
 * surfaces + text levels, filled controls, chips, outlines, focus ring and a map/route swatch.
 * Fonts: rendered with the system sans (the app fonts load in F0.2 Part B) — judge colour, not typography.
 * Run: npm run palette   (in tools/brand)
 */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { colors, contrastRatio } from '../../packages/tokens/src/index.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(HERE, '../../packages/tokens/previews');
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const r2 = (n) => n.toFixed(1);

function sheet(theme) {
  const c = colors[theme];
  const W = 1200, H = 860;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" font-family="DejaVu Sans, Arial, sans-serif">`;
  s += `<rect width="${W}" height="${H}" fill="${c.bg}"/>`;
  s += `<text x="40" y="56" font-size="28" font-weight="bold" fill="${c.text1}">DOM tokens — ${theme === 'dark' ? 'Dark (default)' : 'Sun mode'}</text>`;

  // Surfaces with text levels
  ['bg', 'surface', 'surface2', 'surface3'].forEach((k, i) => {
    const x = 40 + i * 285, y = 90;
    s += `<rect x="${x}" y="${y}" width="265" height="170" rx="16" fill="${c[k]}" stroke="${c.border}"/>`;
    s += `<text x="${x + 16}" y="${y + 30}" font-size="14" fill="${c.text3}">${k} ${c[k]}</text>`;
    ['text1', 'text2', 'text3'].forEach((t, j) => {
      s += `<text x="${x + 16}" y="${y + 70 + j * 34}" font-size="18" fill="${c[t]}">${t} · ${r2(contrastRatio(c[t], c[k]))}:1</text>`;
    });
  });

  // Filled controls
  const fills = [['brand', 'onBrand', 'Start ride'], ['sos', 'onSos', 'SOS'], ['caution', 'onCaution', '⚠ 1.4 km behind'], ['ok', 'onOk', "I'M OK"], ['info', 'onInfo', 'Info']];
  fills.forEach(([f, on, label], i) => {
    const x = 40 + i * 228, y = 300;
    if (f === 'sos') {
      const cx = x + 100, cy = y + 36, R = 40, p = [];
      for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + k * Math.PI / 4; p.push(`${r2(cx + R * Math.cos(a))},${r2(cy + R * Math.sin(a))}`); }
      s += `<polygon points="${p.join(' ')}" fill="${c.sos}"/><text x="${cx}" y="${cy + 7}" text-anchor="middle" font-size="20" font-weight="bold" fill="${c.onSos}">SOS</text>`;
    } else {
      s += `<rect x="${x}" y="${y + 8}" width="208" height="56" rx="${f === 'brand' ? 16 : 28}" fill="${c[f]}"/>`;
      s += `<text x="${x + 104}" y="${y + 43}" text-anchor="middle" font-size="18" font-weight="bold" fill="${c[on]}">${esc(label)}</text>`;
    }
    s += `<text x="${x}" y="${y + 100}" font-size="13" fill="${c.text3}">${f} ${c[f]} · ${r2(contrastRatio(c[on], c[f]))}:1</text>`;
  });

  // Chips, input, focus, status text
  const y3 = 450;
  s += `<rect x="40" y="${y3}" width="1120" height="150" rx="16" fill="${c.surface}"/>`;
  s += `<rect x="64" y="${y3 + 24}" width="150" height="44" rx="22" fill="${c.brandTint}" stroke="${c.brand}"/><text x="139" y="${y3 + 52}" text-anchor="middle" font-size="16" fill="${c.text1}">✓ Petrol</text>`;
  s += `<rect x="230" y="${y3 + 24}" width="150" height="44" rx="22" fill="none" stroke="${c.borderStrong}"/><text x="305" y="${y3 + 52}" text-anchor="middle" font-size="16" fill="${c.text2}">Mechanic</text>`;
  s += `<rect x="400" y="${y3 + 24}" width="320" height="52" rx="10" fill="${c.surface3}" stroke="${c.borderStrong}"/><text x="416" y="${y3 + 18}" font-size="13" fill="${c.text2}">Mobile number</text><text x="416" y="${y3 + 56}" font-size="17" fill="${c.text1}">+92 300 1234567</text>`;
  s += `<rect x="744" y="${y3 + 24}" width="160" height="52" rx="16" fill="${c.brand}"/><rect x="738" y="${y3 + 18}" width="172" height="64" rx="20" fill="none" stroke="${c.focus}" stroke-width="2"/><text x="824" y="${y3 + 56}" text-anchor="middle" font-size="16" font-weight="bold" fill="${c.onBrand}">Focused</text>`;
  s += `<text x="64" y="${y3 + 118}" font-size="17" fill="${c.caution}">⚠ Ali · 1.4 km behind</text><text x="330" y="${y3 + 118}" font-size="17" fill="${c.ok}">Sent ✓</text><text x="460" y="${y3 + 118}" font-size="17" fill="${c.brand}">View route ›</text><text x="640" y="${y3 + 118}" font-size="17" fill="${c.info}">ⓘ Updated 2 min ago</text>`;
  s += `<line x1="940" y1="${y3 + 40}" x2="1140" y2="${y3 + 40}" stroke="${c.border}"/><text x="940" y="${y3 + 70}" font-size="13" fill="${c.text3}">border (decorative)</text>`;

  // Map swatch
  const m = c.map, y4 = 630;
  s += `<rect x="40" y="${y4}" width="1120" height="200" rx="16" fill="${m.land}"/>`;
  s += `<path d="M40 ${y4 + 150} Q 300 ${y4 + 120} 520 ${y4 + 200}" stroke="${m.water}" stroke-width="40" fill="none"/>`;
  s += `<rect x="760" y="${y4 + 20}" width="160" height="90" rx="8" fill="${m.park}"/>`;
  s += `<path d="M60 ${y4 + 40} L 1140 ${y4 + 60}" stroke="${m.roadMotorway}" stroke-width="12"/><path d="M200 ${y4} L 260 ${y4 + 200}" stroke="${m.roadMajor}" stroke-width="9"/><path d="M600 ${y4} L 640 ${y4 + 200}" stroke="${m.roadMid}" stroke-width="6"/><path d="M900 ${y4 + 120} L 1140 ${y4 + 180}" stroke="${m.roadMinor}" stroke-width="4"/>`;
  const route = `M80 ${y4 + 170} C 300 ${y4 + 60} 500 ${y4 + 160} 700 ${y4 + 90} S 1000 ${y4 + 40} 1120 ${y4 + 110}`;
  s += `<path d="${route}" stroke="${c.brand}" stroke-opacity="0.3" stroke-width="18" fill="none" stroke-linecap="round"/><path d="${route}" stroke="${c.brand}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
  s += `<text x="300" y="${y4 + 34}" font-size="15" fill="${m.label}" stroke="${m.labelHalo}" stroke-width="3" paint-order="stroke">Islamabad Expressway</text><text x="820" y="${y4 + 140}" font-size="17" font-weight="bold" fill="${m.label}" stroke="${m.labelHalo}" stroke-width="3" paint-order="stroke">Murree</text>`;
  return s + '</svg>';
}

await mkdir(OUT, { recursive: true });
for (const t of ['dark', 'sun']) {
  await sharp(Buffer.from(sheet(t))).png({ compressionLevel: 9 }).toFile(path.join(OUT, `palette-${t}.png`));
  console.log(`✓ packages/tokens/previews/palette-${t}.png`);
}
