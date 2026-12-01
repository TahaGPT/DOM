/**
 * useRideHistory hook (F2.5).
 *
 * Merges local completed activities (from SQLite / in-memory store) with
 * remote activities from Supabase, deduplicating by clientId.
 * Returns grouped month/week sections for the history list.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';
import { getRideStorage } from '@/features/ride/rideStorage';
import { fetchActivities } from './api';
import { groupByMonth, type MonthGroup } from './totals';

export type UseRideHistoryResult = {
  groups: MonthGroup[];
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

type HistoryState = {
  groups: MonthGroup[];
  loading: boolean;
  error: string | null;
};

/** Every ride on this phone plus the ones saved to the account, once each, newest first. Offline: this phone's rides only. */
export async function fetchMergedActivities(): Promise<LocalActivitySummary[]> {
  const local = getRideStorage().listCompletedActivities();
  const localMap = new Map<string, LocalActivitySummary>(
    local.map((a) => [a.clientId, a]),
  );

  let remote: LocalActivitySummary[] = [];
  try {
    const records = await fetchActivities();
    remote = records.map((r) => ({
      clientId: r.clientId,
      bikeId: r.bikeId,
      eventId: r.eventId,
      mode: r.mode,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      distanceM: r.distanceM,
      movingS: r.movingS,
      avgKmh: r.avgKmh,
      maxKmh: r.maxKmh,
      elevGainM: r.elevGainM,
      polyline: r.polyline,
      simulated: r.simulated,
      queueItemId: null,
    }));
  } catch {
    // Offline — use local only
  }

  const merged = new Map<string, LocalActivitySummary>(
    remote.map((a) => [a.clientId, a]),
  );
  for (const [id, act] of localMap) {
    if (!merged.has(id)) merged.set(id, act);
  }

  return Array.from(merged.values()).sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime(),
  );
}

async function fetchMergedHistory(): Promise<MonthGroup[]> {
  return groupByMonth(await fetchMergedActivities());
}

export function useRideHistory(): UseRideHistoryResult {
  const [state, setState] = useState<HistoryState>({
    groups: [],
    loading: true,
    error: null,
  });
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    fetchMergedHistory()
      .then((groups) => {
        if (mountedRef.current) {
          setState({ groups, loading: false, error: null });
        }
      })
      .catch((e) => {
        if (mountedRef.current) {
          setState({
            groups: [],
            loading: false,
            error: e instanceof Error ? e.message : 'Unknown error',
          });
        }
      });
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(() => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    fetchMergedHistory()
      .then((groups) => {
        if (mountedRef.current) {
          setState({ groups, loading: false, error: null });
        }
      })
      .catch((e) => {
        if (mountedRef.current) {
          setState({
            groups: [],
            loading: false,
            error: e instanceof Error ? e.message : 'Unknown error',
          });
        }
      });
  }, []);

  return { ...state, refresh };
}
