/**
 * Manual SOS & Help Menu route: /sos/manual (F3.3).
 */
import { router } from 'expo-router';
import { useRideStore } from '@/features/ride/rideStore';
import { buildIncidentContext } from '@/features/safety/incidentContext';
import { useIncidentStore } from '@/features/safety/incidentStore';
import { ManualSos } from '@/features/safety/ManualSos';

export default function ManualSosRoute() {
  const lastFix = useRideStore((s) => s.lastFix);
  const speedKmh = lastFix && lastFix.speed > 0 ? lastFix.speed * 3.6 : 0;
  const dispatchNow = useIncidentStore((s) => s.dispatchNow);

  const handleDispatchSos = async () => {
    const id = await dispatchNow(buildIncidentContext('manual'));
    if (id) {
      router.replace(`/sos/status/${id}` as never);
    }
  };

  return (
    <ManualSos
      speedKmh={speedKmh}
      onDispatchSos={handleDispatchSos}
      onOpenNonUrgent={(problem) => {
        router.push(`/sos/help-circle?problem=${problem}` as never);
      }}
    />
  );
}
