/**
 * Recording HUD stub (F2.1 → full HUD in F2.2).
 * Shows live stats and a Stop button; keeps the state machine ticking.
 */
import { View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';
import { stopLocationTask } from '@/features/ride/locationTask';

export default function RecordingScreen() {
  const { t } = useTranslation('common');
  const { colors: c } = useTheme();
  const { status, stats, stopRide } = useRideStore((s) => ({
    status: s.status,
    stats: s.stats,
    stopRide: s.stopRide,
  }));

  const handleStop = async () => {
    await stopLocationTask();
    stopRide();
    router.replace('/(tabs)/ride');
  };

  const km = (stats.distanceM / 1000).toFixed(2);
  const min = Math.floor(stats.elapsedMs / 60_000);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.bg }}
      edges={['top']}
      testID="recording-screen"
    >
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="label" tone="text2" testID="ride-recording-status">
          {status === 'paused' ? t('ride.autoPaused') : t('ride.recordingTitle')}
        </AppText>
        <AppText variant="display" tone="text1">
          {t('ride.distanceKm', { km })}
        </AppText>
        <AppText variant="caption" tone="text2" style={{ marginTop: 4 }}>
          {t('ride.durationMin', { min })}
        </AppText>
      </View>

      <View style={{ padding: 24 }}>
        <Button
          variant="primary"
          size="ride"
          label={t('ride.stopRide')}
          onPress={handleStop}
          testID="stop-ride-button"
        />
      </View>
    </SafeAreaView>
  );
}
