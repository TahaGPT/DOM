/**
 * RIDE tab (F2.1): launches pre-ride sheet, handles interrupted-ride recovery,
 * and shows the last saved activity confirmation banner.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Dialog, EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useRideStore } from '@/features/ride/rideStore';

export default function RideTab() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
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
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="ride-screen">
      <Header title={t('tabs.startRide')} />

      {lastSavedActivity && (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3] }} testID="activity-saved-banner">
          <Card>
            <AppText variant="label" tone="okInk">
              {t('ride.savedOnPhone')}
            </AppText>
            <AppText variant="caption" tone="text2">
              {t('ride.distanceKm', { km: (lastSavedActivity.distanceM / 1000).toFixed(2) })} ·{' '}
              {t('ride.durationMin', { min: Math.floor(lastSavedActivity.movingS / 60) })}
            </AppText>
          </Card>
        </View>
      )}

      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState
          icon="bike"
          title={t('ride.startRide')}
          body={t('shell.rideBody')}
          actionLabel={t('ride.startRide')}
          onAction={() => router.push('/ride/pre-ride')}
        />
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
    </SafeAreaView>
  );
}
