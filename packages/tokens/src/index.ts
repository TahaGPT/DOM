/**
 * @dom/tokens — the single source of truth for DOM's visual design (F0.2).
 * No React / React Native imports here: the package is shared by apps/mobile, apps/live and tooling.
 * React bindings (ThemeProvider, useTheme, NativeWind vars) live in apps/mobile/src/design (F0.2 Part B).
 */
export { colors, BRAND_ORANGE_MEASURED } from './colors.ts';
export type { ThemeName, ThemeColors, ColorToken, MapColorToken, ColorValue } from './colors.ts';
export { parseColor, composite, relativeLuminance, contrastRatio, toRgbTriplet, THRESHOLDS } from './contrast.ts';
export type { RGB, RGBA, ContrastKind } from './contrast.ts';
export { pairs, forbiddenPairs, evaluatePairs, assertPairs, resolveToken } from './pairs.ts';
export type { Pair, PairResult } from './pairs.ts';
export { fontFamily, fontManifest, textStyles, forLanguage, URDU_SCALE, LARGE_TEXT, MAX_FONT_SCALE, MIN_FONT_SIZE } from './typography.ts';
export type { TextStyleToken, TextStyleName, FontFamilyToken } from './typography.ts';
export { space, target, radius, glow, motion, reducedMotion } from './layout.ts';
export type { SpaceStep } from './layout.ts';
export { themeVars, tailwindPreset } from './tailwind.ts';
export { GLASS_BACKDROP, glassOverrides, glassExtras, glassColors } from './glass.ts';

import { colors, type ThemeName } from './colors.ts';
import { textStyles } from './typography.ts';
import { space, target, radius, motion } from './layout.ts';

/** Everything a component needs for one theme, in one object (what useTheme() returns in Part B). */
export function theme(name: ThemeName) {
  return { name, colors: colors[name], text: textStyles, space, target, radius, motion } as const;
}
export type Theme = ReturnType<typeof theme>;
