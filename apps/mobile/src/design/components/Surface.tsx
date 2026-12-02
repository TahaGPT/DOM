/**
 * Surfaces & lists (F0.3): Card, ListItem, SectionHeader, Divider, Avatar, Badge.
 * Cards group related content (Gestalt common region). The brand "rim-light" glow is decoration only.
 */
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { PressableX } from './PressableX';
import { glow } from '@dom/tokens';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon } from './icons';

export type CardProps = {
  children: ReactNode;
  variant?: 'default' | 'raised' | 'glow';
  onPress?: () => void;
  accessibilityLabel?: string;
  /** what pressing it does, when the name (read from the card's own text) doesn't say */
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
};

export function Card({ children, variant = 'default', onPress, accessibilityLabel, accessibilityHint, testID, style }: CardProps) {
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
  };
  if (!onPress) return <View testID={testID} style={[base, style]}>{children}</View>;
  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      onPress={onPress}
      style={({ pressed }) => [base, pressed && { backgroundColor: c.surface3 }, style]}
    >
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
});
