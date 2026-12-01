import { useEffect, useState } from 'react';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';
import { fetchMergedActivities } from '@/features/activity/useRideHistory';

/** All rides (this phone + account) for the stats; refreshes when the screen mounts. */
export function useRideActivities(): { rides: LocalActivitySummary[]; loading: boolean } {
  const [rides, setRides] = useState<LocalActivitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    fetchMergedActivities()
      .then((r) => alive && (setRides(r), setLoading(false)))
      .catch(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);
  return { rides, loading };
}
