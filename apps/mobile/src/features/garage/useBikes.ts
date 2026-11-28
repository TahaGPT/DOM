/**
 * useBikes: React hook for the garage list (F1.4).
 * Fetches active bikes for the signed-in user; exposes add / update / softDelete / restore / setPrimary.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchBikes,
  addBike,
  updateBike,
  softDeleteBike,
  restoreBike,
  setPrimaryBike,
  type Bike,
  type BikeInput,
} from './api';

export type UseBikesResult = {
  bikes: Bike[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  add: (input: BikeInput) => Promise<Bike>;
  update: (id: string, input: Partial<BikeInput>) => Promise<Bike>;
  softDelete: (id: string) => Promise<void>;
  restore: (id: string) => Promise<void>;
  setPrimary: (id: string) => Promise<void>;
  /** true when the user is on the free tier and already has ≥ 1 bike */
  atFreeLimit: boolean;
};

/** Free-tier limit: 1 bike. F7.3 will update this per subscription. */
const FREE_LIMIT = 1;

export function useBikes(): UseBikesResult {
  const [bikes, setBikes] = useState<Bike[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchBikes();
      if (mounted.current) setBikes(data);
    } catch (e) {
      if (mounted.current) setError(e instanceof Error ? e.message : 'Failed to load bikes');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchBikes()
      .then((data) => {
        if (!cancelled && mounted.current) setBikes(data);
      })
      .catch((e) => {
        if (!cancelled && mounted.current) {
          setError(e instanceof Error ? e.message : 'Failed to load bikes');
        }
      })
      .finally(() => {
        if (!cancelled && mounted.current) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const add = useCallback(async (input: BikeInput): Promise<Bike> => {
    const bike = await addBike(input);
    await reload();
    return bike;
  }, [reload]);

  const update = useCallback(async (id: string, input: Partial<BikeInput>): Promise<Bike> => {
    const bike = await updateBike(id, input);
    await reload();
    return bike;
  }, [reload]);

  const softDelete = useCallback(async (id: string) => {
    await softDeleteBike(id);
    await reload();
  }, [reload]);

  const restore = useCallback(async (id: string) => {
    await restoreBike(id);
    await reload();
  }, [reload]);

  const setPrimary = useCallback(async (id: string) => {
    await setPrimaryBike(id);
    await reload();
  }, [reload]);

  const atFreeLimit = bikes.length >= FREE_LIMIT;

  return { bikes, loading, error, reload, add, update, softDelete, restore, setPrimary, atFreeLimit };
}

