/** Phone number (F1.2): +92 pre-filled, formatted as typed, validated before sending (N5); input kept on back. */
import { useState } from 'react';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@/lib/netinfo';
import { Button, TextField } from '@/design/components';
import { canAttemptAuth, classifyAuthError, sendCode } from '@/features/auth/authApi';
import { markSent, resendRemaining, setDigits, useAuthDraft } from '@/features/auth/draft';
import { formatNational, nationalDigits, parsePkMobile } from '@/features/auth/phone';
import { AuthFrame, errorText } from '@/features/auth/ui';

export default function PhoneScreen() {
  const { t } = useTranslation();
  const online = useIsOnline();
  const digits = useAuthDraft((s) => s.digits);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  async function submit() {
    const parsed = parsePkMobile(digits);
    if (!parsed.ok) {
      setError(t(parsed.reason === 'empty' ? 'auth.phone.empty' : 'auth.phone.invalid'));
      return;
    }
    setError(null);
    const draft = useAuthDraft.getState();
    // Same number and a code was sent moments ago: don't burn another SMS, just go back to the code screen.
    if (draft.e164 === parsed.e164 && resendRemaining(draft.sentAt) > 0) {
      router.push('/otp');
      return;
    }
    setSending(true);
    try {
      await sendCode(parsed.e164);
      markSent(parsed.e164);
      router.push('/otp');
    } catch (e) {
      setError(errorText(t, classifyAuthError(e)));
    } finally {
      setSending(false);
    }
  }

  const offline = canAttemptAuth(online) ? {} : ({ disabled: true, disabledReason: t('auth.errors.offline') } as const);

  return (
    <AuthFrame
      testID="phone-screen"
      title={t('auth.phone.title')}
      body={t('auth.phone.body')}
      footer={
        <Button
          testID="send-code"
          label={sending ? t('auth.phone.sending') : t('auth.phone.send')}
          size="lg"
          fullWidth
          loading={sending}
          onPress={() => void submit()}
          {...offline}
        />
      }
    >
      <TextField
        testID="phone-input"
        label={t('auth.phone.label')}
        prefix="+92"
        helper={t('auth.phone.country')}
        error={error}
        value={formatNational(digits)}
        placeholder={t('auth.phone.placeholder')}
        keyboardType="phone-pad"
        inputMode="tel"
        textContentType="telephoneNumber"
        autoComplete="tel"
        autoFocus
        returnKeyType="send"
        onSubmitEditing={() => void submit()}
        onChangeText={(v) => {
          setDigits(nationalDigits(v));
          if (error) setError(null);
        }}
      />
    </AuthFrame>
  );
}
