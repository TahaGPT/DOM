/**
 * Local ride persistence (F2.1): stores `ride_points` and active ride metadata in SQLite
 * so killing the app mid-ride preserves points for "Resume ride / Save / Discard" recovery.
 * Falls back to an in-memory store on web and in Jest unit tests.
 */
import { Platform } from 'react-native';
import type { GpsFix } from '@dom/engine';

export type RideMode = 'solo' | 'group';

export type ActiveRideRecord = {
  id: string;
  clientId: string;
  mode: RideMode;
  bikeId: string | null;
  eventId: string | null;
  startedAt: string;
  simulated: boolean;
  status: 'recording' | 'paused';
};

export type LocalActivitySummary = {
  clientId: string;
  bikeId: string | null;
  eventId: string | null;
  mode: RideMode;
  startedAt: string;
  endedAt: string;
  distanceM: number;
  movingS: number;
  avgKmh: number;
  maxKmh: number;
  elevGainM: number;
  polyline: string;
  simulated: boolean;
  queueItemId: string | null;
};

export interface RideStorage {
  saveActiveRide(ride: ActiveRideRecord): void;
  updateActiveRideStatus(id: string, status: 'recording' | 'paused'): void;
  getActiveRide(): ActiveRideRecord | null;
  clearActiveRide(id: string): void;
  appendPoint(rideLocalId: string, fix: GpsFix): void;
  getPoints(rideLocalId: string): GpsFix[];
  saveCompletedActivity(activity: LocalActivitySummary): void;
  listCompletedActivities(): LocalActivitySummary[];
}

export function createMemoryRideStorage(): RideStorage {
  let active: ActiveRideRecord | null = null;
  const points = new Map<string, GpsFix[]>();
  const completed: LocalActivitySummary[] = [];

  return {
    saveActiveRide(ride) {
      active = { ...ride };
      if (!points.has(ride.id)) points.set(ride.id, []);
    },
    updateActiveRideStatus(id, status) {
      if (active && active.id === id) active = { ...active, status };
    },
    getActiveRide() {
      return active ? { ...active } : null;
    },
    clearActiveRide(id) {
      if (active && active.id === id) active = null;
      points.delete(id);
    },
    appendPoint(rideLocalId, fix) {
      const list = points.get(rideLocalId) ?? [];
      list.push({ ...fix });
      points.set(rideLocalId, list);
    },
    getPoints(rideLocalId) {
      return (points.get(rideLocalId) ?? []).map((p) => ({ ...p }));
    },
    saveCompletedActivity(activity) {
      completed.unshift({ ...activity });
    },
    listCompletedActivities() {
      return completed.map((a) => ({ ...a }));
    },
  };
}

function createSqliteRideStorage(dbName = 'dom.db'): RideStorage {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const SQLite = require('expo-sqlite') as typeof import('expo-sqlite');
  const db = SQLite.openDatabaseSync(dbName);
  db.execSync(`
    CREATE TABLE IF NOT EXISTS active_ride (
      id TEXT PRIMARY KEY NOT NULL,
      client_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      bike_id TEXT,
      event_id TEXT,
      started_at TEXT NOT NULL,
      simulated INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS ride_points (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ride_local_id TEXT NOT NULL,
      t INTEGER NOT NULL,
      lat REAL NOT NULL,
      lng REAL NOT NULL,
      speed REAL NOT NULL,
      heading REAL NOT NULL,
      acc REAL NOT NULL,
      alt REAL
    );
    CREATE INDEX IF NOT EXISTS ride_points_ride_idx ON ride_points (ride_local_id, t);
    CREATE TABLE IF NOT EXISTS local_activities (
      client_id TEXT PRIMARY KEY NOT NULL,
      payload TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
  `);

  type ActiveRow = {
    id: string;
    client_id: string;
    mode: RideMode;
    bike_id: string | null;
    event_id: string | null;
    started_at: string;
    simulated: number;
    status: 'recording' | 'paused';
  };
  type PointRow = {
    t: number;
    lat: number;
    lng: number;
    speed: number;
    heading: number;
    acc: number;
    alt: number | null;
  };

  return {
    saveActiveRide(ride) {
      db.runSync(
        `INSERT OR REPLACE INTO active_ride (id, client_id, mode, bike_id, event_id, started_at, simulated, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ride.id,
        ride.clientId,
        ride.mode,
        ride.bikeId,
        ride.eventId,
        ride.startedAt,
        ride.simulated ? 1 : 0,
        ride.status,
      );
    },
    updateActiveRideStatus(id, status) {
      db.runSync('UPDATE active_ride SET status = ? WHERE id = ?', status, id);
    },
    getActiveRide() {
      const r = db.getFirstSync<ActiveRow>('SELECT * FROM active_ride LIMIT 1');
      if (!r) return null;
      return {
        id: r.id,
        clientId: r.client_id,
        mode: r.mode,
        bikeId: r.bike_id,
        eventId: r.event_id,
        startedAt: r.started_at,
        simulated: r.simulated === 1,
        status: r.status,
      };
    },
    clearActiveRide(id) {
      db.runSync('DELETE FROM ride_points WHERE ride_local_id = ?', id);
      db.runSync('DELETE FROM active_ride WHERE id = ?', id);
    },
    appendPoint(rideLocalId, fix) {
      db.runSync(
        'INSERT INTO ride_points (ride_local_id, t, lat, lng, speed, heading, acc, alt) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        rideLocalId,
        fix.t,
        fix.lat,
        fix.lng,
        fix.speed,
        fix.heading,
        fix.acc,
        fix.alt ?? null,
      );
    },
    getPoints(rideLocalId) {
      return db
        .getAllSync<PointRow>('SELECT t, lat, lng, speed, heading, acc, alt FROM ride_points WHERE ride_local_id = ? ORDER BY t ASC', rideLocalId)
        .map((r) => ({
          t: r.t,
          lat: r.lat,
          lng: r.lng,
          speed: r.speed,
          heading: r.heading,
          acc: r.acc,
          ...(r.alt !== null ? { alt: r.alt } : {}),
        }));
    },
    saveCompletedActivity(activity) {
      db.runSync(
        'INSERT OR REPLACE INTO local_activities (client_id, payload, created_at) VALUES (?, ?, ?)',
        activity.clientId,
        JSON.stringify(activity),
        Date.now(),
      );
    },
    listCompletedActivities() {
      return db
        .getAllSync<{ payload: string }>('SELECT payload FROM local_activities ORDER BY created_at DESC')
        .map((r) => JSON.parse(r.payload) as LocalActivitySummary);
    },
  };
}

let defaultStorage: RideStorage | null = null;
export function getRideStorage(): RideStorage {
  if (defaultStorage) return defaultStorage;
  if (Platform.OS === 'web' || process.env.JEST_WORKER_ID !== undefined) {
    defaultStorage = createMemoryRideStorage();
  } else {
    defaultStorage = createSqliteRideStorage();
  }
  return defaultStorage;
}

