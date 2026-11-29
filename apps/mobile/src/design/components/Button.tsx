/**
 * Button + IconButton (F0.3).
 * - primary = brand fill with BLACK label (7.24:1; white on orange is forbidden), secondary, ghost, danger (sos)
 * - sizes md 48 · lg 56 · ride 72 (gloves); hit area never below 48 dp (Fitts)
 * - loading: shows progress, announced as busy, IGNORES extra presses (no duplicate submissions)
 * - disabled REQUIRES a reason: announced as the hint and shown in a toast when tapped
 *   ("a greyed-out button without explanation creates a new mystery" — Week 2)
 * - pressed: subtle scale + light haptic
 */
import { useRef, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { PressableX } from './PressableX';
import { useTranslation } from 'react-i18next';
import { haptic } from '../haptics';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './icons';
import { useOptionalToast } from './Toast';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'md' | 'lg' | 'ride';

type Common = {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  loading?: boolean;
  accessibilityHint?: string;
  testID?: string;
  style?: StyleProp<ViewStyle>;
  fullWidth?: boolean;
};
/** `disabled` must come with a human reason — enforced by the type. */
export type ButtonProps = Common & ({ disabled?: false; disabledReason?: never } | { disabled: true; disabledReason: string });

/** Spread onto a Button: disables it with the given reason (shown when tapped), or does nothing when reason is empty. */
export function blockedBy(reason: string | null | undefined): { disabled?: false } | { disabled: true; disabledReason: string } {
  return reason ? { disabled: true, disabledReason: reason } : {};
}

const HEIGHT: Record<ButtonSize, number> = { md: 48, lg: 56, ride: 72 };

export function Button(props: ButtonProps) {
  const { label, onPress, variant = 'primary', size = 'md', icon, loading = false, accessibilityHint, testID, style, fullWidth } = props;
  const disabled = props.disabled === true;
  const { colors: c, radius, space } = useTheme();
  const { t } = useTranslation();
  const toast = useOptionalToast();
  const busy = useRef(false);

  const palette = {
    primary: { bg: c.brand, pressed: c.brandPressed, fg: 'onBrand' as const, border: c.brand },
    secondary: { bg: c.surface2, pressed: c.surface3, fg: 'text1' as const, border: c.borderStrong },
    ghost: { bg: 'transparent', pressed: c.surface2, fg: 'text1' as const, border: 'transparent' },
    danger: { bg: c.sos, pressed: c.sos, fg: 'onSos' as const, border: c.sos },
  }[variant];

  const handlePress = () => {
    if (disabled) {
      if (props.disabledReason) toast?.show({ message: props.disabledReason, tone: 'info' });
      return;
    }
    if (loading || busy.current) return;
    busy.current = true;
    haptic.light();
    try {
      onPress();
    } finally {
      // release on next tick so a double-tap in the same frame can't fire twice
      setTimeout(() => (busy.current = false), 0);
    }
  };

  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={disabled ? props.disabledReason : accessibilityHint}
      accessibilityState={{ disabled, busy: loading }}
      onPress={handlePress}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: HEIGHT[size],
          paddingHorizontal: size === 'ride' ? space[6] : space[5],
          borderRadius: radius.md,
          backgroundColor: pressed && !disabled && !loading ? palette.pressed : palette.bg,
          borderColor: palette.border,
          opacity: disabled ? 0.45 : 1,
          transform: [{ scale: pressed && !disabled && !loading ? 0.98 : 1 }],
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      {loading ? (
        <View style={styles.row}>
          <ActivityIndicator color={c[palette.fg]} accessibilityLabel={t('common.loading')} />
          <AppText variant="label" tone={palette.fg}>
            {label}
          </AppText>
        </View>
      ) : (
        <View style={styles.row}>
          {icon && <Icon name={icon} size={size === 'ride' ? 28 : 20} color={c[palette.fg]} />}
          <AppText variant={size === 'ride' ? 'h2' : 'label'} tone={palette.fg}>
            {label}
          </AppText>
        </View>
      )}
    </PressableX>
  );
}

export type IconButtonProps = Omit<PressableProps, 'children' | 'style'> & {
  icon: IconName;
  /** required: icon-only controls must have a spoken name */
  accessibilityLabel: string;
  size?: 'md' | 'ride';
  tone?: 'text1' | 'brand' | 'sos';
  badge?: ReactNode;
  style?: StyleProp<ViewStyle>;
};

export function IconButton({ icon, accessibilityLabel, size = 'md', tone = 'text1', badge, style, onPress, ...rest }: IconButtonProps) {
  const { colors: c, target } = useTheme();
  if (__DEV__ && !accessibilityLabel) throw new Error(`IconButton "${icon}" needs an accessibilityLabel`);
  const box = size === 'ride' ? target.ride : target.min;
  return (
    <PressableX
      {...rest}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={(e) => {
        haptic.light();
        onPress?.(e);
      }}
      style={({ pressed }) => [
        { width: box, height: box, borderRadius: box / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? c.surface2 : 'transparent' },
        style,
      ]}
    >
      <Icon name={icon} size={size === 'ride' ? 32 : 24} color={c[tone]} />
      {badge}
    </PressableX>
  );
}

const styles = StyleSheet.create({
  base: { justifyContent: 'center', alignItems: 'center', borderWidth: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
});
