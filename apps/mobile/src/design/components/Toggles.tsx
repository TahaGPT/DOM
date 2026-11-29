/**
 * Toggles (F0.3, revised 2026-11-27 after phone review):
 *   ThemeToggle      — moon ↔ sun icon button; cross-fades + quarter-turns the glyphs and triggers the theme's
 *                      circular reveal from the button's centre (smooth dark ↔ light transition).
 *   TextSizeControl  — icon-based text size: three "Aa" glyphs of increasing size (100 / 150 / 200 %).
 *   Switch           — DOM's own switch so it looks identical on Android, iOS and web (the system switch showed a
 *                      teal knob): orange track + PURE BLACK knob when on (black-on-orange rule), grey when off.
 * All are labelled for screen readers and at least 48 dp.
 */
import { useEffect } from 'react';
import { Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { haptic } from '../haptics';
import { useTheme } from '../theme';
import { Icon } from './icons';

export function ThemeToggle({ testID = 'theme-toggle' }: { testID?: string }) {
  const { name, colors: c, target, toggleTheme } = useTheme();
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const p = useSharedValue(name === 'sun' ? 1 : 0); // 0 = moon (dark), 1 = sun

  useEffect(() => {
    p.value = reduce ? (name === 'sun' ? 1 : 0) : withTiming(name === 'sun' ? 1 : 0, { duration: 300, easing: Easing.out(Easing.cubic) });
  }, [name, reduce, p]);

  const moonStyle = useAnimatedStyle(() => ({ opacity: 1 - p.value, transform: [{ rotate: `${p.value * 90}deg` }, { scale: 1 - p.value * 0.4 }] }));
  const sunStyle = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ rotate: `${(1 - p.value) * -90}deg` }, { scale: 0.6 + p.value * 0.4 }] }));

  // the reveal grows from the finger; no coordinates (keyboard / screen reader / tests) → instant switch
  const onPress = (e?: GestureResponderEvent) => {
    haptic.light();
    const ne = e?.nativeEvent;
    toggleTheme(ne && typeof ne.pageX === 'number' ? { x: ne.pageX, y: ne.pageY } : undefined);
  };

  const size = target.min;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={t('theme.label')}
      accessibilityHint={name === 'dark' ? t('theme.toLight') : t('theme.toDark')}
      accessibilityState={{ checked: name === 'sun' }}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.round,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: pressed ? c.surface3 : c.surface2, borderColor: c.borderStrong },
      ]}
    >
      <Animated.View testID="theme-toggle-moon-glyph" style={[styles.glyph, moonStyle]}>
        <Icon name="themeDark" size={22} color={c.text1} />
      </Animated.View>
      <Animated.View testID="theme-toggle-sun-glyph" style={[styles.glyph, sunStyle]}>
        <Icon name="themeLight" size={24} color={c.brandInk} />
      </Animated.View>
    </Pressable>
  );
}

export type TextScale = 1 | 1.5 | 2;
const SCALES: { value: TextScale; glyph: number }[] = [
  { value: 1, glyph: 16 },
  { value: 1.5, glyph: 22 },
  { value: 2, glyph: 28 },
];

export function TextSizeControl({ value, onChange, testID = 'text-size' }: { value: TextScale; onChange: (v: TextScale) => void; testID?: string }) {
  const { colors: c, target, radius } = useTheme();
  const { t } = useTranslation();
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={t('textSize.label')} style={[styles.sizeRow, { borderColor: c.borderStrong, borderRadius: radius.pill, backgroundColor: c.surface2 }]}>
      {SCALES.map((s) => {
        const selected = s.value === value;
        return (
          <Pressable
            key={s.value}
            testID={`${testID}-${s.value}`}
            accessibilityRole="radio"
            accessibilityLabel={t('textSize.option', { percent: Math.round(s.value * 100) })}
            accessibilityState={{ selected, checked: selected }}
            onPress={() => {
              haptic.light();
              onChange(s.value);
            }}
            style={[styles.sizeBtn, { width: target.min + 8, height: target.min, borderRadius: radius.pill, backgroundColor: selected ? c.brand : 'transparent' }]}
          >
            <Icon name="textSize" size={s.glyph} color={selected ? c.onBrand : c.text2} />
          </Pressable>
        );
      })}
    </View>
  );
}

const TRACK_W = 52;
const TRACK_H = 32;
const KNOB = 24;

/** Visual switch (state shown by colour + knob position). Wrap it in a labelled row, or pass a label. */
export function Switch({ value, onChange, accessibilityLabel, testID }: { value: boolean; onChange?: (v: boolean) => void; accessibilityLabel?: string; testID?: string }) {
  const { colors: c } = useTheme();
  const reduce = useReducedMotion();
  const x = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    x.value = reduce ? (value ? 1 : 0) : withTiming(value ? 1 : 0, { duration: 160, easing: Easing.out(Easing.quad ?? Easing.cubic) });
  }, [value, reduce, x]);
  const knobStyle = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * (TRACK_W - KNOB - 8) }] }));
  const body = (
    <View
      style={[
        styles.track,
        { backgroundColor: value ? c.brand : c.surface3, borderColor: value ? c.brand : c.borderStrong },
      ]}
    >
      <Animated.View testID={testID ? `${testID}-knob` : undefined} style={[styles.knob, { backgroundColor: value ? c.onBrand : c.text2 }, knobStyle]} />
    </View>
  );
  if (!onChange) return body; // decorative inside a labelled row (the row is the control)
  return (
    <Pressable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value }}
      onPress={() => {
        haptic.light();
        onChange(!value);
      }}
      hitSlop={8}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  glyph: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  sizeRow: { flexDirection: 'row', alignSelf: 'flex-start', padding: 4, gap: 4, borderWidth: 1 },
  sizeBtn: { alignItems: 'center', justifyContent: 'center' },
  track: { width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, borderWidth: 1, padding: 3, justifyContent: 'center' },
  knob: { width: KNOB, height: KNOB, borderRadius: KNOB / 2 },
});
