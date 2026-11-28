/** Route: /sos/rider-down/[incidentId] (F3.5). */
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { RiderDownScreen } from '@/features/safety/RiderDownScreen';
import { useSession } from '@/features/auth/session';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';

export default function RiderDownRoute() {
  const {
    incidentId,
    riderName,
    riderPhone,
    lat,
    lng,
    distanceKm,
    direction,
  } = useLocalSearchParams<{
    incidentId: string;
    riderName?: string;
    riderPhone?: string;
    lat?: string;
    lng?: string;
    distanceKm?: string;
    direction?: string;
  }>();

  const myPhone = useSession((s) => s.phone);
  const myUserId = useSession((s) => s.userId);
  const [responders, setResponders] = useState<string[]>([]);

  const handleRespond = async () => {
    const label = myPhone ?? 'Rider';
    setResponders((prev) => (prev.includes(label) ? prev : [...prev, label]));
    if (isSupabaseConfigured() && incidentId && myUserId) {
      try {
        const sb = getSupabase();
        await sb.from('incident_actions').insert({
          incident_id: incidentId,
          user_id: myUserId,
          kind: 'responder',
          target_label: `${label} is going`,
          status: 'delivered',
        });
      } catch {
        // best-effort
      }
    }
  };

  return (
    <RiderDownScreen
      incidentId={incidentId ?? ''}
      riderName={riderName ?? 'Rider'}
      riderPhone={riderPhone ?? ''}
      distanceKm={distanceKm ? Number(distanceKm) : 0.5}
      direction={direction === 'ahead' ? 'ahead' : 'behind'}
      lat={lat ? Number(lat) : null}
      lng={lng ? Number(lng) : null}
      responders={responders}
      onRespond={handleRespond}
      onDismiss={() => {
        if (router.canGoBack()) router.back();
        else router.replace('/(tabs)');
      }}
    />
  );
}

