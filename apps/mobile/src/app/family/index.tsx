/** Family Beacon (F7.7): start one, see the live one, and the history. Everyday peace of mind; never an SOS. */
import { Fragment, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Divider, SectionHeader, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { ActiveBeaconCard } from '@/features/family/ActiveBeaconCard';
import { StartBeacon } from '@/features/family/StartBeacon';
import { clearHistory, history } from '@/features/family/api';
import { useBeacon } from '@/features/family/store';
import type { BeaconHistoryItem } from '@/features/family/types';
import { GlassScreen } from '@/design/glass';

export default function FamilyScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const active = useBeacon((s) => s.active);
  const [items, setItems] = useState<BeaconHistoryItem[]>([]);
  const [now] = useState(() => Date.now());

  // reload the history whenever a beacon starts or ends
  useEffect(() => {
    let cancelled = false;
    history().then((h) => { if (!cancelled) setItems(h); }).catch(() => {});
    return () => { cancelled = true; };
  }, [active?.id]);

  const past = items.filter((i) => i.arrivedAt || i.stoppedAt || Date.parse(i.expiresAt) <= now);

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="family-screen">
      <Header title={t('family.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        {active ? <ActiveBeaconCard /> : <StartBeacon />}
        {past.length > 0 && (
          <View style={{ gap: space[2] }} testID="family-history">
            <SectionHeader title={t('family.history')} />
            <Card style={{ gap: space[2] }}>
              {past.map((i, idx) => (
                <Fragment key={i.id}>
                  {idx > 0 && <Divider />}
                  <View>
                    <AppText variant="label">{i.destLabel ?? t('family.noDestination')}</AppText>
                    <AppText variant="caption" tone="text2">
                      {`${new Date(i.startedAt).toLocaleDateString()} · ${i.names.join(', ')} · ${i.arrivedAt ? t('family.historyArrived') : t('family.historyEnded')}`}
                    </AppText>
                  </View>
                </Fragment>
              ))}
            </Card>
            <Button testID="family-clear-history" label={t('family.clearHistory')} variant="ghost" size="md" onPress={async () => { try { await clearHistory(); setItems((x) => x.filter((i) => !past.includes(i))); } catch { toast.show({ message: t('family.startFailed'), tone: 'error' }); } }} />
          </View>
        )}
      </ScrollView>
    </GlassScreen>
  );
}
