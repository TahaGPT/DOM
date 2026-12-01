/** Log in with email + password (F1.2). A wrong email and a wrong password read the same, so accounts can't be probed. */
import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@/lib/netinfo';
import { AppText, Button, blockedBy } from '@/design/components';
import { classifyAuthError, logInWithEmail, resendConfirmation } from '@/features/auth/authApi';
import { cleanEmail, emailProblem, markEmailSent, useEmailDraft } from '@/features/auth/email';
import { EmailField, PasswordField } from '@/features/auth/EmailFields';
import { AuthFrame, errorText } from '@/features/auth/ui';

export default function LogIn() {
  const { t } = useTranslation();
  const online = useIsOnline();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  async function submit() {
    if (busy) return;
    const { email } = useEmailDraft.getState();
    const e = emailProblem(email);
    setErrors({ email: e ? t(`auth.email.problems.email_${e}`) : undefined, password: password ? undefined : t('auth.email.problems.password_empty') });
    if (e || !password) return;
    setBusy(true);
    try {
      await logInWithEmail(cleanEmail(email), password); // the route guard takes over
    } catch (err) {
      const kind = classifyAuthError(err);
      if (kind === 'notConfirmed') {
        // a fresh code; if it can't be sent yet, the screen's Resend button says why
        await resendConfirmation(cleanEmail(email)).then(() => markEmailSent()).catch(() => {});
        router.push('/verify-email');
      } else setErrors({ form: errorText(t, kind) });
    } finally {
      setBusy(false);
    }
  }

  const clear = () => setErrors({});
  return (
    <AuthFrame
      testID="log-in-screen"
      title={t('auth.email.logInTitle')}
      footer={
        <>
          {errors.form ? <AppText variant="caption" accessibilityRole="alert" testID="form-error">{errors.form}</AppText> : null}
          <Button testID="submit-log-in" label={t('auth.email.logIn')} size="lg" fullWidth loading={busy} onPress={() => void submit()} {...blockedBy(online ? null : t('auth.errors.offline'))} />
          <Button testID="forgot-password" label={t('auth.email.forgot')} variant="ghost" fullWidth onPress={() => router.push('/reset-password')} />
          <Button testID="go-sign-up" label={t('auth.email.noAccount')} variant="ghost" fullWidth onPress={() => router.replace('/sign-up')} />
        </>
      }
    >
      <EmailField autoFocus error={errors.email ?? null} onEdit={clear} />
      <PasswordField
        isNew={false}
        value={password}
        error={errors.password ?? null}
        onChange={(v) => {
          setPassword(v);
          clear();
        }}
        onSubmit={() => void submit()}
      />
    </AuthFrame>
  );
}
