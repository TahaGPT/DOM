/** The live beacon on the Family screen (F7.7): who sees it, until when, and Stop / Extend / send the link again. */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill, useToast } from '@/design/components';
import { extendBeacon } from './api';
import { beaconUrl, startMessage } from './messages';
import { SendToPeople } from './SendToPeople';
import { stopFamilyBeacon } from './service';
import { useBeacon } from './store';

export function ActiveBeaconCard() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const a = useBeacon((s) => s.active);
  const [busy, setBusy] = useState(false);
  if (!a) return null;
  const until = new Date(a.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const names = a.recipients.map((r) => r.name).join(', ');
  const url = beaconUrl(a.token);

  async function extend() {
    setBusy(true);
    try {
      const to = await extendBeacon(2);
      if (to) useBeacon.getState().patch({ expiresAt: to });
      toast.show({ message: t('family.extended'), tone: 'success' });
    } catch {
      toast.show({ message: t('family.extendFailed'), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  async function stop() {
    await stopFamilyBeacon();
    toast.show({ message: t('family.stopped'), tone: 'success' });
  }

  return (
    <Card variant="glow" testID="active-beacon" style={{ gap: space[3] }}>
      <StatusPill tone="live" icon="live" label={t('family.pill', { names })} />
      <AppText variant="body">{a.destination ? t('family.activeTo', { where: a.destination.label, time: until }) : t('family.activeUntil', { time: until })}</AppText>
      <AppText variant="caption" tone="text2">{t('family.keepOpen')}</AppText>
      {url && (
        <View style={{ gap: space[2] }} testID="beacon-send">
          <AppText variant="label">{t('family.sendTitle')}</AppText>
          <AppText variant="caption" tone="text2">{t('family.sendBody')}</AppText>
          <SendToPeople recipients={a.recipients} message={startMessage(a.destination, url)} />
        </View>
      )}
      <View style={{ gap: space[2] }}>
        <Button testID="beacon-stop" label={t('family.stop')} variant="danger" size="lg" fullWidth onPress={stop} />
        <Button testID="beacon-extend" label={t('family.extend')} variant="secondary" size="md" fullWidth loading={busy} onPress={extend} />
      </View>
    </Card>
  );
}
