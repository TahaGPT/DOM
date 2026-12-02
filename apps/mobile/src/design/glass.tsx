/**
 * Glass (design decision 2026-12-02, owner request): frosted, translucent surfaces over a softly blurred picture, in the dark theme.
 *
 *   <GlassLayer>    (glassLayer.tsx, kept apart because it needs the router) around the navigator: swaps in the glass colours
 *                   (transparent screens, translucent surfaces) while glass is on
 *   <GlassScreen>   the root of every screen: draws the picture behind it, then the safe-area content (each screen carries its own
 *                   picture, so a slide transition never shows two pictures overlapping)
 *
 * Glass is OFF, and everything is solid exactly as before, in: Sun mode (direct sunlight needs solid contrast), RideMode and the ride
 * recording screen, the crash countdown and every SOS screen (nothing may reduce contrast in an emergency or at speed), when the rider
 * turns it off in Settings, and on iOS when "Reduce Transparency" is on. Contrast on glass is proven by packages/tokens glass.test.ts.
 */
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Image, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, type SafeAreaViewProps } from 'react-native-safe-area-context';
import { create } from 'zustand';
import type { ThemeName } from '@dom/tokens';
import { kv } from '@/lib/kv';
import { useTheme } from './theme';

export const GLASS_KEY = 'pref.glass';

export const useGlassPref = create<{ enabled: boolean; set: (v: boolean) => void }>((set) => ({
  enabled: kv.get(GLASS_KEY) !== '0',
  set: (v) => {
    kv.set(GLASS_KEY, v ? '1' : '0');
    set({ enabled: v });
  },
}));

/** Screens that must stay solid, whatever the setting. */
export function usesSolidBackground(segments: readonly string[]): boolean {
  return segments[0] === 'sos' || segments.includes('ridemode') || segments.includes('recording');
}

export function glassActive(a: { theme: ThemeName; enabled: boolean; reduceTransparency: boolean; segments: readonly string[] }): boolean {
  return a.theme === 'dark' && a.enabled && !a.reduceTransparency && !usesSolidBackground(a.segments);
}

/** iOS "Reduce Transparency". Android has no such setting. */
export function useReduceTransparency(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let alive = true;
    AccessibilityInfo.isReduceTransparencyEnabled().then((v) => alive && setOn(v)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setOn);
    return () => { alive = false; sub.remove(); };
  }, []);
  return on;
}

const BACKDROP = require('../../../../assets/brand/glass-bg-dark.jpg');

/** The picture. Decorative: hidden from screen readers, never takes touches. */
export function GlassBackdrop() {
  // an explicit size (not just absoluteFill): on Android the picture was drawn at its native size and cropped to the middle
  const { width, height } = useWindowDimensions();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="glass-backdrop">
      <Image source={BACKDROP} resizeMode="cover" resizeMethod="scale" style={{ position: 'absolute', top: 0, left: 0, width, height }} fadeDuration={0} />
    </View>
  );
}

/** The root of a screen: the picture behind, then the safe-area content. Takes the same props as SafeAreaView. */
export function GlassScreen({ style, children, ...rest }: SafeAreaViewProps) {
  const { glass, colors: c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {glass?.active === true && <GlassBackdrop />}
      <SafeAreaView {...rest} style={style}>{children}</SafeAreaView>
    </View>
  );
}
