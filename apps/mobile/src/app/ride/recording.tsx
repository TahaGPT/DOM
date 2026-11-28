/**
 * Legacy recording screen stub — redirects to the new RideMode HUD (F2.2).
 * Kept as a redirect so any deep-links or back-stack entries still resolve.
 */
import { useEffect } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';

export default function RecordingRedirect() {
  useEffect(() => {
    router.replace('/ride/ridemode');
  }, []);
  return <View testID="recording-redirect" />;
}
