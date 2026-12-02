/** Wraps the navigator: while glass is on, screens see transparent backgrounds and translucent surfaces (design/glass.tsx explains when). */
import { useMemo, type ReactNode } from 'react';
import { useSegments } from 'expo-router';
import { glassColors, glassExtras } from '@dom/tokens';
import { glassActive, useGlassPref, useReduceTransparency } from './glass';
import { ThemeContext, useTheme, type ThemeValue } from './theme';

export function GlassLayer({ children }: { children: ReactNode }) {
  const base = useTheme();
  const segments = useSegments();
  const enabled = useGlassPref((s) => s.enabled);
  const reduceTransparency = useReduceTransparency();
  const active = glassActive({ theme: base.name, enabled, reduceTransparency, segments });
  const value = useMemo<ThemeValue>(
    () => (active ? { ...base, colors: glassColors(base.colors), glass: { active: true, highlight: glassExtras.highlight, solid: glassExtras.solid, blur: glassExtras.blurIntensity } } : base),
    [active, base],
  );
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

