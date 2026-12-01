/** Numbered markers matching the list order (recognition across views). Reuses the convoy map, which already handles MapLibre in a WebView. */
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { ConvoyMap, type MapRider } from '@/features/convoy/ConvoyMap';
import type { Place } from './types';

export function PlacesMap({ places, origin }: { places: Place[]; origin: { lat: number; lng: number } }) {
  const { t } = useTranslation();
  const markers = useMemo<MapRider[]>(
    () => [
      { id: 'me', label: t('places.you'), lat: origin.lat, lng: origin.lng, me: true, stale: false },
      ...places.map((p, i) => ({ id: p.id, label: String(i + 1), lat: p.lat, lng: p.lng, me: false, stale: false })),
    ],
    [places, origin.lat, origin.lng, t],
  );
  return <ConvoyMap riders={markers} fallbackCenter={origin} height={340} />;
}
