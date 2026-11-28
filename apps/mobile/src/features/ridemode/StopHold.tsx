/**
 * StopHold (F2.2).
 *
 * 1 s hold-to-stop (HoldButton from @/design/components, durationMs=1000).
 * On complete: stops GPS task + ride store → navigates to ride summary.
 *
 * HCI: constraint (Lecture 04) — hold prevents accidental stop (bump/pocket).
 */
import { useCallback } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { HoldButton } from '@/design/components';
import { stopLocationTask } from '@/features/ride/locationTask';
import { useRideStore } from '@/features/ride/rideStore';

const STOP_HOLD_MS = 1000;

export function StopHold() {
  const { t } = useTranslation('common');
  const stopRide = useRideStore((s) => s.stopRide);

  const handleStop = useCallback(async () => {
    await stopLocationTask();
    const activity = stopRide();
    if (activity?.clientId) {
      router.replace(`/ride/summary/${activity.clientId}`);
    } else {
      router.replace('/(tabs)/ride');
    }
  }, [stopRide]);

  return (
    <View style={{ alignItems: 'center' }} testID="stop-hold">
      <HoldButton
        label={t('ridemode.stopHold')}
        onComplete={handleStop}
        durationMs={STOP_HOLD_MS}
        size={80}
        tone="brand"
        testID="stop-hold-button"
        accessibilityHint={t('hold.hint', { seconds: 1 })}
      />
    </View>
  );
}

