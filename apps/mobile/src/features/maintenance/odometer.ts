/**
 * The odometer the maintenance features use (F6.3). The phone counts its own kilometres:
 *   reading = the last reading the rider set + the distance of every ride recorded on this phone since then.
 * "The last reading the rider set" is the garage's odometer value, remembered together with when it was first seen.
 * A ride counts once it has ENDED after the baseline moment, so a ride that finishes while the value is being synced is never lost or counted twice.
 * If the rider types a new value in the garage (or corrects it while logging a service), counting restarts from that value.
 * Nothing here needs a connection, and the server never receives the running total.
 */
import { kv } from '@/lib/kv';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

export type Baseline = { km: number; at: string; serverKm: number };

const KEY = 'odometer.v1';
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Pure: the running reading, and the baseline to remember (new when the garage value changed or none existed). */
export function countOdometer(i: { baseline: Baseline | null; garageKm: number; rides: Pick<LocalActivitySummary, 'bikeId' | 'endedAt' | 'distanceM' | 'simulated'>[]; bikeId: string; nowIso: string }): { km: number; baseline: Baseline } {
  const baseline = i.baseline && i.baseline.serverKm === i.garageKm ? i.baseline : { km: i.garageKm, at: i.nowIso, serverKm: i.garageKm };
  const driven = i.rides.filter((r) => r.bikeId === i.bikeId && !r.simulated && r.endedAt >= baseline.at).reduce((s, r) => s + r.distanceM, 0);
  return { km: round1(baseline.km + driven / 1000), baseline };
}

const readAll = (): Record<string, Baseline> => kv.getJson<Record<string, Baseline>>(KEY, {});

/** Reads the running reading for a bike and remembers the baseline. rides = completed rides recorded on this phone. */
export function readOdometer(bike: { id: string; odometerKm: number }, rides: LocalActivitySummary[], nowIso: string = new Date().toISOString()): number {
  const all = readAll();
  const { km, baseline } = countOdometer({ baseline: all[bike.id] ?? null, garageKm: bike.odometerKm, rides, bikeId: bike.id, nowIso });
  if (all[bike.id] !== baseline) kv.set(KEY, JSON.stringify({ ...all, [bike.id]: baseline }));
  return km;
}

/** The rider says the odometer reads `km` now: counting restarts from it. */
export function setOdometerReading(bike: { id: string; odometerKm: number }, km: number, nowIso: string = new Date().toISOString()): void {
  kv.set(KEY, JSON.stringify({ ...readAll(), [bike.id]: { km: round1(km), at: nowIso, serverKm: bike.odometerKm } }));
}

/** When the reading typed into a form differs from what the phone counted by 1 km or more, treat it as a correction. */
export function correctOdometer(bike: { id: string; odometerKm: number }, typedKm: number, countedKm: number, nowIso?: string): boolean {
  if (Math.abs(typedKm - countedKm) < 1) return false;
  setOdometerReading(bike, typedKm, nowIso);
  return true;
}

export function deleteOdometerData(): void {
  kv.set(KEY, '{}');
}

const SYNC_KEY = 'odometer.sync.v1';
const DAY_MS = 86_400_000;

/** Pure: copy the phone-counted reading to the account at most once a day, and only when it differs from what the account has. */
export function shouldSyncOdometer(i: { lastSyncIso: string | null; countedKm: number; garageKm: number; nowIso: string }): boolean {
  if (Math.abs(i.countedKm - i.garageKm) < 1) return false;
  if (!i.lastSyncIso) return true;
  return Date.parse(i.nowIso) - Date.parse(i.lastSyncIso) >= DAY_MS;
}

export const lastOdometerSync = (bikeId: string): string | null => kv.getJson<Record<string, string>>(SYNC_KEY, {})[bikeId] ?? null;
export const markOdometerSynced = (bikeId: string, iso: string): void => kv.set(SYNC_KEY, JSON.stringify({ ...kv.getJson<Record<string, string>>(SYNC_KEY, {}), [bikeId]: iso }));
