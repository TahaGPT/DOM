/**
 * useActiveBike: returns the primary bike, falling back to the first bike (F1.4).
 * Used by RideMode quick-find, range estimates and maintenance features.
 */
import { useMemo } from 'react';
import { useBikes } from './useBikes';
import type { Bike } from './api';

export function useActiveBike(): Bike | null {
  const { bikes } = useBikes();
  return useMemo(() => {
    if (bikes.length === 0) return null;
    return bikes.find((b) => b.isPrimary) ?? bikes[0] ?? null;
  }, [bikes]);
}

