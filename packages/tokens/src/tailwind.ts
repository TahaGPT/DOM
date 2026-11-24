/**
 * Tailwind / NativeWind bridge.
 *
 * Colours are exposed as CSS variables so switching dark ↔ Sun is a variable swap (no re-styling):
 *   preset:   colors.brand = 'rgb(var(--dom-brand) / <alpha-value>)'
 *   runtime:  <View style={vars(themeVars('sun'))}>  (NativeWind v4 `vars()`; wired in F0.2 Part B)
 * Translucent tokens (brandTint, scrim) are passed through whole and do not support Tailwind's opacity modifier.
 */
import { colors, type ThemeName } from './colors.ts';
import { parseColor, toRgbTriplet } from './contrast.ts';
import { space, radius, target } from './layout.ts';
import { textStyles, fontFamily } from './typography.ts';

const isOpaque = (c: string) => parseColor(c).a === 1;
const flatten = (theme: ThemeName): Array<[string, string]> => {
  const c = colors[theme];
  const top = Object.entries(c).filter(([k]) => k !== 'map') as Array<[string, string]>;
  const map = Object.entries(c.map).map(([k, v]) => [`map-${k}`, v] as [string, string]);
  return [...top, ...map];
};

/** CSS custom properties for one theme: `{ '--dom-brand': '252 107 5', '--dom-brandTint': 'rgba(...)' }`. */
export function themeVars(theme: ThemeName): Record<`--dom-${string}`, string> {
  const out: Record<`--dom-${string}`, string> = {};
  for (const [name, value] of flatten(theme)) out[`--dom-${name}`] = isOpaque(value) ? toRgbTriplet(value) : value;
  return out;
}

/** Tailwind preset consumed by apps/mobile/tailwind.config.js (and apps/live). */
export function tailwindPreset() {
  const colorEntries = flatten('dark').map(([name, value]) => [
    name,
    isOpaque(value) ? `rgb(var(--dom-${name}) / <alpha-value>)` : `var(--dom-${name})`,
  ]);
  const px = (n: number) => `${n}px`;
  return {
    theme: {
      extend: {
        colors: Object.fromEntries(colorEntries),
        spacing: Object.fromEntries(Object.entries(space).map(([k, v]) => [k, px(v)])),
        borderRadius: Object.fromEntries(Object.entries(radius).map(([k, v]) => [k, px(v)])),
        minHeight: { target: px(target.min), 'target-ride': px(target.ride), 'target-sos': px(target.sos) },
        minWidth: { target: px(target.min), 'target-ride': px(target.ride), 'target-sos': px(target.sos) },
        fontFamily: Object.fromEntries(Object.entries(fontFamily).map(([k, v]) => [k, [v]])),
        fontSize: Object.fromEntries(Object.entries(textStyles).map(([k, v]) => [k, [px(v.fontSize), { lineHeight: px(v.lineHeight) }]])),
      },
    },
  };
}
