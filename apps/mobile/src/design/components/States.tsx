/**
 * Screen states (F0.3; Prototype lecture "Behaviour": every screen defines loading, empty, error, offline).
 * Skeleton (loading > 1 s), EmptyState (what to do next), ErrorState (plain language + a way to recover),
 * OfflineBanner (what still works), HudNumber (RideMode numerals with tabular figures).
 */
import { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Button } from './Button';
import { Icon, type IconName } from './icons';

export function Skeleton({ width = '100%', height = 16, round = false }: { width?: DimensionValue; height?: number; round?: boolean }) {
  const { colors: c, radius } = useTheme();
  const reduce = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!reduce) o.value = withRepeat(withTiming(1, { duration: 800 }), -1, true);
  }, [reduce, o]);
  const style = useAnimatedStyle(() => ({ opacity: o.value }));
  return (
    <Animated.View
      accessible={false}
      importantForAccessibility="no"
      style={[{ width, height, borderRadius: round ? height / 2 : radius.sm, backgroundColor: c.surface3 }, style]}
    />
  );
}

export function EmptyState({ icon, title, body, actionLabel, onAction }: { icon: IconName; title: string; body?: string; actionLabel?: string; onAction?: () => void }) {
  const { colors: c, space } = useTheme();
  return (
    <View testID="empty-state" style={[styles.center, { gap: space[3], padding: space[6] }]}>
      <View style={[styles.emptyIconRing, { backgroundColor: c.surface2, borderColor: c.borderStrong }]}>
        <Icon name={icon} size={30} color={c.brandInk} />
      </View>
      <AppText variant="h2" align="center">
        {title}
      </AppText>
      {body ? (
        <AppText variant="body" tone="text2" align="center">
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? <Button label={actionLabel} pill onPress={onAction} /> : null}
    </View>
  );
}

/** message: plain language — what happened, where, and what to do next. Never "Something went wrong" alone. */
export function ErrorState({ message, onRetry, secondaryLabel, onSecondary }: { message: string; onRetry?: () => void; secondaryLabel?: string; onSecondary?: () => void }) {
  const { colors: c, space } = useTheme();
  const { t } = useTranslation();
  return (
    <View testID="error-state" accessibilityRole="alert" style={[styles.center, { gap: space[3], padding: space[8] }]}>
      <Icon name="error" size={40} color={c.sosInk} />
      <AppText variant="body" align="center">
        {message}
      </AppText>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        {onRetry ? <Button label={t('common.retry')} onPress={onRetry} /> : null}
        {secondaryLabel && onSecondary ? <Button label={secondaryLabel} variant="secondary" onPress={onSecondary} /> : null}
      </View>
    </View>
  );
}

export function OfflineBanner() {
  const { colors: c, space } = useTheme();
  const { t } = useTranslation();
  return (
    <View testID="offline-banner" accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.banner, { backgroundColor: c.surface3, padding: space[3], gap: space[2] }]}>
      <Icon name="offline" size={18} color={c.cautionInk} />
      <AppText variant="caption" style={styles.flex}>
        {t('offline.banner')}
      </AppText>
    </View>
  );
}

/** RideMode numeral: Barlow Condensed with tabular figures so values don't jitter sideways (F0.2 finding). */
export function HudNumber({ value, unit, size = 'xl', accessibilityLabel }: { value: string; unit?: string; size?: 'xl' | 'l'; accessibilityLabel?: string }) {
  return (
    <View accessible accessibilityLabel={accessibilityLabel ?? (unit ? `${value} ${unit}` : value)} style={styles.hud}>
      <AppText variant={size === 'xl' ? 'hudXl' : 'hudL'}>{value}</AppText>
      {unit ? (
        <AppText variant="label" tone="text2">
          {unit}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  emptyIconRing: { width: 64, height: 64, borderRadius: 32, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  banner: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  hud: { alignItems: 'center' },
});
