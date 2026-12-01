import { useEffect } from 'react';
import { getRideStorage } from '@/features/ride/rideStorage';
import { useBikes } from '@/features/garage/useBikes';
import { updateBike } from '@/features/garage/api';
import { lastOdometerSync, markOdometerSynced, readOdometer, setOdometerReading, shouldSyncOdometer } from './odometer';

/**
 * Copies the phone-counted odometer to the account at most once a day, and only when it has changed (F6.3).
 * The phone stays the source of truth: the server only receives the number. If the call fails (no signal), nothing is
 * recorded and it is tried again the next time the app opens.
 */
export function useOdometerSync(): void {
  const { bikes, reload } = useBikes();
  useEffect(() => {
    if (bikes.length === 0) return;
    let alive = true;
    (async () => {
      let changed = false;
      for (const bike of bikes) {
        const nowIso = new Date().toISOString(); // the moment the value is counted: rides that end later are added afterwards
        const counted = readOdometer(bike, getRideStorage().listCompletedActivities(), nowIso);
        if (!shouldSyncOdometer({ lastSyncIso: lastOdometerSync(bike.id), countedKm: counted, garageKm: bike.odometerKm, nowIso })) continue;
        try {
          await updateBike(bike.id, { odometerKm: counted });
          // restart counting from the value the account now holds, as of the moment it was counted
          setOdometerReading({ id: bike.id, odometerKm: counted }, counted, nowIso);
          markOdometerSynced(bike.id, nowIso);
          changed = true;
        } catch {
          // offline or signed out: try again next time
        }
      }
      if (alive && changed) void reload();
    })();
    return () => {
      alive = false;
    };
    // run when the bike list arrives, not on every reload it triggers
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bikes.length]);
}
