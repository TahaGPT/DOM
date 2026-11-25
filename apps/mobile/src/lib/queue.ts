/**
 * App-wide offline queue instance + React hook (F1.1). Features register handlers with `registerQueueHandler`
 * before enqueuing, e.g. registerQueueHandler('activity.save', async (item) => api.saveActivity(item.id, item.payload)).
 */
import { AppState, Platform } from 'react-native';
import { useSyncExternalStore } from 'react';
import { createOfflineQueue, memoryStore, type Handler, type QueueItem, type QueueStatus } from './offlineQueue';
import { isOnline, onConnectivityChange } from './netinfo';

const handlers: Record<string, Handler> = {};
export const registerQueueHandler = (kind: string, handler: Handler) => {
  handlers[kind] = handler;
};

function makeStore() {
  if (Platform.OS === 'web') return memoryStore();
  // required lazily so tests and web never load the native SQLite module
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { sqliteQueueStore } = require('./offlineQueueStore') as typeof import('./offlineQueueStore');
  return sqliteQueueStore();
}

export const queue = createOfflineQueue({ store: makeStore(), handlers, isOnline });

/** Flush triggers: back online · app foregrounded · every 30 s. Returns a stop function. */
export function startQueueWorker(intervalMs = 30_000) {
  const offNet = onConnectivityChange(() => void queue.flush());
  const appSub = AppState.addEventListener('change', (s) => s === 'active' && void queue.flush());
  const timer = setInterval(() => void queue.flush(), intervalMs);
  void queue.flush();
  return () => {
    offNet();
    appSub.remove();
    clearInterval(timer);
  };
}

/** i18n key for each status — the only vocabulary the UI may use for queued actions. */
export const QUEUE_STATUS_KEY: Record<QueueStatus, string> = {
  pending: 'queue.pending',
  sending: 'queue.sending',
  sent: 'queue.sent',
  failed: 'queue.failed',
};

// useSyncExternalStore needs a referentially stable snapshot: keep the latest copy per id, replaced only on change.
const snapshots = new Map<string, QueueItem>();
queue.subscribe((item) => snapshots.set(item.id, item)); // registered first, so it runs before hook listeners

function snapshot(id: string | null | undefined): QueueItem | undefined {
  if (!id) return undefined;
  if (!snapshots.has(id)) {
    const item = queue.get(id);
    if (item) snapshots.set(id, item);
  }
  return snapshots.get(id);
}

export function useQueueStatus(id: string | null | undefined): QueueItem | undefined {
  return useSyncExternalStore(
    (cb) => queue.subscribe((item) => item.id === id && cb()),
    () => snapshot(id),
  );
}
