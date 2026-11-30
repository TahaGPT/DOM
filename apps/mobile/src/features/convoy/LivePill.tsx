/**
 * "● LIVE · Group" (F4.4, R4): shown in the app header and the RideMode strip whenever I'm sharing. It says what is
 * really happening: waiting for GPS and reconnecting are different from live. Tap → who sees me + one-tap Stop.
 */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Sheet, StatusPill, useToast } from '@/design/components';
import { isSharing, useConvoy } from './convoyStore';
import { convoy } from './index';
import { STALE_AFTER_MS } from './subscriber';

export function useShareLabelKey(): 'live' | 'waitingGps' | 'reconnecting' {
  const status = useConvoy((s) => s.status);
  const lastSentAt = useConvoy((s) => s.lastSentAt);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);
  if (status === 'reconnecting') return 'reconnecting';
  if (lastSentAt === null || now - lastSentAt > STALE_AFTER_MS) return 'waitingGps';
  return 'live';
}

export function LivePill() {
  const sharing = useConvoy(isSharing);
  return sharing ? <Pill /> : null;
}

function Pill() {
  const { t, i18n } = useTranslation();
  const { space, target } = useTheme();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const labelKey = useShareLabelKey();
  const { eventId, eventTitle, startedAt, sharers } = useConvoy();
  const others = Math.max(0, sharers.length - 1);
  const since = startedAt ? new Date(startedAt).toLocaleTimeString(i18n.language, { hour: 'numeric', minute: '2-digit' }) : '';

  const stop = () => {
    const id = eventId;
    const title = eventTitle;
    setOpen(false);
    void convoy.stopSharing();
    toast.show({
      message: t('convoy.stopped'),
      tone: 'success',
      durationMs: 6000,
      action: id ? { label: t('convoy.shareAgain'), onPress: () => void convoy.startSharing(id, title).catch(() => toast.show({ message: t('convoy.errors.generic'), tone: 'error' })) } : undefined,
    });
  };

  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable
        testID="live-pill"
        accessibilityRole="button"
        accessibilityLabel={t(`convoy.pill.a11y.${labelKey}`)}
        accessibilityHint={t('convoy.pill.hint')}
        onPress={() => setOpen(true)}
        style={{ minHeight: target.min, justifyContent: 'center', paddingHorizontal: space[3] }}
      >
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <StatusPill tone="live" icon="convoy" label={t(`convoy.pill.${labelKey}`)} />
        </View>
      </Pressable>
      <Sheet testID="live-sheet" visible={open} title={t('convoy.sheet.title')} onClose={() => setOpen(false)}>
        <AppText variant="body">{t('convoy.sheet.body', { count: others, time: since, title: eventTitle })}</AppText>
        {labelKey !== 'live' && <AppText variant="body" tone="cautionInk">{t(`convoy.sheet.${labelKey}`)}</AppText>}
        <Button testID="stop-sharing" label={t('convoy.stop')} variant="danger" size="ride" fullWidth onPress={stop} />
        {eventId && (
          <Button
            testID="open-convoy-from-pill"
            label={t('convoy.open')}
            variant="secondary"
            size="lg"
            fullWidth
            onPress={() => {
              setOpen(false);
              router.push(`/event/convoy/${eventId}`);
            }}
          />
        )}
      </Sheet>
    </View>
  );
}
