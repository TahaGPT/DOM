/** Type the code from the confirmation email (F1.2). A code, not a link, so nothing depends on opening a browser. */
import { useEffect, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@/lib/netinfo';
import { AppText, Button, TextField, blockedBy, useToast } from '@/design/components';
import { classifyAuthError, confirmEmail, resendConfirmation } from '@/features/auth/authApi';
import { formatCountdown, resendRemaining } from '@/features/auth/draft';
import { cleanCode, cleanEmail, codeComplete, emailProblem, markEmailSent, useEmailDraft } from '@/features/auth/email';
import { AuthFrame, errorText } from '@/features/auth/ui';

export default function VerifyEmail() {
  const { t } = useTranslation();
  const toast = useToast();
  const online = useIsOnline();
  const { email: typed, sentAt } = useEmailDraft();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  if (emailProblem(typed)) return <Redirect href="/sign-up" />;
  const email = cleanEmail(typed);
  const remaining = resendRemaining(sentAt, now);

  async function verify() {
    if (busy) return;
    if (!codeComplete(code)) return setError(t('auth.email.codeEmpty'));
    setBusy('verify');
    setError(null);
    try {
      await confirmEmail(email, code);
    } catch (e) {
      const kind = classifyAuthError(e);
      setError(kind === 'badCode' ? t('auth.email.badCode') : errorText(t, kind));
    } finally {
      setBusy(null);
    }
  }

  async function resend() {
    setBusy('resend');
    setError(null);
    try {
      await resendConfirmation(email);
      markEmailSent();
      toast.show({ message: t('auth.otp.resent'), tone: 'success' });
    } catch (e) {
      setError(errorText(t, classifyAuthError(e)));
    } finally {
      setBusy(null);
    }
  }

  const time = formatCountdown(remaining);
  return (
    <AuthFrame
      testID="verify-email-screen"
      title={t('auth.email.verifyTitle')}
      body={t('auth.email.verifyBody', { email })}
      footer={
        <>
          <Button testID="submit-code" label={t('auth.email.verify')} size="lg" fullWidth loading={busy === 'verify'} onPress={() => void verify()} {...blockedBy(online ? null : t('auth.errors.offline'))} />
          <Button
            testID="resend-email"
            label={remaining > 0 ? t('auth.otp.resendIn', { time }) : t('auth.otp.resend')}
            variant="secondary"
            fullWidth
            loading={busy === 'resend'}
            onPress={() => void resend()}
            {...blockedBy(remaining > 0 ? t('auth.otp.resendWait', { time }) : online ? null : t('auth.errors.offline'))}
          />
          <Button testID="verify-log-in" label={t('auth.email.alreadyConfirmed')} variant="ghost" fullWidth onPress={() => router.replace('/log-in')} />
        </>
      }
    >
      <TextField
        testID="code-input"
        label={t('auth.email.codeLabel')}
        error={error}
        value={code}
        keyboardType="number-pad"
        inputMode="numeric"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        autoFocus
        onSubmitEditing={() => void verify()}
        onChangeText={(v) => {
          setCode(cleanCode(v));
          setError(null);
        }}
      />
      <AppText variant="caption" tone="text3">{t('auth.email.verifyHelp')}</AppText>
    </AuthFrame>
  );
}
