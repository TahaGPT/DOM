/**
 * Theme (F0.2 Part B). One source: @dom/tokens.
 *
 * Preference: 'dark' (default) | 'sun' (high-contrast light, for direct sunlight) | 'auto'.
 * 'auto' = dark everywhere, and Sun only while RideMode has the rider's Sun toggle on (F2.2 calls setRideSun).
 * The preference is persisted in the kv store; switching re-renders instantly (no restart).
 * Components read colours/text styles with useTheme(); NativeWind classes read the same values through the
 * CSS variables applied by <ThemeRoot> (vars(themeVars(name))).
 */
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import { vars } from 'nativewind';
import { colors, motion, radius, space, target, textStyles, themeVars, type ThemeColors, type ThemeName } from '@dom/tokens';
import { kv } from '@/lib/kv';

export type ThemePreference = 'dark' | 'sun' | 'auto';
export const THEME_KEY = 'pref.theme';

export function resolveTheme(pref: ThemePreference, rideSun: boolean): ThemeName {
  if (pref === 'auto') return rideSun ? 'sun' : 'dark';
  return pref;
}

const parsePref = (v: string | null): ThemePreference => (v === 'sun' || v === 'auto' ? v : 'dark');

export type ThemeValue = {
  name: ThemeName;
  preference: ThemePreference;
  colors: ThemeColors;
  text: typeof textStyles;
  space: typeof space;
  target: typeof target;
  radius: typeof radius;
  motion: typeof motion;
  setPreference: (p: ThemePreference) => void;
  /** RideMode's Sun toggle (only affects 'auto') */
  setRideSun: (on: boolean) => void;
};

const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children, initial }: { children: ReactNode; initial?: ThemePreference }) {
  const [preference, setPref] = useState<ThemePreference>(() => initial ?? parsePref(kv.get(THEME_KEY)));
  const [rideSun, setRideSun] = useState(false);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    kv.set(THEME_KEY, p);
  }, []);

  const value = useMemo<ThemeValue>(() => {
    const name = resolveTheme(preference, rideSun);
    return { name, preference, colors: colors[name], text: textStyles, space, target, radius, motion, setPreference, setRideSun };
  }, [preference, rideSun, setPreference]);

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme() must be used inside <ThemeProvider>');
  return v;
}

/** Applies the theme's CSS variables (for NativeWind classes) and background to a subtree. */
export function ThemeRoot({ style, ...rest }: ViewProps) {
  const { name, colors: c } = useTheme();
  const themeStyle = useMemo(() => vars(themeVars(name)), [name]);
  return <View {...rest} style={[{ flex: 1, backgroundColor: c.bg }, themeStyle, style]} />;
}
