/**
 * The way into the convoy on a live ride (F4.4): consent → share. While not sharing, a quiet banner says so and what
 * it means; it can be dismissed once.
 */
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, useToast } from '@/design/components';
import { ConsentSheet } from './ConsentSheet';
import { isSharing, useConvoy } from './convoyStore';
import { convoy } from './index';
import { classifyStartError } from './session';

export function ConvoyJoin({ eventId, rideTitle, checkedIn, offerOnce = false, onConvoyScreen = false }: { eventId: string; rideTitle: string; checkedIn: number; offerOnce?: boolean; onConvoyScreen?: boolean }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const sharingThis = useConvoy((s) => isSharing(s) && s.eventId === eventId);
  const ended = useConvoy((s) => (s.ended?.eventId === eventId ? s.ended.reason : null));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const offered = useRef(false);

  useEffect(() => {
    // after a restart the server may still think I'm sharing: close that, then offer consent again
    void convoy.reconcile(eventId).catch(() => {});
  }, [eventId]);

  // when the ride starts, ask once (not again if the rider already answered by stopping)
  const shouldOffer = offerOnce && !sharingThis && !ended;
  useEffect(() => {
    if (!shouldOffer || offered.current) return;
    offered.current = true;
    const timer = setTimeout(() => setConsent(true), 400);
    return () => clearTimeout(timer);
  }, [shouldOffer]);

  const share = async () => {
    setBusy(true);
    setError(null);
    try {
      await convoy.startSharing(eventId, rideTitle);
      setConsent(false);
      toast.show({ message: t('convoy.started'), tone: 'success' });
    } catch (e) {
      setError(t(`convoy.errors.${classifyStartError(e)}`));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: space[2] }}>
      {sharingThis ? (
        !onConvoyScreen && <Button testID="open-convoy" label={t('convoy.open')} icon="convoy" size="lg" fullWidth onPress={() => router.push(`/event/convoy/${eventId}`)} />
      ) : dismissed ? (
        <Button testID="join-convoy" label={t('convoy.join')} variant="secondary" fullWidth onPress={() => setConsent(true)} />
      ) : (
        <Card testID="not-sharing">
          <View style={{ gap: space[2] }}>
            <AppText variant="body">{t('convoy.notSharing')}</AppText>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <Button testID="join-convoy" label={t('convoy.join')} onPress={() => setConsent(true)} />
              <Button testID="dismiss-not-sharing" label={t('convoy.dismiss')} variant="ghost" onPress={() => setDismissed(true)} />
            </View>
          </View>
        </Card>
      )}
      <ConsentSheet visible={consent && !sharingThis} rideTitle={rideTitle} checkedIn={checkedIn} busy={busy} error={error} onShare={() => void share()} onClose={() => setConsent(false)} />
    </View>
  );
}
