/**
 * Inputs (F0.3): TextField, SegmentedControl, SwitchRow.
 * TextField: the label stays visible above the field (placeholder-only forms turn recognition into recall — Week 3);
 * the error sits right under its field with an icon, is announced to screen readers, and the typed value is
 * never cleared (Prototype lecture: Recovery). Outline uses borderStrong (≥ 3:1), never the decorative border.
 */
import { PressableX } from './PressableX';
import { useState, type ReactNode } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { Switch } from './Toggles';
import { haptic } from '../haptics';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon } from './icons';

export type TextFieldProps = Omit<TextInputProps, 'style' | 'placeholderTextColor'> & {
  label: string;
  helper?: string;
  error?: string | null;
  maxLength?: number;
  testID?: string;
  /** fixed text shown inside the field before the input, e.g. a country code ("+92") the rider never has to type */
  prefix?: string;
  /** a control inside the field, after the input (e.g. show password) */
  trailing?: ReactNode;
};

export function TextField({ label, helper, error, maxLength, value, testID, onFocus, onBlur, prefix, trailing, ...rest }: TextFieldProps) {
  const { colors: c, radius, space, target, text } = useTheme();
  const [focused, setFocused] = useState(false);
  const describedBy = error ?? helper;
  return (
    <View style={{ gap: space[1] + 2, alignSelf: 'stretch' }}>
      <AppText variant="label" tone="text2" nativeID={testID ? `${testID}-label` : undefined}>
        {label}
      </AppText>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          minHeight: target.min + 4,
          borderRadius: radius.sm,
          borderWidth: focused ? 2 : 1,
          borderColor: error ? c.sosInk : focused ? c.brandInk : c.borderStrong,
          backgroundColor: c.surface3,
          paddingHorizontal: space[4] - (focused ? 1 : 0),
          gap: space[2],
        }}
      >
        {prefix ? (
          <AppText variant="body" tone="text2" accessible={false} testID={testID ? `${testID}-prefix` : undefined}>
            {prefix}
          </AppText>
        ) : null}
        <TextInput
          testID={testID}
          accessibilityLabel={prefix ? `${label}, ${prefix}` : label}
          accessibilityHint={describedBy ?? undefined}
          aria-invalid={!!error}
          value={value}
          maxLength={maxLength}
          placeholderTextColor={c.text3}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={{
            flex: 1,
            alignSelf: 'stretch',
            outlineWidth: 0, // web: the wrapper already draws the focus ring
            color: c.text1,
            fontFamily: text.body.fontFamily,
            fontSize: text.body.fontSize,
          }}
          {...rest}
        />
        {trailing}
      </View>
      <View style={styles.meta}>
        {error ? (
          <View style={styles.errorRow} accessibilityLiveRegion="polite" accessibilityRole="alert" testID={testID ? `${testID}-error` : undefined}>
            <Icon name="error" size={16} color={c.sosInk} />
            <AppText variant="caption" tone="text1" style={styles.flex}>
              {error}
            </AppText>
          </View>
        ) : helper ? (
          <AppText variant="caption" tone="text3" style={styles.flex}>
            {helper}
          </AppText>
        ) : (
          <View style={styles.flex} />
        )}
        {maxLength ? (
          <AppText variant="caption" tone="text3" accessibilityLabel={`${(value ?? '').length} / ${maxLength}`}>
            {`${(value ?? '').length}/${maxLength}`}
          </AppText>
        ) : null}
      </View>
    </View>
  );
}

export type SegmentedControlProps<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel: string;
  testID?: string;
};

export function SegmentedControl<T extends string>({ options, value, onChange, accessibilityLabel, testID }: SegmentedControlProps<T>) {
  const { colors: c, radius, target } = useTheme();
  return (
    <View testID={testID} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel} style={[styles.seg, { backgroundColor: c.surface2, borderRadius: radius.md, borderColor: c.borderStrong }]}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <PressableX
            key={o.value}
            testID={testID ? `${testID}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected, checked: selected }}
            onPress={() => {
              haptic.light();
              onChange(o.value);
            }}
            style={[styles.segItem, { minHeight: target.min - 4, borderRadius: radius.sm, backgroundColor: selected ? c.brand : 'transparent' }]}
          >
            <AppText variant="label" tone={selected ? 'onBrand' : 'text2'}>
              {o.label}
            </AppText>
          </PressableX>
        );
      })}
    </View>
  );
}

/** A labelled switch row — the whole row is the target, and the state is spoken ("on"/"off"). */
export function SwitchRow({ label, description, value, onChange, testID }: { label: string; description?: string; value: boolean; onChange: (v: boolean) => void; testID?: string }) {
  const { target, space } = useTheme();
  return (
    <PressableX
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityHint={description}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={[styles.switchRow, { minHeight: target.min + 8, gap: space[3] }]}
    >
      <View style={styles.flex}>
        <AppText variant="body">{label}</AppText>
        {description ? (
          <AppText variant="caption" tone="text2">
            {description}
          </AppText>
        ) : null}
      </View>
      {/* DOM switch (identical on every platform); the row is the accessible control */}
      <View accessible={false} importantForAccessibility="no-hide-descendants">
        <Switch value={value} testID={testID ? `${testID}-switch` : undefined} />
      </View>
    </PressableX>
  );
}

const styles = StyleSheet.create({
  meta: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, minHeight: 18 },
  errorRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  flex: { flex: 1 },
  seg: { flexDirection: 'row', padding: 4, gap: 4, borderWidth: 1, alignSelf: 'stretch' },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  switchRow: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' },
});
