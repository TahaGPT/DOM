/**
 * Surfaces & lists (F0.3): Card, ListItem, SectionHeader, Divider, Avatar, Badge.
 * Cards group related content (Gestalt common region). The brand "rim-light" glow is decoration only.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { I18nManager, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';
import { PressableX } from './PressableX';
import { glow } from '@dom/tokens';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './icons';

export type CardProps = {
  children: ReactNode;
  variant?: 'default' | 'raised' | 'glow';
  /** Adds a subtle top-left radial brand warmth tint (Strava-style card glow). */
  ambient?: boolean;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** what pressing it does, when the name (read from the card's own text) doesn't say */
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, variant = 'default', ambient = false, onPress, accessibilityLabel, accessibilityHint, testID, style }: CardProps) {
  const { name, colors: c, radius, space, glass } = useTheme();
  const g = variant === 'glow' ? glow(name) : glow(name, 'none');
  const base: ViewStyle = {
    backgroundColor: variant === 'raised' ? c.surface2 : c.surface,
    borderRadius: radius.lg,
    padding: space[4],
    borderWidth: 1,
    borderColor: variant === 'glow' ? c.brand : c.border,
    // the light catching the top rim of a glass panel
    ...(glass?.active && variant !== 'glow' ? { borderTopColor: glass.highlight } : {}),
    shadowColor: g.shadowColor,
    shadowOpacity: g.shadowOpacity,
    shadowRadius: g.shadowRadius,
    shadowOffset: g.shadowOffset,
    elevation: g.elevation,
    ...(ambient ? { overflow: 'hidden' } : {}),
  };
  const ambientLayer = ambient ? (
    <View style={[StyleSheet.absoluteFill, { borderRadius: radius.lg, overflow: 'hidden' }]} pointerEvents="none">
      <Svg width="100%" height="100%" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="domCardGlow" cx="12%" cy="55%" rx="55%" ry="60%">
            <Stop offset="0%" stopColor={c.brand} stopOpacity={name === 'sun' ? 0.1 : 0.16} />
            <Stop offset="100%" stopColor={c.brand} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#domCardGlow)" />
      </Svg>
    </View>
  ) : null;
  if (!onPress) return <View testID={testID} style={[base, style]}>{ambientLayer}{children}</View>;
  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { backgroundColor: c.surface3 }, style]}
    >
      {ambientLayer}
      {children}
    </PressableX>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  const { space } = useTheme();
  return (
    <View style={[styles.row, { marginTop: space[6], marginBottom: space[2] }]}>
      <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
        {title}
      </AppText>
      {action}
    </View>
  );
}

export function Divider() {
  const { colors: c } = useTheme();
  return <View accessible={false} style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, alignSelf: 'stretch' }} />;
}

export type ListItemProps = {
  title: string;
  subtitle?: string;
  left?: ReactNode;
  right?: ReactNode;
  onPress?: () => void;
  testID?: string;
};

export function ListItem({ title, subtitle, left, right, onPress, testID }: ListItemProps) {
  const { colors: c, radius, space, target } = useTheme();
  const body = (
    <>
      {left}
      <View style={styles.flex}>
        <AppText variant="body">{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" tone="text2">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {right ?? (onPress ? <Icon name="chevron" color={c.text3} size={20} /> : null)}
    </>
  );
  const style = [styles.row, { minHeight: target.min + 8, paddingVertical: space[2], paddingHorizontal: space[2], marginHorizontal: -space[2], borderRadius: radius.sm, gap: space[3] }];
  if (!onPress) return <View testID={testID} style={style}>{body}</View>;
  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      // no custom label: the name is read from the text on screen (title, then subtitle), so what a voice-control user sees is
      // exactly what they can say (WCAG 2.5.3 Label in Name; an explicit "Title, subtitle" label failed the axe scan)
      onPress={onPress}
      style={({ pressed }) => [style, pressed && { backgroundColor: c.surface2 }]}
    >
      {body}
    </PressableX>
  );
}

/** Compact Strava-style tabular metric cell for feed cards, ride summaries, and profile snapshots. */
export function MetricCell({ label, value, unit, testID }: { label: string; value: string; unit?: string; testID?: string }) {
  const accessibleValue = unit ? `${value} ${unit}` : value;
  return (
    <View accessible accessibilityLabel={`${label} ${accessibleValue}`} testID={testID} style={styles.metric}>
      <View style={styles.metricRow}>
        <AppText variant="h2" tone="text1" style={styles.tabular}>
          {value}
        </AppText>
        {unit ? (
          <AppText variant="caption" tone="text2">
            {unit}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" tone="text2" numberOfLines={1}>
        {label}
      </AppText>
    </View>
  );
}

export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const { colors: c } = useTheme();
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('');
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={name}
      style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.surface3, alignItems: 'center', justifyContent: 'center' }}
    >
      <AppText variant="label" tone="text1">
        {initials}
      </AppText>
    </View>
  );
}

/** Numeric badge (e.g. unread). Shows the number — never just a dot. */
export function Badge({ count, accessibilityLabel }: { count: number; accessibilityLabel: string }) {
  const { colors: c } = useTheme();
  if (count <= 0) return null;
  return (
    <View
      accessibilityLabel={accessibilityLabel}
      style={{ position: 'absolute', top: 4, right: 4, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}
    >
      <AppText variant="caption" tone="onBrand" style={{ lineHeight: 16 }}>
        {count > 99 ? '99+' : String(count)}
      </AppText>
    </View>
  );
}

/** Strava-style horizontal sub-tab bar with animated DOM Orange underline indicator. */
export type SubTabOption<T extends string> = {
  value: T;
  label: string;
  icon?: IconName;
  testID?: string;
};

export function SubTabBar<T extends string>({
  value,
  onChange,
  options,
  testID,
}: {
  value: T;
  onChange: (next: T) => void;
  options: readonly SubTabOption<T>[];
  testID?: string;
}) {
  const { colors: c, motion } = useTheme();
  const reduced = useReducedMotion();
  const [barW, setBarW] = useState(0);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const colW = barW > 0 ? barW / Math.max(1, options.length) : 0;
  const x = useSharedValue(0);

  useEffect(() => {
    if (colW <= 0) return;
    const target = (I18nManager.isRTL ? options.length - 1 - idx : idx) * colW;
    x.value = reduced ? target : withTiming(target, { duration: motion.duration.fast });
  }, [idx, colW, options.length, reduced, motion.duration.fast, x]);

  const underlineStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.value }],
  }));

  const onLayout = (e: LayoutChangeEvent) => setBarW(e.nativeEvent.layout.width);

  return (
    <View
      testID={testID}
      onLayout={onLayout}
      accessibilityRole="tablist"
      style={[styles.subTabBar, { borderBottomColor: c.border }]}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <PressableX
            key={opt.value}
            testID={opt.testID}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={opt.label}
            onPress={() => onChange(opt.value)}
            style={({ pressed }) => [styles.subTabItem, { opacity: pressed ? 0.72 : 1 }]}
          >
            {opt.icon ? <Icon name={opt.icon} size={20} color={active ? c.brandInk : c.text2} /> : null}
            <AppText variant="caption" tone={active ? 'text1' : 'text2'} style={active ? styles.subTabActive : undefined}>
              {opt.label}
            </AppText>
          </PressableX>
        );
      })}
      {colW > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.subTabUnderline, { width: colW, backgroundColor: c.brand }, underlineStyle]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  metric: { gap: 2 },
  metricRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  tabular: { fontVariant: ['tabular-nums'] },
  subTabBar: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, position: 'relative' },
  subTabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, paddingVertical: 10 },
  subTabActive: { fontWeight: '600' },
  subTabUnderline: { position: 'absolute', bottom: 0, left: 0, height: 2.5, borderRadius: 2 },
});
