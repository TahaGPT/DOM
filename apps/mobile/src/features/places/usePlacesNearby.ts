import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCurrentLocation } from '@/sim/sensors';
import { isSupabaseConfigured } from '@/lib/supabase';
import { fetchPlacesNearby } from './api';
import { cellOf, readCache, writeCache } from './cache';
import type { Place, PlaceCategory } from './types';

export type PlacesState = {
  places: Place[];
  /** loading: waiting for the first answer · ready: fresh · offline: showing saved results · error: nothing to show · no-location */
  status: 'loading' | 'ready' | 'offline' | 'error' | 'no-location';
  savedAt: number | null;
  origin: { lat: number; lng: number; acc: number } | null;
  retry: () => void;
};

/** Nearest places for one category. Fresh results are saved per grid cell; if the call fails the saved ones are shown, with their age. */
export function usePlacesNearby(category: PlaceCategory, radiusKm: number): PlacesState {
  const { latest, status: gps } = useCurrentLocation();
  const [state, setState] = useState<Omit<PlacesState, 'retry' | 'origin'> & { key: string }>({ places: [], status: 'loading', savedAt: null, key: '' });
  const [attempt, setAttempt] = useState(0);
  const wanted = `${category}.${radiusKm}.${attempt}`;
  const lat = latest?.lat;
  const lng = latest?.lng;
  const cell = lat != null && lng != null ? cellOf(lat, lng) : null;
  // the position is re-read only when the rider moves to another ~500 m cell
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const at = useMemo(() => (lat != null && lng != null ? { lat, lng } : null), [cell]);

  useEffect(() => {
    if (!at) return;
    let alive = true;
    (async () => {
      try {
        if (!isSupabaseConfigured()) throw new Error('not configured');
        const places = await fetchPlacesNearby(at.lat, at.lng, category, radiusKm);
        writeCache(at.lat, at.lng, category, radiusKm, places);
        if (alive) setState({ places, status: 'ready', savedAt: null, key: wanted });
      } catch {
        const saved = readCache(at.lat, at.lng, category, radiusKm);
        if (alive) setState(saved ? { places: saved.places, status: 'offline', savedAt: saved.savedAt, key: wanted } : { places: [], status: 'error', savedAt: null, key: wanted });
      }
    })();
    return () => {
      alive = false;
    };
  }, [at, category, radiusKm, attempt, wanted]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  const origin = latest ? { lat: latest.lat, lng: latest.lng, acc: latest.acc } : null;
  if (!origin) return { places: [], status: gps === 'permission-denied' || gps === 'unavailable' || gps === 'ended' ? 'no-location' : 'loading', savedAt: null, origin: null, retry };
  // a result for another category / radius is stale: show the loading state until the new one lands
  if (state.key !== wanted) return { places: [], status: 'loading', savedAt: null, origin, retry };
  return { places: state.places, status: state.status, savedAt: state.savedAt, origin, retry };
}
