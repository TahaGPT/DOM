/** Email and password fields shared by sign up, log in and reset (F1.2). The password can be shown while typing. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IconButton, TextField } from '@/design/components';
import { setEmail, useEmailDraft } from './email';

export function EmailField({ error, onEdit, autoFocus }: { error: string | null; onEdit: () => void; autoFocus?: boolean }) {
  const { t } = useTranslation();
  const email = useEmailDraft((s) => s.email);
  return (
    <TextField
      testID="email-input"
      label={t('auth.email.emailLabel')}
      error={error}
      value={email}
      placeholder="name@example.com"
      keyboardType="email-address"
      inputMode="email"
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete="email"
      textContentType="emailAddress"
      autoFocus={autoFocus}
      onChangeText={(v) => {
        setEmail(v);
        onEdit();
      }}
    />
  );
}

export function PasswordField({ value, onChange, error, isNew, onSubmit }: { value: string; onChange: (v: string) => void; error: string | null; isNew: boolean; onSubmit: () => void }) {
  const { t } = useTranslation();
  const [shown, setShown] = useState(false);
  return (
    <TextField
      testID="password-input"
      label={t(isNew ? 'auth.email.newPasswordLabel' : 'auth.email.passwordLabel')}
      helper={isNew ? t('auth.email.passwordHelp') : undefined}
      error={error}
      value={value}
      secureTextEntry={!shown}
      autoCapitalize="none"
      autoCorrect={false}
      autoComplete={isNew ? 'new-password' : 'current-password'}
      textContentType={isNew ? 'newPassword' : 'password'}
      returnKeyType="go"
      onSubmitEditing={onSubmit}
      onChangeText={onChange}
      trailing={<IconButton testID="toggle-password" icon={shown ? 'eyeOff' : 'eye'} accessibilityLabel={t(shown ? 'auth.email.hide' : 'auth.email.show')} onPress={() => setShown((v) => !v)} />}
    />
  );
}
