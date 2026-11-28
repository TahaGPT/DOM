/**
 * Manual SOS & Help Menu route: /sos/manual (F3.3).
 */
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useSession } from '@/features/auth/session';
import { useRideStore } from '@/features/ride/rideStore';
import { useIncidentStore } from '@/features/safety/incidentStore';
import { ManualSos } from '@/features/safety/ManualSos';

export default function ManualSosRoute() {
  const { i18n } = useTranslation();
  const userId = useSession((s) => s.userId);
  const phone = useSession((s) => s.phone);
  const lastFix = useRideStore((s) => s.lastFix);
  const eventId = useRideStore((s) => s.eventId);
  const speedKmh = lastFix && lastFix.speed > 0 ? lastFix.speed * 3.6 : 0;
  const dispatchNow = useIncidentStore((s) => s.dispatchNow);

  const handleDispatchSos = async () => {
    const id = await dispatchNow({
      type: 'manual',
      userId: userId ?? 'anonymous',
      riderName: phone ?? 'DOM Rider',
      riderPhone: phone ?? '',
      language: i18n.language === 'ur' ? 'ur' : 'en',
      eventId,
      lat: lastFix?.lat ?? null,
      lng: lastFix?.lng ?? null,
    });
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
