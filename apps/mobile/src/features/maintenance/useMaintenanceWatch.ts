import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { loadSeen, newlyDue, notifyNow, saveSeen, scheduleDateReminders } from './alerts';
import type { ServiceStatus } from './status';
import { useBikeOdometer } from './useBikeOdometer';
import { useMaintenance } from './useMaintenance';

/**
 * The active bike's services that need attention, for the Home card. Also does the quiet background work: the first time a
 * ride takes a service into "due soon / due / overdue" it sends one notification, and date reminders are kept up to date.
 */
export function useMaintenanceWatch(): { bikeId: string | null; due: ServiceStatus[]; bikeName: string } {
  const { t } = useTranslation();
  const bike = useActiveBike();
  const odo = useBikeOdometer(bike);
  const m = useMaintenance(bike?.id, odo);
  const bikeName = bike ? bike.nickname || bike.model : '';

  const { statuses, loading, error } = m;
  useEffect(() => {
    if (!bike || loading || error || statuses.length === 0) return;
    const { fresh, seen } = newlyDue(bike.id, statuses, loadSeen());
    saveSeen(seen);
    for (const s of fresh) {
      const type = t(`maintenance.types.${s.type}`);
      const body = s.due.status === 'soon' ? t('maintenance.notify.bodyKm', { type, km: Math.round(s.due.kmLeft ?? 0), bike: bikeName }) : s.due.status === 'due' ? t('maintenance.notify.bodyNow', { type, bike: bikeName }) : t('maintenance.notify.bodyOver', { type, bike: bikeName });
      void notifyNow(t('maintenance.notify.title', { type }), body);
    }
    void scheduleDateReminders(bike.id, statuses, (s) => ({ title: t('maintenance.notify.title', { type: t(`maintenance.types.${s.type}`) }), body: t('maintenance.notify.bodyDate', { type: t(`maintenance.types.${s.type}`), date: s.due.dueDate ?? '', bike: bikeName }) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bike?.id, statuses, loading, error]);

  return { bikeId: bike?.id ?? null, due: statuses.filter((s) => s.due.status !== 'ok'), bikeName };
}
