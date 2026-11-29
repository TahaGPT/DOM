/**
 * Chip + StatusPill (F0.3).
 * StatusPill ALWAYS renders colour + icon + text — both `icon` and `label` are required by the type, because
 * colour-only status fails ~8% of men (Week 2) and SOS red / brand orange are confusable for protanopes.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { PressableX } from './PressableX';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { haptic } from '../haptics';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './icons';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: IconName;
  testID?: string;
};

/** Filter / choice chip. Selected = brand tint + brand outline + check mark (not colour alone). */
export function Chip({ label, selected = false, onPress, icon, testID }: ChipProps) {
  const { colors: c, radius, target } = useTheme();
  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={() => {
        haptic.light();
        onPress?.();
      }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.chip,
        {
          minHeight: target.min - 8,
          borderRadius: radius.pill,
          backgroundColor: selected ? c.brandTint : pressed ? c.surface2 : 'transparent',
          borderColor: selected ? c.brandInk : c.borderStrong,
        },
      ]}
    >
      {selected ? <Icon name="check" size={16} color={c.brandInk} /> : icon ? <Icon name={icon} size={16} color={c.text2} /> : null}
      <AppText variant="label" tone={selected ? 'text1' : 'text2'}>
        {label}
      </AppText>
    </PressableX>
  );
}

export type StatusTone = 'ok' | 'caution' | 'sos' | 'info' | 'neutral' | 'live';
export type StatusPillProps = {
  tone: StatusTone;
  /** required: what the status means, in words */
  label: string;
  /** required: a shape cue in addition to colour */
  icon: IconName;
  testID?: string;
};

export function StatusPill({ tone, label, icon, testID }: StatusPillProps) {
  const { colors: c, radius } = useTheme();
  const map = {
    ok: { bg: c.ok, fg: 'onOk' as const },
    caution: { bg: c.caution, fg: 'onCaution' as const },
    sos: { bg: c.sos, fg: 'onSos' as const },
    info: { bg: c.info, fg: 'onInfo' as const },
    neutral: { bg: c.surface3, fg: 'text1' as const },
    live: { bg: c.sos, fg: 'onSos' as const },
  }[tone];
  return (
    <View
      testID={testID}
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={[styles.pill, { backgroundColor: map.bg, borderRadius: radius.pill }]}
    >
      {tone === 'live' ? <LiveDot color={c[map.fg]} /> : <Icon name={icon} size={14} color={c[map.fg]} strokeWidth={2.5} />}
      <AppText variant="caption" tone={map.fg}>
        {label}
      </AppText>
    </View>
  );
}

/** Pulsing dot for LIVE sharing; static when Reduce Motion is on. */
function LiveDot({ color }: { color: string }) {
  const reduce = useReducedMotion();
  const o = useSharedValue(1);
  useEffect(() => {
    if (!reduce) o.value = withRepeat(withTiming(0.35, { duration: 700 }), -1, true);
  }, [reduce, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }, style]} />;
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, borderWidth: 1, alignSelf: 'flex-start' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 4, alignSelf: 'flex-start' },
});
