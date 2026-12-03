/**
 * RIDE tab (F2.1): launches pre-ride sheet, handles interrupted-ride recovery,
 * and shows the last saved activity confirmation banner.
 */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Dialog, Icon, MetricCell } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { formatDuration } from '@/features/activity/totals';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { useRideStore } from '@/features/ride/rideStore';
import { GlassScreen } from '@/design/glass';

export default function RideTab() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const activeBike = useActiveBike();
  const recoverableRide = useRideStore((s) => s.recoverableRide);
  const lastSavedActivity = useRideStore((s) => s.lastSavedActivity);
  const checkRecoverableRide = useRideStore((s) => s.checkRecoverableRide);
  const recoverAndResume = useRideStore((s) => s.recoverAndResume);
  const discardRide = useRideStore((s) => s.discardRide);

  useEffect(() => {
    checkRecoverableRide();
  }, [checkRecoverableRide]);

  const handleResume = () => {
    if (recoverAndResume()) {
      router.replace('/ride/recording');
    }
  };

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="ride-screen">
      <Header title={t('tabs.startRide')} />

      {lastSavedActivity && (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }} testID="activity-saved-banner">
          <Card
            variant="raised"
            onPress={() => router.push(`/activity/${lastSavedActivity.clientId}`)}
            style={{ gap: space[2] }}
          >
            <View style={styles.savedRow}>
              <Icon name="check" size={18} color={c.okInk} />
              <AppText variant="label" tone="okInk" style={{ flex: 1 }}>
                {t('ride.savedOnPhone')}
              </AppText>
              <Icon name="chevron" size={18} color={c.text3} />
            </View>
            <View style={styles.metrics}>
              <MetricCell label={t('summary.distance')} value={(lastSavedActivity.distanceM / 1000).toFixed(2)} unit="km" />
              <MetricCell label={t('summary.movingTime')} value={formatDuration(lastSavedActivity.movingS)} />
              <MetricCell label={t('summary.avgSpeed')} value={lastSavedActivity.avgKmh.toFixed(0)} unit="km/h" />
            </View>
          </Card>
        </View>
      )}

      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: space[4], gap: space[4] }}>
        <Card variant="raised" ambient style={{ gap: space[4], padding: space[5] }}>
          <View style={styles.heroHeader}>
            <View style={[styles.heroBadge, { backgroundColor: c.surface3 }]}>
              <Icon name="bike" size={28} color={c.brandInk} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="h2">{t('ride.startRide')}</AppText>
              <AppText variant="caption" tone="text2" numberOfLines={1}>
                {activeBike
                  ? activeBike.nickname ?? `${activeBike.make} ${activeBike.model} · ${activeBike.year}`
                  : t('garage.noBike')}
              </AppText>
            </View>
          </View>
          <Button
            testID="ride-start-btn"
            label={t('ride.startRide')}
            icon="bike"
            size="lg"
            pill
            fullWidth
            onPress={() => router.push('/ride/pre-ride')}
          />
          <Button
            testID="ride-open-planner"
            label={t('planner.homeTile')}
            icon="route"
            variant="secondary"
            pill
            fullWidth
            onPress={() => router.push('/planner')}
          />
        </Card>
      </View>

      <Dialog
        visible={!!recoverableRide}
        title={t('ride.recoverTitle')}
        body={
          recoverableRide
            ? t('ride.recoverBody', {
                time: new Date(recoverableRide.startedAt).toLocaleTimeString(),
              })
            : undefined
        }
        confirmLabel={t('ride.recoverResume')}
        cancelLabel={t('ride.recoverDiscard')}
        onConfirm={handleResume}
        onCancel={discardRide}
        testID="recover-ride-dialog"
      />
    </GlassScreen>
  );
}

const styles = StyleSheet.create({
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metrics: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  heroHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroBadge: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
});
