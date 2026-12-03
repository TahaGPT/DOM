/**
 * HoldButton + SosButton (F0.3). Hold-to-confirm is DOM's constraint for consequential actions (SOS, discard):
 * a constraint beats an "Are you sure?" warning (Lecture 04) and prevents pocket/bump slips.
 *   - progress ring fills over `durationMs` (default 3 s), haptic tick every second, "Keep holding…" label
 *   - onComplete fires ONCE, only after the full duration; releasing early → onCancel, nothing happens
 *   - screen readers: double-tap-and-hold performs the same long press; the hint says so
 * SosButton is always an octagon + the "SOS" label — never colour alone (orange/red confusable, Week 2).
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PressableX } from './PressableX';
import Animated, { Easing, cancelAnimation, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Polygon } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { haptic } from '../haptics';
import { useTheme } from '../theme';
import { AppText } from './AppText';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export type HoldButtonProps = {
  label: string;
  /** spoken + shown while holding; defaults to "Keep holding…" */
  holdingLabel?: string;
  onComplete: () => void;
  onCancel?: () => void;
  durationMs?: number;
  size?: number;
  tone?: 'sos' | 'brand';
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** custom face (e.g. the SOS octagon); default is a filled circle with the label */
  children?: ReactNode;
};

export const DEFAULT_HOLD_MS = 3000;

export function HoldButton({
  label,
  holdingLabel,
  onComplete,
  onCancel,
  durationMs = DEFAULT_HOLD_MS,
  size = 120,
  tone = 'sos',
  accessibilityHint,
  testID,
  style,
  children,
}: HoldButtonProps) {
  const { colors: c, motion } = useTheme();
  const { t } = useTranslation();
  const reduce = useReducedMotion();
  const [holding, setHolding] = useState(false);
  const progress = useSharedValue(0);
  const pressScale = useSharedValue(1);
  const done = useRef(false);
  const timers = useRef<{ complete?: ReturnType<typeof setTimeout>; tick?: ReturnType<typeof setInterval> }>({});

  const ringR = size / 2 - 4;
  const circumference = 2 * Math.PI * ringR;

  const clear = () => {
    if (timers.current.complete) clearTimeout(timers.current.complete);
    if (timers.current.tick) clearInterval(timers.current.tick);
    timers.current = {};
  };
  useEffect(() => clear, []);
  useEffect(() => {
    pressScale.value = holding && !reduce ? withSpring(0.95, motion.spring) : reduce ? 1 : withSpring(1, motion.spring);
  }, [holding, reduce, motion.spring, pressScale]);

  const ringProps = useAnimatedProps(() => ({ strokeDashoffset: circumference * (1 - progress.value) }));
  const faceStyle = useAnimatedStyle(() => ({ transform: [{ scale: pressScale.value }] }));

  const start = () => {
    done.current = false;
    setHolding(true);
    haptic.light();
    progress.value = 0;
    progress.value = withTiming(1, { duration: durationMs, easing: Easing.linear });
    timers.current.tick = setInterval(() => haptic.medium(), 1000);
    timers.current.complete = setTimeout(() => {
      clear();
      done.current = true;
      setHolding(false);
      haptic.heavy();
      onComplete();
    }, durationMs);
  };

  const release = () => {
    if (done.current) return;
    clear();
    setHolding(false);
    cancelAnimation(progress);
    progress.value = reduce ? 0 : withTiming(0, { duration: 150 });
    onCancel?.();
  };

  const fill = tone === 'sos' ? c.sos : c.brand;
  const seconds = Math.round(durationMs / 1000);

  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint ?? t('hold.hint', { seconds })}
      accessibilityState={{ busy: holding }}
      onPressIn={start}
      onPressOut={release}
      delayLongPress={durationMs + 1000}
      style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }, style]}
    >
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width={size} height={size}>
          <Circle cx={size / 2} cy={size / 2} r={ringR} stroke={c.border} strokeWidth={6} fill="none" />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={ringR}
            stroke={c.focus}
            strokeWidth={6}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={[circumference, circumference]}
            rotation={-90}
            origin={`${size / 2}, ${size / 2}`}
            animatedProps={ringProps}
          />
        </Svg>
      </View>
      <Animated.View style={[{ alignItems: 'center', justifyContent: 'center' }, faceStyle]}>
        {children ?? (
          <View style={{ width: size - 20, height: size - 20, borderRadius: size, backgroundColor: fill, alignItems: 'center', justifyContent: 'center' }}>
            <AppText variant="label" tone={tone === 'sos' ? 'onSos' : 'onBrand'} align="center">
              {label}
            </AppText>
          </View>
        )}
      </Animated.View>
      {holding && (
        <AppText testID="hold-feedback" variant="caption" tone="text2" style={styles.feedback} accessibilityLiveRegion="polite">
          {holdingLabel ?? t('hold.keepHolding')}
        </AppText>
      )}
    </PressableX>
  );
}

/** Octagon points for a box of `s`. */
export function octagon(s: number, inset = 0): string {
  const a = inset, b = s - inset, k = (s - 2 * inset) * 0.2929; // 1 - 1/√2
  return [
    [a + k, a], [b - k, a], [b, a + k], [b, b - k], [b - k, b], [a + k, b], [a, b - k], [a, a + k],
  ].map(([x, y]) => `${x},${y}`).join(' ');
}

export type SosButtonProps =
  | { variant: 'pill'; onPress: () => void; testID?: string; accessibilityHint?: string }
  | { variant: 'ride'; onHoldComplete: () => void; onCancel?: () => void; testID?: string };

/** pill: header shortcut that OPENS the hold screen (never sends directly). ride: 96 dp hold-to-send octagon. */
export function SosButton(props: SosButtonProps) {
  const { colors: c, target } = useTheme();
  const { t } = useTranslation();
  if (props.variant === 'pill') {
    return (
      <PressableX
        testID={props.testID}
        accessibilityRole="button"
        accessibilityLabel={t('sos.label')}
        accessibilityHint={props.accessibilityHint ?? t('sos.pillHint')}
        onPress={() => {
          haptic.light();
          props.onPress();
        }}
        hitSlop={8}
        style={({ pressed }) => [styles.pill, { minHeight: 36, minWidth: target.min, backgroundColor: c.sos, opacity: pressed ? 0.85 : 1 }]}
      >
        <Svg width={14} height={14}>
          <Polygon points={octagon(14)} fill={c.onSos} />
        </Svg>
        <AppText variant="label" tone="onSos">
          {t('sos.label')}
        </AppText>
      </PressableX>
    );
  }
  const s = target.sos;
  return (
    <HoldButton
      testID={props.testID}
      label={t('sos.label')}
      holdingLabel={t('sos.keepHolding')}
      accessibilityHint={t('sos.holdHint')}
      onComplete={props.onHoldComplete}
      onCancel={props.onCancel}
      size={s + 16}
      tone="sos"
    >
      <Svg width={s} height={s}>
        <Polygon points={octagon(s)} fill={c.sos} />
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <AppText variant="h2" tone="onSos">
          {t('sos.label')}
        </AppText>
      </View>
    </HoldButton>
  );
}

const styles = StyleSheet.create({
  feedback: { position: 'absolute', bottom: -24 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, borderRadius: 999, alignSelf: 'flex-start' },
  center: { alignItems: 'center', justifyContent: 'center' },
});
