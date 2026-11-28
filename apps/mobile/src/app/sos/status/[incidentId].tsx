/** Route: /sos/status/[incidentId] (F3.2). */
import { router, useLocalSearchParams } from 'expo-router';
import { StatusScreen } from '@/features/safety/StatusScreen';

export default function SosStatusRoute() {
  const { incidentId } = useLocalSearchParams<{ incidentId: string }>();
  return (
    <StatusScreen
      incidentId={incidentId ?? ''}
      onResolved={() => {
        router.replace('/(tabs)');
      }}
    />
  );
}

