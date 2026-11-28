/**
 * QuickFind two-step fuel / EV charger finder (F2.3).
 *
 * HCI: Error-tolerant design (Lecture 04) — first swipe up announces nearest fuel/EV POI
 * and starts a 5 s confirm window; second swipe up within 5 s launches navigation.
 * Timeout speaks "Cancelled" and clears pending state.
 */

export type PoiCategory = 'fuel' | 'ev';

export type NearbyPoi = {
  id: string;
  name: string;
  category: PoiCategory;
  distanceKm: number;
  lat: number;
  lng: number;
};

export type QuickFindDeps = {
  placesNearby: (args: { category: PoiCategory; limit: number }) => Promise<NearbyPoi[]>;
  getFuelType: () => string | null | undefined;
  speak: (text: string) => void;
  playConfirmHaptic: () => void;
  onNavigate: (poi: NearbyPoi) => void;
  onStateChange?: (pending: NearbyPoi | null) => void;
  t: (key: string, opts?: Record<string, string | number>) => string;
};

export const QUICK_FIND_WINDOW_MS = 5000;

const SEED_POIS: Record<PoiCategory, NearbyPoi> = {
  fuel: {
    id: 'seed-pso-1',
    name: 'PSO Petrol Pump',
    category: 'fuel',
    distanceKm: 2.3,
    lat: 33.72148,
    lng: 73.04329,
  },
  ev: {
    id: 'seed-ev-1',
    name: 'Shell Recharge EV',
    category: 'ev',
    distanceKm: 3.1,
    lat: 33.729,
    lng: 73.051,
  },
};

export async function defaultPlacesNearby({ category }: { category: PoiCategory; limit: number }): Promise<NearbyPoi[]> {
  return [SEED_POIS[category]];
}

export function createQuickFindController(deps: QuickFindDeps) {
  let pending: NearbyPoi | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;

  const clearPending = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pending = null;
    deps.onStateChange?.(null);
  };

  return {
    getPending: () => pending,

    async trigger(): Promise<'confirmed' | 'pending' | 'empty'> {
      if (pending) {
        const target = pending;
        clearPending();
        deps.playConfirmHaptic();
        deps.speak(deps.t('gestures.quickFindNavigating', { name: target.name }));
        deps.onNavigate(target);
        return 'confirmed';
      }

      const category: PoiCategory = deps.getFuelType() === 'ev' ? 'ev' : 'fuel';
      const results = await deps.placesNearby({ category, limit: 1 });
      const poi = results[0] ?? null;

      if (!poi) {
        deps.speak(deps.t('gestures.quickFindNone'));
        return 'empty';
      }

      pending = poi;
      deps.onStateChange?.(poi);
      deps.playConfirmHaptic();
      const kindKey = category === 'ev' ? 'gestures.quickFindNearestEv' : 'gestures.quickFindNearestFuel';
      deps.speak(deps.t(kindKey, { name: poi.name, dist: poi.distanceKm.toFixed(1) }));

      timer = setTimeout(() => {
        clearPending();
        deps.speak(deps.t('gestures.cancelled'));
      }, QUICK_FIND_WINDOW_MS);

      return 'pending';
    },

    cancel() {
      if (!pending) return;
      clearPending();
      deps.speak(deps.t('gestures.cancelled'));
    },

    dispose() {
      if (timer) clearTimeout(timer);
      timer = null;
      pending = null;
    },
  };
}

