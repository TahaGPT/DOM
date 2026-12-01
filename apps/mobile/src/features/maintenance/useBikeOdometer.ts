import { useMemo } from 'react';
import { getRideStorage } from '@/features/ride/rideStorage';
import { useRideStore } from '@/features/ride/rideStore';
import { readOdometer } from './odometer';

/** The running odometer for a bike, counted on this phone. Updates when a ride is saved. */
export function useBikeOdometer(bike: { id: string; odometerKm: number } | null | undefined): number {
  const lastSaved = useRideStore((s) => s.lastSavedActivity);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (bike ? readOdometer(bike, getRideStorage().listCompletedActivities()) : 0), [bike?.id, bike?.odometerKm, lastSaved]);
}
