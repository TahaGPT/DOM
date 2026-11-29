/**
 * Route: /sos/rider-down/[incidentId] (F3.5). Opened from the "rider down" push; the server puts the rider's name,
 * phone, last position and the live-link token in the query string.
 *
 * Review fixes (2026-11-29): distance is computed from this phone's own position (it used to show an invented
 * "0.5 km behind you"); the direction is only claimed when the convoy engine provides it; "I'm going" is sent through
 * the token-based live-track reply (the old direct table insert was blocked by RLS and never reached the rider).
 */
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
// subpath import: the engine root also exports the dev-only bot simulator, which must never reach production
import { haversineMeters } from '@dom/engine/geo';
import { useToast } from '@/design/components';
import { config } from '@/lib/env';
import { RiderDownScreen } from '@/features/safety/RiderDownScreen';
import { bestKnownLocation } from '@/features/safety/incidentContext';

const num = (v?: string) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);

export async function sendResponderReply(token: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
  if (!config.supabaseUrl || !token) return false;
  try {
    const res = await fetchImpl(`${config.supabaseUrl}/functions/v1/live-track?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: config.supabaseKey },
      body: JSON.stringify({ reply: 'on_my_way' }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export default function RiderDownRoute() {
  const { t } = useTranslation();
  const toast = useToast();
  const { incidentId, riderName, riderPhone, lat, lng, direction, token } = useLocalSearchParams<{
    incidentId: string;
    riderName?: string;
    riderPhone?: string;
    lat?: string;
    lng?: string;
    direction?: string;
    token?: string;
  }>();
  const riderLat = num(lat);
  const riderLng = num(lng);
  const distanceKm = useMemo(() => {
    const me = bestKnownLocation();
    if (!me || riderLat === null || riderLng === null) return null;
    return haversineMeters(me, { lat: riderLat, lng: riderLng }) / 1000;
  }, [riderLat, riderLng]);
  const [responders, setResponders] = useState<string[]>([]);

  const handleRespond = async () => {
    const ok = token ? await sendResponderReply(token) : false;
    const me = t('riderDown.you');
    if (ok) setResponders((prev) => (prev.includes(me) ? prev : [...prev, me]));
    else toast.show({ message: t('riderDown.respondFailed'), tone: 'error' });
  };

  return (
    <RiderDownScreen
      incidentId={incidentId ?? ''}
      riderName={riderName ?? 'DOM Rider'}
      riderPhone={riderPhone ?? ''}
      distanceKm={distanceKm}
      direction={direction === 'ahead' ? 'ahead' : direction === 'behind' ? 'behind' : null}
      lat={riderLat}
      lng={riderLng}
      responders={responders}
      onRespond={handleRespond}
      onDismiss={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    />
  );
}
