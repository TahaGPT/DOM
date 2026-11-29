/**
 * Surfaces & lists (F0.3): Card, ListItem, SectionHeader, Divider, Avatar, Badge.
 * Cards group related content (Gestalt common region). The brand "rim-light" glow is decoration only.
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { glow } from '@dom/tokens';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon } from './icons';

export type CardProps = {
  children: ReactNode;
  variant?: 'default' | 'raised' | 'glow';
  onPress?: () => void;
  accessibilityLabel?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, variant = 'default', onPress, accessibilityLabel, testID, style }: CardProps) {
  const { name, colors: c, radius, space } = useTheme();
  const g = variant === 'glow' ? glow(name) : glow(name, 'none');
  const raised = variant === 'raised';
  const base: ViewStyle = {
    backgroundColor: variant === 'raised' ? c.surface2 : c.surface,
    borderRadius: radius.lg,
    padding: space[4],
    borderWidth: 1,
    borderColor: variant === 'glow' ? c.brandInk : c.border,
    shadowColor: variant === 'glow' ? g.shadowColor : c.text1,
    shadowOpacity: variant === 'glow' ? g.shadowOpacity : raised ? (name === 'dark' ? 0.06 : 0.1) : 0,
    shadowRadius: variant === 'glow' ? g.shadowRadius : raised ? 14 : 0,
    shadowOffset: variant === 'glow' ? g.shadowOffset : raised ? { width: 0, height: 6 } : { width: 0, height: 0 },
    elevation: variant === 'glow' ? g.elevation : raised ? 2 : 0,
  };
  const accent = variant === 'glow' ? (
    <View
      pointerEvents="none"
      accessible={false}
      style={[styles.cardAccent, { start: space[4], backgroundColor: c.brandInk }]}
    />
  ) : null;
  if (!onPress) {
    return (
      <View testID={testID} style={[base, style]}>
        {children}
        {accent}
      </View>
    );
  }
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { backgroundColor: c.surface3 }, style]}
    >
      {children}
      {accent}
    </Pressable>
  );
}

export function SectionHeader({ title, action }: { title: string; action?: ReactNode }) {
  const { colors: c, space } = useTheme();
  return (
    <View style={[styles.row, { marginTop: space[6], marginBottom: space[2], gap: space[2] }]}>
      <View accessible={false} style={[styles.sectionAccent, { backgroundColor: c.brandInk }]} />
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
  const { colors: c, space, target } = useTheme();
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
  const style = [styles.row, { minHeight: target.min + 8, paddingVertical: space[2], gap: space[3] }];
  if (!onPress) return <View testID={testID} style={style}>{body}</View>;
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && { backgroundColor: c.surface2 }]}
    >
      {body}
    </Pressable>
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  cardAccent: { position: 'absolute', top: 0, width: 44, height: 3, borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  sectionAccent: { width: 3, height: 18, borderRadius: 2 },
});
