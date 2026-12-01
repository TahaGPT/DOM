/**
 * Every foreground/background colour combination the UI is ALLOWED to use, with its WCAG requirement.
 * If a screen needs a combination that is not listed here, add it here first — the contrast test will tell you
 * whether it passes in both themes. Components (F0.3) and the gallery read this list.
 */
import { colors, type ColorToken, type MapColorToken, type ThemeName } from './colors.ts';
import { contrastRatio, THRESHOLDS, type ContrastKind } from './contrast.ts';

export type Pair = {
  fg: ColorToken | `map.${MapColorToken}`;
  bg: ColorToken | `map.${MapColorToken}`;
  kind: ContrastKind;
  /** What the pair is used for (shown in the contrast report). */
  use: string;
  /** For translucent backgrounds: the surface they sit on. Defaults to `bg`. */
  over?: ColorToken;
};

const SURFACES = ['bg', 'surface', 'surface2', 'surface3'] as const;

export const pairs: Pair[] = [
  // Body text on every surface
  ...(['text1', 'text2', 'text3'] as const).flatMap((fg) =>
    SURFACES.map((bg): Pair => ({ fg, bg, kind: 'text', use: `${fg} text on ${bg}` }))),

  // Labels on filled controls / pills
  { fg: 'onBrand', bg: 'brand', kind: 'text', use: 'Primary button label' },
  { fg: 'onBrand', bg: 'brandPressed', kind: 'text', use: 'Primary button label (pressed)' },
  { fg: 'onSos', bg: 'sos', kind: 'text', use: 'SOS button / pill label' },
  { fg: 'onCaution', bg: 'caution', kind: 'text', use: 'Caution pill label' },
  { fg: 'onOk', bg: 'ok', kind: 'text', use: 'OK pill label ("I\'M OK")' },
  { fg: 'onInfo', bg: 'info', kind: 'text', use: 'Info pill label' },
  { fg: 'text1', bg: 'brandTint', over: 'surface', kind: 'text', use: 'Selected chip text (brand tint on surface)' },
  { fg: 'text1', bg: 'brandTint', over: 'surface2', kind: 'text', use: 'Selected chip text (brand tint on surface2)' },

  // Coloured text on plain backgrounds
  // Coloured TEXT on plain backgrounds always uses the *Ink tokens
  // (no brand-coloured text on surface3 — the input background: 3.95:1 in Sun mode; links never sit there)
  ...(['bg', 'surface', 'surface2'] as const).map((bg): Pair => ({ fg: 'brandInk', bg, kind: 'text', use: `Brand-coloured link/label on ${bg}` })),
  ...(['bg', 'surface'] as const).flatMap((bg) => [
    { fg: 'cautionInk', bg, kind: 'text', use: `Caution status text on ${bg} (e.g. "1.4 km behind")` } as Pair,
    { fg: 'okInk', bg, kind: 'text', use: `OK status text on ${bg} (e.g. "Sent ✓")` } as Pair,
    { fg: 'infoInk', bg, kind: 'text', use: `Info text on ${bg}` } as Pair,
    { fg: 'sosInk', bg, kind: 'text', use: `Error / SOS text on ${bg}` } as Pair,
  ]),

  // Large text (≥ 18pt): RideMode HUD numerals, read at a glance in sunlight
  { fg: 'text1', bg: 'bg', kind: 'large', use: 'RideMode HUD numerals (speed, distance)' },
  { fg: 'text2', bg: 'bg', kind: 'large', use: 'HUD units (km/h, km)' },

  // Non-text UI (SC 1.4.11): shapes and boundaries must be distinguishable
  ...SURFACES.map((bg): Pair => ({ fg: 'borderStrong', bg, kind: 'ui', use: `Input/chip outline on ${bg}` })),
  ...(['bg', 'surface'] as const).flatMap((bg) => [
    { fg: 'focus', bg, kind: 'ui', use: `Focus ring on ${bg}` } as Pair,
    { fg: 'sos', bg, kind: 'ui', use: `SOS button shape on ${bg}` } as Pair,
    { fg: 'brandInk', bg, kind: 'ui', use: `Brand icon / chip check / focused input border on ${bg}` } as Pair,
    { fg: 'cautionInk', bg, kind: 'ui', use: `Caution icon on ${bg}` } as Pair,
    { fg: 'okInk', bg, kind: 'ui', use: `OK icon on ${bg}` } as Pair,
    { fg: 'sosInk', bg, kind: 'ui', use: `Error icon / error input border on ${bg}` } as Pair,
  ]),
  ...(['surface2', 'surface3'] as const).map((bg): Pair => ({ fg: 'brandInk', bg, kind: 'ui', use: `Focused input border / selected chip outline on ${bg}` })),

  // Map
  { fg: 'map.label', bg: 'map.land', kind: 'text', use: 'Map label on land' },
  ...(['surface', 'surface2'] as const).flatMap((bg) => (['chart1', 'chart2'] as const).map((fg): Pair => ({ fg, bg, kind: 'ui', use: `Chart series ${fg} on ${bg}` }))),
  { fg: 'brandInk', bg: 'map.land', kind: 'ui', use: 'Route line on map land' },
  { fg: 'brandInk', bg: 'map.roadMajor', kind: 'ui', use: 'Route line over a major road' },
];

/**
 * Combinations that must NEVER be used, kept here so the rule is executable.
 * The test asserts each one really fails (so the documentation stays truthful) and that none appears in `pairs`.
 */
export const forbiddenPairs: Array<{ theme: ThemeName; fg: string; bg: ColorToken; reason: string }> = [
  { theme: 'dark', fg: '#FFFFFF', bg: 'brand', reason: 'White on DOM Orange is 2.9:1 — fails AA. Use onBrand (black).' },
  { theme: 'dark', fg: '#FFFFFF', bg: 'caution', reason: 'White on caution yellow is unreadable. Use onCaution (black).' },
  { theme: 'dark', fg: '#FFFFFF', bg: 'ok', reason: 'White on OK green fails AA. Use onOk (black).' },
  { theme: 'sun', fg: '#FFFFFF', bg: 'brand', reason: 'Same orange in Sun mode, same rule: black label, never white.' },
];

export type PairResult = Pair & { theme: ThemeName; ratio: number; required: number; pass: boolean; fgHex: string; bgHex: string };

export function resolveToken(theme: ThemeName, token: string): string {
  const c = colors[theme];
  if (token.startsWith('map.')) {
    const key = token.slice(4) as MapColorToken;
    const v = c.map[key];
    if (!v) throw new Error(`Unknown map token ${token}`);
    return v;
  }
  const v = (c as unknown as Record<string, string>)[token];
  if (typeof v !== 'string') throw new Error(`Unknown colour token ${token}`);
  return v;
}

export function evaluatePairs(theme: ThemeName, list: Pair[] = pairs): PairResult[] {
  return list.map((p) => {
    const fgHex = resolveToken(theme, p.fg);
    const bgHex = resolveToken(theme, p.bg);
    const backdrop = resolveToken(theme, p.over ?? (p.bg.startsWith('map.') ? 'map.land' : 'bg'));
    const ratio = contrastRatio(fgHex, bgHex, backdrop);
    const required = THRESHOLDS[p.kind];
    return { ...p, theme, ratio, required, pass: ratio >= required, fgHex, bgHex };
  });
}

/** Returns only failing pairs (empty array = theme is compliant). Used by the gallery (F0.3) and tests. */
export function assertPairs(theme: ThemeName): PairResult[] {
  return evaluatePairs(theme).filter((r) => !r.pass);
}
