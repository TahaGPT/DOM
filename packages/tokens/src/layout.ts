/**
 * Spacing, touch targets, radius, elevation/glow and motion tokens.
 */
import { colors, type ThemeName } from './colors.ts';
import { parseColor } from './contrast.ts';

/** 4-pt spacing scale (dp / px). Keys follow Tailwind-style steps: space[4] = 16. */
export const space = { 0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48, 16: 64 } as const;
export type SpaceStep = keyof typeof space;

/**
 * Minimum touch-target sizes (dp). Fitts's law + gloves (situational impairment):
 *   min  — every interactive element in the app (≥ WCAG 2.5.8's 24px, matches Material/HIG 44–48)
 *   ride — anything usable in RideMode
 *   sos  — the SOS control
 */
export const target = { min: 48, ride: 72, sos: 96 } as const;

export const radius = { sm: 10, md: 16, lg: 24, pill: 999 } as const;

/**
 * Glow is DECORATION only — it never carries meaning (status always uses colour + icon + text).
 * Expressed for both React Native (shadow*) and web (box-shadow). Android ignores coloured shadows; acceptable.
 * Derived from the theme's brand colour so Sun mode gets its darker orange automatically.
 */
export function glow(theme: ThemeName, kind: 'brand' | 'none' = 'brand') {
  if (kind === 'none') {
    return { shadowColor: '#000000', shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0, web: 'none' } as const;
  }
  const c = parseColor(colors[theme].brand);
  const opacity = theme === 'dark' ? 0.35 : 0.2;
  return {
    shadowColor: colors[theme].brand, shadowOpacity: opacity, shadowRadius: 24, shadowOffset: { width: 0, height: 0 },
    elevation: 0, web: `0 0 24px rgba(${c.r},${c.g},${c.b},${opacity})`,
  } as const;
}

/** Motion: short and functional. Everything is gated by the OS Reduce Motion setting (useReducedMotion). */
export const motion = {
  duration: { fast: 150, base: 200, slow: 250 },
  /** cubic-bezier(0.2, 0, 0, 1) — "standard" easing */
  easing: { standard: [0.2, 0, 0, 1] as const },
  spring: { damping: 18, stiffness: 220, mass: 1 },
  /** RideMode: no decorative motion. State changes may animate up to this duration. */
  rideModeMaxDuration: 150,
} as const;

/** Durations to use when the user has Reduce Motion on (crossfade-only, effectively instant). */
export const reducedMotion = { duration: { fast: 0, base: 0, slow: 0 } } as const;
