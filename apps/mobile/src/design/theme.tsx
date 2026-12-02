/**
 * Theme (F0.2 Part B). One source: @dom/tokens.
 *
 * Preference: 'dark' (default) | 'sun' (light, for direct sunlight) | 'auto'.
 * 'auto' = dark everywhere, and Sun only while RideMode has the rider's Sun toggle on (F2.2 calls setRideSun).
 * The preference is persisted in the kv store.
 *
 * toggleTheme(origin): the moon/sun ThemeToggle uses this for a smooth CIRCULAR REVEAL — a disc in the NEW theme's
 * background grows from the toggle until it covers the screen (300 ms), the theme switches underneath it, then the
 * disc fades away (200 ms) revealing the new theme. Reduce Motion → instant switch.
 * Components read colours/text styles with useTheme(); NativeWind classes read the same values through the
 * CSS variables applied by <ThemeRoot> (vars(themeVars(name))).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type ViewProps } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { vars } from 'nativewind';
import { colors, motion, radius, space, target, textStyles, themeVars, type ThemeColors, type ThemeName } from '@dom/tokens';
import { kv } from '@/lib/kv';

export type ThemePreference = 'dark' | 'sun' | 'auto';
export const THEME_KEY = 'pref.theme';
export const REVEAL_MS = 300;
export const REVEAL_FADE_MS = 200;

export function resolveTheme(pref: ThemePreference, rideSun: boolean): ThemeName {
  if (pref === 'auto') return rideSun ? 'sun' : 'dark';
  return pref;
}

const parsePref = (v: string | null): ThemePreference => (v === 'sun' || v === 'auto' ? v : 'dark');

type Transition = { to: ThemeName; x: number; y: number; id: number };

/** Glass state for the current screen (design/glass.tsx). Inactive means: solid surfaces exactly as before. */
export type GlassState = {
  active: boolean;
  /** the light on a panel's top rim (transparent when inactive) */
  highlight: string;
  /** a near-opaque panel fill for sheets, dialogs and bars that float over moving content (the plain surface when inactive) */
  solid: string;
  /** blur strength for the few large bars and sheets that use real blur; 0 = none */
  blur: number;
};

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
  /** dark ↔ sun with a circular reveal from `origin` (window coordinates, e.g. the toggle's centre) */
  toggleTheme: (origin?: { x: number; y: number }) => void;
  /** RideMode's Sun toggle (only affects 'auto') */
  setRideSun: (on: boolean) => void;
  /** internal: the running reveal, rendered by ThemeRoot */
  transition: Transition | null;
  glass: GlassState;
};

export const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children, initial }: { children: ReactNode; initial?: ThemePreference }) {
  const [preference, setPref] = useState<ThemePreference>(() => initial ?? parsePref(kv.get(THEME_KEY)));
  const [rideSun, setRideSun] = useState(false);
  const [transition, setTransition] = useState<Transition | null>(null);
  const reduceMotion = useReducedMotion();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const nextId = useRef(1);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const setPreference = useCallback((p: ThemePreference) => {
    setPref(p);
    kv.set(THEME_KEY, p);
  }, []);

  const name = resolveTheme(preference, rideSun);

  const toggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const to: ThemeName = name === 'dark' ? 'sun' : 'dark';
      if (reduceMotion || !origin) {
        setPreference(to);
        return;
      }
      if (transition) return; // one reveal at a time
      setTransition({ to, x: origin.x, y: origin.y, id: nextId.current++ });
      timers.current.push(setTimeout(() => setPreference(to), REVEAL_MS));
      timers.current.push(setTimeout(() => setTransition(null), REVEAL_MS + REVEAL_FADE_MS));
    },
    [name, reduceMotion, setPreference, transition],
  );

  const value = useMemo<ThemeValue>(
    () => ({ name, preference, colors: colors[name], text: textStyles, space, target, radius, motion, setPreference, toggleTheme, setRideSun, transition, glass: { active: false, highlight: 'transparent', solid: colors[name].surface, blur: 0 } }),
    [name, preference, setPreference, toggleTheme, transition],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeValue {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme() must be used inside <ThemeProvider>');
  return v;
}

/** Applies the theme's CSS variables (for NativeWind classes) and background to a subtree, and hosts the reveal. */
export function ThemeRoot({ style, children, ...rest }: ViewProps) {
  const { name, colors: c, transition } = useTheme();
  const themeStyle = useMemo(() => vars(themeVars(name)), [name]);
  return (
    <View {...rest} style={[{ flex: 1, backgroundColor: c.bg }, themeStyle, style]}>
      {children}
      {transition && <Reveal key={transition.id} transition={transition} />}
    </View>
  );
}

function Reveal({ transition }: { transition: Transition }) {
  const { width, height } = useWindowDimensions();
  // radius needed to cover the farthest screen corner from the origin
  const r = Math.hypot(Math.max(transition.x, width - transition.x), Math.max(transition.y, height - transition.y));
  const scale = useSharedValue(0);
  const opacity = useSharedValue(1);
  useEffect(() => {
    scale.value = withTiming(1, { duration: REVEAL_MS, easing: Easing.out(Easing.cubic) });
    // fade only after the disc has covered the screen (the theme switches underneath at that moment)
    const t = setTimeout(() => {
      opacity.value = withTiming(0, { duration: REVEAL_FADE_MS });
    }, REVEAL_MS);
    return () => clearTimeout(t);
  }, [scale, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ scale: scale.value }] }));
  return (
    <Animated.View
      testID="theme-reveal"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.disc,
        { width: r * 2, height: r * 2, borderRadius: r, left: transition.x - r, top: transition.y - r, backgroundColor: colors[transition.to].bg },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({ disc: { position: 'absolute', zIndex: 1000 } });
