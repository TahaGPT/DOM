/** "● BEACON · Mom, Sara" (F7.7): in the header on every screen while a beacon is live. Tap → who sees it, Stop, Extend. */
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Sheet, StatusPill, useToast } from '@/design/components';
import { extendBeacon } from './api';
import { stopFamilyBeacon } from './service';
import { useBeacon } from './store';

export function BeaconPill() {
  const a = useBeacon((s) => s.active);
  return a ? <Pill /> : null;
}

function Pill() {
  const { t } = useTranslation();
  const { space, target } = useTheme();
  const toast = useToast();
  const a = useBeacon((s) => s.active)!;
  const [open, setOpen] = useState(false);
  const names = a.recipients.map((r) => r.name).join(', ');
  const until = new Date(a.expiresAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  return (
    <View style={{ alignItems: 'center' }}>
      <Pressable
        testID="beacon-pill"
        accessibilityRole="button"
        accessibilityLabel={t('family.pillA11y', { names })}
        accessibilityHint={t('family.pillHint')}
        onPress={() => setOpen(true)}
        style={{ minHeight: target.min, justifyContent: 'center', paddingHorizontal: space[3] }}
      >
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <StatusPill tone="live" icon="live" label={t('family.pill', { names })} />
        </View>
      </Pressable>
      <Sheet testID="beacon-sheet" visible={open} title={t('family.sheetTitle')} onClose={() => setOpen(false)}>
        <AppText variant="body">{a.destination ? t('family.activeTo', { where: a.destination.label, time: until }) : t('family.activeUntil', { time: until })}</AppText>
        <AppText variant="caption" tone="text2">{t('family.sheetBody', { names })}</AppText>
        <Button testID="beacon-pill-stop" label={t('family.stop')} variant="danger" size="ride" fullWidth onPress={async () => { setOpen(false); await stopFamilyBeacon(); toast.show({ message: t('family.stopped'), tone: 'success' }); }} />
        <Button testID="beacon-pill-extend" label={t('family.extend')} variant="secondary" size="lg" fullWidth onPress={async () => { try { const to = await extendBeacon(2); if (to) useBeacon.getState().patch({ expiresAt: to }); toast.show({ message: t('family.extended'), tone: 'success' }); } catch { toast.show({ message: t('family.extendFailed'), tone: 'error' }); } }} />
        <Button testID="beacon-pill-open" label={t('family.open')} variant="ghost" size="lg" fullWidth onPress={() => { setOpen(false); router.push('/family'); }} />
      </Sheet>
    </View>
  );
}
