/** Forgot password (F1.2): ask for a code, then type it with the new password on the same screen. */
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@/lib/netinfo';
import { AppText, Button, TextField, blockedBy, useToast } from '@/design/components';
import { classifyAuthError, requestPasswordReset, resetPassword } from '@/features/auth/authApi';
import { cleanCode, cleanEmail, codeComplete, emailProblem, passwordProblem, useEmailDraft } from '@/features/auth/email';
import { EmailField, PasswordField } from '@/features/auth/EmailFields';
import { AuthFrame, errorText } from '@/features/auth/ui';

export default function ResetPassword() {
  const { t } = useTranslation();
  const toast = useToast();
  const online = useIsOnline();
  const typed = useEmailDraft((s) => s.email);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; code?: string; password?: string; form?: string }>({});
  const clear = () => setErrors({});

  async function send() {
    if (busy) return;
    const e = emailProblem(typed);
    if (e) return setErrors({ email: t(`auth.email.problems.email_${e}`) });
    setBusy(true);
    clear();
    try {
      await requestPasswordReset(cleanEmail(typed));
      setSent(true);
    } catch (err) {
      setErrors({ form: errorText(t, classifyAuthError(err)) });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (busy) return;
    const p = passwordProblem(password);
    setErrors({ code: codeComplete(code) ? undefined : t('auth.email.codeEmpty'), password: p ? t(`auth.email.problems.password_${p}`) : undefined });
    if (!codeComplete(code) || p) return;
    setBusy(true);
    try {
      await resetPassword(cleanEmail(typed), code, password);
      toast.show({ message: t('auth.email.resetDone'), tone: 'success' });
    } catch (err) {
      const kind = classifyAuthError(err);
      // the code signs the rider in, so this screen may already be gone: say it where they will see it
      if ((err as { signedIn?: boolean }).signedIn) toast.show({ message: t('auth.email.resetNotSaved', { reason: errorText(t, kind) }), tone: 'error', durationMs: 8000 });
      else if (kind === 'badCode') setErrors({ code: t('auth.email.badCode') });
      else setErrors({ form: errorText(t, kind) });
    } finally {
      setBusy(false);
    }
  }

  const offline = blockedBy(online ? null : t('auth.errors.offline'));
  return (
    <AuthFrame
      testID="reset-password-screen"
      title={t('auth.email.resetTitle')}
      body={sent ? t('auth.email.resetSent', { email: cleanEmail(typed) }) : t('auth.email.resetBody')}
      footer={
        <>
          {errors.form ? <AppText variant="caption" accessibilityRole="alert" testID="form-error">{errors.form}</AppText> : null}
          {sent ? (
            <>
              <Button testID="save-password" label={t('auth.email.resetSave')} size="lg" fullWidth loading={busy} onPress={() => void save()} {...offline} />
              <Button testID="reset-change-email" label={t('auth.email.resetAgain')} variant="ghost" fullWidth onPress={() => { setSent(false); setCode(''); clear(); }} />
            </>
          ) : (
            <Button testID="send-reset" label={t('auth.email.resetSend')} size="lg" fullWidth loading={busy} onPress={() => void send()} {...offline} />
          )}
        </>
      }
    >
      {sent ? (
        <>
          <TextField
            testID="code-input"
            label={t('auth.email.codeLabel')}
            error={errors.code ?? null}
            value={code}
            keyboardType="number-pad"
            inputMode="numeric"
            textContentType="oneTimeCode"
            autoComplete="one-time-code"
            autoFocus
            onChangeText={(v) => {
              setCode(cleanCode(v));
              clear();
            }}
          />
          <PasswordField
            isNew
            value={password}
            error={errors.password ?? null}
            onChange={(v) => {
              setPassword(v);
              clear();
            }}
            onSubmit={() => void save()}
          />
        </>
      ) : (
        <EmailField autoFocus error={errors.email ?? null} onEdit={clear} />
      )}
    </AuthFrame>
  );
}
