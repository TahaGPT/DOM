/** Route: /sos/countdown (F3.2). */
import { router } from 'expo-router';
import { CountdownScreen } from '@/features/safety/CountdownScreen';

export default function SosCountdownRoute() {
  return (
    <CountdownScreen
      onCancelled={() => {
        if (router.canGoBack()) {
          router.back();
        } else {
          router.replace('/(tabs)');
        }
      }}
      onDispatched={(incidentId) => {
        router.replace(`/sos/status/${incidentId}` as never);
      }}
    />
  );
}

