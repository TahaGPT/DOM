/** Shared sign-in UI (F1.2): screen frame with a back button, error copy, and the 6-box code field. */
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { I18nManager, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, IconButton } from '@/design/components';
import type { AuthErrorKind } from './authApi';

export function errorText(t: TFunction, kind: AuthErrorKind) {
  return t(`auth.errors.${kind === 'badCode' ? 'generic' : kind}`);
}

export function AuthFrame({ title, body, children, footer, testID }: { title: string; body?: string; children: ReactNode; footer?: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID={testID}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ paddingHorizontal: space[2], paddingTop: space[2] }}>
          <IconButton
            testID="auth-back"
            icon="chevron"
            style={{ transform: [{ scaleX: I18nManager.isRTL ? 1 : -1 }] }}
            accessibilityLabel={t('auth.back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/sign-in'))}
          />
        </View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space[6], paddingTop: space[2], gap: space[4], flexGrow: 1 }}>
          <AppText variant="h1" accessibilityRole="header">
            {title}
          </AppText>
          {body ? (
            <AppText variant="body" tone="text2">
              {body}
            </AppText>
          ) : null}
          {children}
        </ScrollView>
        {footer ? <View style={{ padding: space[6], paddingTop: space[2], gap: space[3] }}>{footer}</View> : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export const CODE_LENGTH = 6;

/**
 * Six large boxes over ONE real text field, so the OS can fill the code from the SMS (iOS one-time-code,
 * Android sms-otp autofill) and paste works (N6). Calls onComplete as soon as the 6th digit arrives.
 */
export function OtpInput({ value, onChange, onComplete, error, disabled, label }: { value: string; onChange: (v: string) => void; onComplete: (v: string) => void; error?: string | null; disabled?: boolean; label: string }) {
  const { colors: c, radius, space } = useTheme();
  const ref = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space[2] }}>
      <Pressable onPress={() => ref.current?.focus()} accessible={false} style={styles.row}>
        {Array.from({ length: CODE_LENGTH }, (_, i) => {
          const active = focused && (i === value.length || (i === CODE_LENGTH - 1 && value.length === CODE_LENGTH));
          return (
            <View
              key={i}
              testID={`otp-box-${i}`}
              style={[
                styles.box,
                {
                  borderRadius: radius.sm,
                  backgroundColor: c.surface3,
                  borderColor: error ? c.sosInk : active ? c.brandInk : c.borderStrong,
                  borderWidth: active || error ? 2 : 1,
                },
              ]}
            >
              <AppText variant="display" accessible={false}>
                {value[i] ?? ''}
              </AppText>
            </View>
          );
        })}
        <TextInput
          ref={ref}
          testID="otp-input"
          value={value}
          editable={!disabled}
          autoFocus
          accessibilityLabel={label}
          accessibilityHint={error ?? undefined}
          aria-invalid={!!error}
          keyboardType="number-pad"
          inputMode="numeric"
          textContentType="oneTimeCode"
          autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
          maxLength={CODE_LENGTH}
          caretHidden
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onChangeText={(raw) => {
            const digits = raw.replace(/\D/g, '').slice(0, CODE_LENGTH);
            onChange(digits);
            if (digits.length === CODE_LENGTH) onComplete(digits);
          }}
          style={styles.hiddenInput}
        />
      </Pressable>
      {error ? (
        <AppText variant="caption" tone="text1" accessibilityRole="alert" accessibilityLiveRegion="polite" testID="otp-error">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  box: { flex: 1, aspectRatio: 0.82, maxWidth: 56, alignItems: 'center', justifyContent: 'center' },
  // covers the boxes so a tap anywhere focuses it; invisible but still a real, autofillable field
  hiddenInput: { ...StyleSheet.absoluteFill, opacity: 0.011, color: 'transparent' },
});
