/**
 * Pre-ride screen (F2.1). Hosts PreRideSheet and starts the ride on confirmation.
 * Back navigation is allowed until Start is tapped.
 */
import { useCallback } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { PreRideSheet } from '@/features/ride/PreRideSheet';
import { useRideStore } from '@/features/ride/rideStore';
import { startLocationTask } from '@/features/ride/locationTask';
import type { RideMode } from '@/features/ride/rideStorage';

export default function PreRideScreen() {
  const { t } = useTranslation('common');
  const { colors: c } = useTheme();
  const startRide = useRideStore((s) => s.startRide);

  const handleStart = useCallback(
    async (mode: RideMode) => {
      const ok = startRide({ bikeId: null, mode });
      if (!ok) return;
      await startLocationTask('moving');
      // Navigate to recording HUD (F2.2 will own this screen; stub for now)
      router.replace('/ride/recording');
    },
    [startRide],
  );

  const handleClose = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)/ride');
  }, []);

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.bg }}
      edges={['top']}
      testID="pre-ride-screen"
    >
      <Header title={t('ride.startRide')} showBack />
      <View style={{ flex: 1 }}>
        <PreRideSheet visible onStart={handleStart} onClose={handleClose} />
      </View>
    </SafeAreaView>
  );
}
