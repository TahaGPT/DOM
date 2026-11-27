/**
 * Animated brand splash (F0.1 Part B). Motion recreated in vector from
 * assets/brand/Animated Motorcycle Speed Emblem (2x).gif, so it stays sharp on every screen:
 *   - spinning tyre: orange tread streaks rotate around the rear wheel (anticlockwise — the bike faces left)
 *   - speed lines trail backwards (to the right) from the tail, body and wheel
 *   - sparks spray backwards from the tyre's contact patch, with a little gravity
 *   - a sub-point "rev" shake on the whole bike
 * Timeline: nothing moves until the emblem image has LOADED (or a 1.5 s fallback) — then onReady() hides the native
 * splash underneath an identical frame, the motion plays 2 loops, the bike rides off to the left (no double-emblem
 * ghost over the Welcome screen), and the black fades into the app → onFinish(). ≈ 1.6 s.
 * Reduce Motion: static emblem only, finishes as soon as it is ready (HCI_GUIDE §5/§8).
 * Decorative only: hidden from screen readers and never blocks touches.
 */
import { useEffect, useRef, useState } from 'react';
import { Image, StyleSheet } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { colors } from '@dom/tokens';

import {
  EXIT_DISTANCE,
  IMAGE_FALLBACK_MS,
  SPARK_ORIGIN,
  SPARKS,
  SPEED_LINES,
  SPLASH_SIZE,
  TIMING,
  TOTAL_MS,
  TYRE_REVS_PER_LOOP,
  WHEEL,
} from './splashGeometry';

export { IMAGE_FALLBACK_MS, SPLASH_SIZE, TIMING, TOTAL_MS, WHEEL };

const c = colors.dark;
const splashIcon = require('../../../../assets/brand/splash-icon-1024.png');

const WHEEL_CX = WHEEL.cx * SPLASH_SIZE;
const WHEEL_CY = WHEEL.cy * SPLASH_SIZE;
const RIM = WHEEL.rim * SPLASH_SIZE;
const TYRE_BOX = Math.ceil(RIM * 2 + 12); // square around the wheel that rotates

/** fractional part, usable inside worklets */
const frac = (x: number) => {
  'worklet';
  return x - Math.floor(x);
};

type Props = {
  onFinish: () => void;
  /** called once, when the emblem is on screen — the moment to hide the native splash */
  onReady?: () => void;
};

export function AnimatedSplash({ onFinish, onReady }: Props) {
  const reduceMotion = useReducedMotion();
  const [ready, setReady] = useState(false);
  const finished = useRef(false);
  /** animation clock: 0 → TIMING.loops (one unit per loop) */
  const t = useSharedValue(0);
  /** ride-off progress 0 → 1 */
  const exit = useSharedValue(0);
  const overlayOpacity = useSharedValue(1);

  // Safety net: if the image never reports onLoad (error, very slow network), start anyway.
  useEffect(() => {
    const timer = setTimeout(() => setReady(true), IMAGE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!ready) return;
    onReady?.();
    const finish = () => {
      if (finished.current) return;
      finished.current = true;
      onFinish();
    };
    if (reduceMotion) {
      const timer = setTimeout(finish, 0);
      return () => clearTimeout(timer);
    }
    const motionMs = TIMING.loop * TIMING.loops;
    // the clock keeps running through the exit so the tyre and streaks stay alive while the bike rides off
    const runMs = motionMs + TIMING.exit;
    t.value = withTiming((TIMING.loops * runMs) / motionMs, { duration: runMs, easing: Easing.linear });
    exit.value = withDelay(motionMs, withTiming(1, { duration: TIMING.exit, easing: Easing.in(Easing.cubic) }));
    overlayOpacity.value = withDelay(runMs, withTiming(0, { duration: TIMING.overlayFade }));
    const timer = setTimeout(finish, TOTAL_MS);
    return () => clearTimeout(timer);
    // onReady/onFinish are stable callbacks from the root layout; the timeline must run once per `ready`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, reduceMotion]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));
  // rev shake: tiny, fast, irregular (two frequencies) — never more than ~1 pt
  const bikeStyle = useAnimatedStyle(() => {
    const a = t.value * Math.PI * 2;
    return {
      opacity: 1 - exit.value,
      transform: [{ translateX: Math.sin(a * 7) * 0.8 - exit.value * EXIT_DISTANCE }, { translateY: Math.cos(a * 11) * 0.6 }],
    };
  });
  // anticlockwise spin (bike faces left)
  const tyreStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${-t.value * 360 * TYRE_REVS_PER_LOOP}deg` }] }));

  const animate = ready && !reduceMotion;

  return (
    <Animated.View
      testID="animated-splash"
      pointerEvents="none"
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, styles.center, { backgroundColor: c.bg }, overlayStyle]}
    >
      <Animated.View style={[styles.stage, bikeStyle]}>
        {animate && SPEED_LINES.map((l, i) => <SpeedLine key={i} t={t} line={l} index={i} />)}
        <Image
          testID="splash-emblem"
          source={splashIcon}
          fadeDuration={0}
          resizeMode="contain"
          onLoad={() => setReady(true)}
          onError={() => setReady(true)}
          // explicit size: "fill the parent" is not honoured by every renderer (web drew it at its natural 1024 px)
          style={styles.emblem}
          accessibilityIgnoresInvertColors
        />
        {animate && (
          <Animated.View testID="splash-tyre" style={[styles.tyre, tyreStyle]}>
            <Svg width={TYRE_BOX} height={TYRE_BOX}>
              {/* two orange tread streaks riding on the tyre + a fainter inner pair: reads as a spinning tyre */}
              <Circle
                cx={TYRE_BOX / 2}
                cy={TYRE_BOX / 2}
                r={RIM - 1.5}
                stroke={c.brand}
                strokeWidth={3.2}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={[RIM * 0.9, RIM * 2.24]}
              />
              <Circle
                cx={TYRE_BOX / 2}
                cy={TYRE_BOX / 2}
                r={RIM - 7}
                stroke={c.text1}
                strokeOpacity={0.55}
                strokeWidth={1.6}
                strokeLinecap="round"
                fill="none"
                strokeDasharray={[RIM * 0.5, RIM * 0.95]}
              />
            </Svg>
          </Animated.View>
        )}
        {animate && SPARKS.map((s, i) => <Spark key={i} t={t} spark={s} />)}
      </Animated.View>
    </Animated.View>
  );
}

function SpeedLine({ t, line, index }: { t: SharedValue<number>; line: (typeof SPEED_LINES)[number]; index: number }) {
  const style = useAnimatedStyle(() => {
    const p = frac(t.value * 1.5 + line.phase); // streaks cycle 1.5× per loop, staggered per line
    return {
      opacity: Math.sin(p * Math.PI) * (line.tone === 'brand' ? 1 : 0.75),
      transform: [{ translateX: p * 34 }, { scaleX: 0.55 + p * 0.7 }],
    };
  });
  const color = line.tone === 'brand' ? c.brand : c.text1;
  const id = `streak${index}`;
  return (
    <Animated.View style={[styles.abs, { left: line.x, top: line.y - line.thickness / 2, width: line.len, height: line.thickness }, style]}>
      <Svg width={line.len} height={line.thickness}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor={color} stopOpacity={1} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        <Rect width={line.len} height={line.thickness} rx={line.thickness / 2} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

function Spark({ t, spark }: { t: SharedValue<number>; spark: (typeof SPARKS)[number] }) {
  const angle = (Math.atan2(spark.dy, spark.dx) * 180) / Math.PI; // streak points along its flight path
  const style = useAnimatedStyle(() => {
    const p = frac(t.value * 2 + spark.phase); // sparks are quicker: 2 bursts per loop
    return {
      opacity: p < 0.08 ? p / 0.08 : (1 - p) * 1.05,
      transform: [
        { translateX: p * spark.dx },
        { translateY: p * spark.dy + p * p * 22 }, // gravity
        { rotate: `${angle + p * 25}deg` },
        { scale: 1 - p * 0.45 },
      ],
    };
  });
  return (
    <Animated.View
      style={[
        styles.abs,
        {
          left: SPARK_ORIGIN.x - spark.size * 2.5,
          top: SPARK_ORIGIN.y - spark.size / 2,
          width: spark.size * 5,
          height: spark.size,
          borderRadius: spark.size,
          backgroundColor: spark.size >= 3.5 ? c.caution : c.brand, // yellow-hot core sparks, orange smaller ones
        },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', zIndex: 100 },
  stage: { width: SPLASH_SIZE, height: SPLASH_SIZE, overflow: 'visible' },
  emblem: { position: 'absolute', top: 0, left: 0, width: SPLASH_SIZE, height: SPLASH_SIZE },
  tyre: { position: 'absolute', left: WHEEL_CX - TYRE_BOX / 2, top: WHEEL_CY - TYRE_BOX / 2, width: TYRE_BOX, height: TYRE_BOX },
  abs: { position: 'absolute' },
});
