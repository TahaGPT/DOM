/** Code entry (F1.2): auto-submits at 6 digits; resend timer visible with its reason (N1); errors say what to do (N9). */
import { useEffect, useRef, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useIsOnline } from '@/lib/netinfo';
import { AppText, Button, useToast } from '@/design/components';
import { canAttemptAuth, classifyAuthError, sendCode, verifyCode } from '@/features/auth/authApi';
import { formatCountdown, markSent, resendRemaining, useAuthDraft } from '@/features/auth/draft';
import { maskE164 } from '@/features/auth/phone';
import { AuthFrame, OtpInput, errorText } from '@/features/auth/ui';

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

export default function OtpScreen() {
  const { t } = useTranslation();
  const toast = useToast();
  const online = useIsOnline();
  const { e164, sentAt } = useAuthDraft();
  const now = useNow();
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorKind, setErrorKind] = useState<ReturnType<typeof classifyAuthError> | null>(null);
  const inFlight = useRef(false);

  if (!e164) return <Redirect href="/phone" />;
  const phone = e164;
  const remaining = resendRemaining(sentAt, now);
  const time = formatCountdown(remaining);

  const error =
    errorKind === 'badCode'
      ? remaining > 0
        ? t('auth.otp.badCode', { time })
        : t('auth.otp.badCodeNow')
      : errorKind
        ? errorText(t, errorKind)
        : null;

  async function verify(value: string) {
    if (inFlight.current) return;
    inFlight.current = true;
    setVerifying(true);
    setErrorKind(null);
    try {
      await verifyCode(phone, value);
      // The route guard takes over from here (onboarding for new riders, Home for returning ones).
    } catch (e) {
      setErrorKind(classifyAuthError(e));
      setCode(''); // keep the boxes ready for the next attempt
    } finally {
      inFlight.current = false;
      setVerifying(false);
    }
  }

  async function resend() {
    setResending(true);
    setErrorKind(null);
    try {
      await sendCode(phone);
      markSent(phone);
      toast.show({ message: t('auth.otp.resent'), tone: 'success' });
    } catch (e) {
      setErrorKind(classifyAuthError(e));
    } finally {
      setResending(false);
    }
  }

  const resendBlock =
    remaining > 0
      ? ({ disabled: true, disabledReason: t('auth.otp.resendWait', { time }) } as const)
      : !canAttemptAuth(online)
        ? ({ disabled: true, disabledReason: t('auth.errors.offline') } as const)
        : {};

  return (
    <AuthFrame
      testID="otp-screen"
      title={t('auth.otp.title')}
      body={t('auth.otp.body', { phone: maskE164(phone) })}
      footer={
        <>
          <Button
            testID="resend-code"
            label={remaining > 0 ? t('auth.otp.resendIn', { time }) : t('auth.otp.resend')}
            variant="secondary"
            fullWidth
            loading={resending}
            onPress={() => void resend()}
            {...resendBlock}
          />
          <Button testID="change-number" label={t('auth.otp.change')} variant="ghost" fullWidth onPress={() => (router.canGoBack() ? router.back() : router.replace('/phone'))} />
        </>
      }
    >
      <OtpInput
        label={t('auth.otp.label')}
        value={code}
        onChange={(v) => {
          setCode(v);
          if (errorKind) setErrorKind(null);
        }}
        onComplete={(v) => void verify(v)}
        error={error}
        disabled={verifying}
      />
      {verifying ? (
        <AppText variant="label" tone="text2" accessibilityLiveRegion="polite" testID="otp-verifying">
          {t('auth.otp.verifying')}
        </AppText>
      ) : null}
    </AuthFrame>
  );
}
