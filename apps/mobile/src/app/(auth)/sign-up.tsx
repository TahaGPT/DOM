/** Create an account with email + password (F1.2). Checked before sending; nothing the rider typed is cleared on error. */
import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@/lib/netinfo';
import { AppText, Button, blockedBy } from '@/design/components';
import { classifyAuthError, signUpWithEmail, type AuthErrorKind } from '@/features/auth/authApi';
import { cleanEmail, emailProblem, markEmailSent, passwordProblem, useEmailDraft } from '@/features/auth/email';
import { EmailField, PasswordField } from '@/features/auth/EmailFields';
import { AuthFrame, errorText } from '@/features/auth/ui';

const FIELD: Partial<Record<AuthErrorKind, 'email' | 'password'>> = { emailTaken: 'email', badEmail: 'email', weakPassword: 'password' };

export default function SignUp() {
  const { t } = useTranslation();
  const online = useIsOnline();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  async function submit() {
    if (busy) return;
    const { email } = useEmailDraft.getState();
    const e = emailProblem(email);
    const p = passwordProblem(password);
    setErrors({ email: e ? t(`auth.email.problems.email_${e}`) : undefined, password: p ? t(`auth.email.problems.password_${p}`) : undefined });
    if (e || p) return;
    setBusy(true);
    try {
      // signed in straight away → the route guard takes over
      if ((await signUpWithEmail(cleanEmail(email), password)) === 'confirm') {
        markEmailSent();
        router.push('/verify-email');
      }
    } catch (err) {
      const kind = classifyAuthError(err);
      setErrors({ [FIELD[kind] ?? 'form']: errorText(t, kind) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      testID="sign-up-screen"
      title={t('auth.email.signUpTitle')}
      body={t('auth.email.signUpBody')}
      footer={
        <>
          {errors.form ? <AppText variant="caption" accessibilityRole="alert" testID="form-error">{errors.form}</AppText> : null}
          <Button testID="submit-sign-up" label={t('auth.email.signUp')} size="lg" fullWidth loading={busy} onPress={() => void submit()} {...blockedBy(online ? null : t('auth.errors.offline'))} />
          <Button testID="go-log-in" label={t('auth.email.haveAccount')} variant="ghost" fullWidth onPress={() => router.replace('/log-in')} />
        </>
      }
    >
      <EmailField autoFocus error={errors.email ?? null} onEdit={() => setErrors((x) => ({ ...x, email: undefined, form: undefined }))} />
      <PasswordField
        isNew
        value={password}
        error={errors.password ?? null}
        onChange={(v) => {
          setPassword(v);
          setErrors((x) => ({ ...x, password: undefined, form: undefined }));
        }}
        onSubmit={() => void submit()}
      />
    </AuthFrame>
  );
}
