/**
 * Glass (dark theme only): frosted, translucent surfaces over a softly blurred background picture.
 *
 * How it stays readable: the picture (assets/brand/glass-bg-dark.jpg, made by tools/brand/glass-bg.mjs) is darkened until its
 * brightest pixel has a relative luminance of at most `peakLuminance`. Every glass fill is translucent but dark, so the WORST
 * case behind any text is "this fill over that brightest pixel". glass.test.ts composites exactly that and checks every text colour
 * the UI uses against it. A brighter picture, or a lighter fill, makes that test fail instead of making text hard to read.
 *
 * Where glass is NOT used (see apps/mobile/src/design/glass.tsx): Sun mode (direct sunlight needs solid, high contrast), RideMode,
 * crash countdown and SOS screens (nothing may reduce contrast in an emergency or at speed), and when the rider turns it off.
 */
import type { ColorValue, ThemeColors } from './colors.ts';

/** Measured from the picture file by tools/brand/glass-bg.mjs; a test checks these two numbers still match assets/brand/glass-bg.json. */
export const GLASS_BACKDROP = { peakLuminance: 0.045, peakColor: '#612904' } as const;

/** Replaces these tokens while glass is on. `bg` is transparent: the picture shows through; everything else frosts over it. */
export const glassOverrides = {
  bg: 'transparent',
  surface: 'rgba(16,16,18,0.64)',
  surface2: 'rgba(28,28,32,0.66)',
  surface3: 'rgba(36,36,41,0.74)',
  /** decorative hairline only (meaningful outlines stay `borderStrong`) */
  border: 'rgba(255,255,255,0.14)',
  /** secondary text is a little lighter on glass (like Apple's vibrancy labels): the picture behind is brighter than plain black */
  text2: '#C6C6CC',
  text3: '#A8A8B0',
  /** the picture glows amber in one corner: coloured TEXT and meaningful outlines are a shade lighter so they hold their minimum contrast there */
  brandInk: '#FF8A3D',
  sosInk: '#FF8A8E',
  borderStrong: '#9A9AA3',
} as const satisfies Partial<Record<keyof ThemeColors, ColorValue>>;

export const glassExtras = {
  /** the light catching the top rim of a panel */
  highlight: 'rgba(255,255,255,0.20)',
  /** panels that float over MOVING content (sheets, dialogs, toasts, bars) are nearly opaque: at most 6% of whatever is behind shows */
  solid: 'rgba(14,14,16,0.94)',
  /** real blur is used only for a few large bars and sheets (it is expensive); cards frost through their translucent fill */
  blurIntensity: 40,
} as const;

export function glassColors(base: ThemeColors): ThemeColors {
  return { ...base, ...glassOverrides };
}
