import { useCallback, useEffect, useMemo, useState } from 'react';
import { isoDay } from '@/features/documents/expiry';
import { fetchMaintenance, type FuelFill, type ReminderRule, type ServiceRecord } from './api';
import { buildStatuses, type ServiceStatus } from './status';

export type MaintenanceState = {
  loading: boolean;
  error: boolean;
  records: ServiceRecord[];
  rules: ReminderRule[];
  fills: FuelFill[];
  statuses: ServiceStatus[];
  reload: () => void;
};

export function useMaintenance(bikeId: string | undefined, odometerKm: number): MaintenanceState {
  const [data, setData] = useState<{ records: ServiceRecord[]; rules: ReminderRule[]; fills: FuelFill[] }>({ records: [], rules: [], fills: [] });
  const [loading, setLoading] = useState(!!bikeId);
  const [error, setError] = useState(false);
  const [n, setN] = useState(0);

  useEffect(() => {
    if (!bikeId) return;
    let alive = true;
    fetchMaintenance(bikeId)
      .then((d) => alive && (setData(d), setError(false), setLoading(false)))
      .catch(() => alive && (setError(true), setLoading(false)));
    return () => {
      alive = false;
    };
  }, [bikeId, n]);

  const today = isoDay(new Date());
  const statuses = useMemo(() => buildStatuses(data.rules, data.records, odometerKm, today), [data.rules, data.records, odometerKm, today]);
  const reload = useCallback(() => {
    setLoading(true);
    setN((x) => x + 1);
  }, []);
  return { loading, error, ...data, statuses, reload };
}
