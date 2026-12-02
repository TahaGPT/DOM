/**
 * WCAG 2.x contrast utilities. "Measure it; do not judge by eye" (CS3014 Prototype lecture).
 * Supports #RGB, #RRGGBB and rgba(r,g,b,a). Translucent colours are composited over a backdrop first.
 */

export type RGB = { r: number; g: number; b: number };
export type RGBA = RGB & { a: number };

export function parseColor(input: string): RGBA {
  const s = input.trim();
  if (s === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
  let m = /^#([0-9a-f]{3})$/i.exec(s);
  if (m) {
    const [r, g, b] = m[1]!.split('').map((c) => parseInt(c + c, 16)) as [number, number, number];
    return { r, g, b, a: 1 };
  }
  m = /^#([0-9a-f]{6})$/i.exec(s);
  if (m) {
    const n = parseInt(m[1]!, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
  }
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*(0|1|0?\.\d+))?\s*\)$/i.exec(s);
  if (m) {
    const [r, g, b] = [m[1], m[2], m[3]].map(Number) as [number, number, number];
    const a = m[4] === undefined ? 1 : Number(m[4]);
    if ([r, g, b].some((v) => v > 255)) throw new Error(`Colour channel out of range: ${input}`);
    return { r, g, b, a };
  }
  throw new Error(`Unsupported colour format: ${input}`);
}

/** Alpha-composite `top` over an opaque `bottom`. */
export function composite(top: RGBA, bottom: RGB): RGB {
  const a = top.a;
  return {
    r: Math.round(top.r * a + bottom.r * (1 - a)),
    g: Math.round(top.g * a + bottom.g * (1 - a)),
    b: Math.round(top.b * a + bottom.b * (1 - a)),
  };
}

export function relativeLuminance({ r, g, b }: RGB): number {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/**
 * Contrast ratio between foreground and background.
 * `backdrop` (default black) is what a translucent background sits on — e.g. a brandTint chip on the theme surface.
 */
export function contrastRatio(fg: string, bg: string, backdrop: string = '#000000'): number {
  const base = parseColor(backdrop);
  if (base.a !== 1) throw new Error('backdrop must be opaque');
  const bgRgb = composite(parseColor(bg), base);
  const fgRgb = composite(parseColor(fg), bgRgb);
  const [hi, lo] = [relativeLuminance(fgRgb), relativeLuminance(bgRgb)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** WCAG thresholds used by DOM. */
export const THRESHOLDS = {
  text: 4.5,   // normal text (SC 1.4.3 AA)
  large: 3,    // ≥ 18pt regular or ≥ 14pt bold (SC 1.4.3 AA large)
  ui: 3,       // non-text UI components & graphical objects (SC 1.4.11)
} as const;
export type ContrastKind = keyof typeof THRESHOLDS;

/** "#RRGGBB" → "R G B" (space-separated, for CSS variables / NativeWind `vars()`). */
export function toRgbTriplet(hex: string): string {
  const c = parseColor(hex);
  if (c.a !== 1) throw new Error(`toRgbTriplet expects an opaque colour, got ${hex}`);
  return `${c.r} ${c.g} ${c.b}`;
}
