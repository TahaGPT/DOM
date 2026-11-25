/**
 * Offline action queue (F1.1; ARCHITECTURE §9).
 *
 * Eligible actions (save ride, report hazard, RSVP, save parking …) are written locally first with a
 * client-generated id, then sent when online. The server inserts with `on conflict (client_id) do nothing`, so a
 * retry can never create a duplicate. The UI shows exactly one of:
 *   pending  → "Saved on phone · will send when online"
 *   sending  → "Sending…"
 *   sent     → "Sent ✓"
 *   failed   → "Couldn't send — Retry"
 * It NEVER says "sent" while the item only exists on the phone.
 *
 * ⚠ SOS / crash dispatch must NOT use this queue (F3.2): it retries directly and falls back to native SMS.
 *
 * The queue logic is storage-agnostic (QueueStore) so it is unit-tested with an in-memory store;
 * the app uses the expo-sqlite store in offlineQueueStore.ts.
 */

export type QueueStatus = 'pending' | 'sending' | 'sent' | 'failed';

export type QueueItem<P = unknown> = {
  id: string;            // client-generated UUID, also sent to the server as client_id
  kind: string;          // e.g. 'activity.save'
  payload: P;
  status: QueueStatus;
  attempts: number;
  nextAt: number;        // epoch ms — not before this time
  lastError: string | null;
  createdAt: number;
};

export interface QueueStore {
  insert(item: QueueItem): void;
  update(id: string, patch: Partial<QueueItem>): void;
  get(id: string): QueueItem | undefined;
  /** pending items with nextAt <= now, oldest first */
  due(now: number): QueueItem[];
  all(): QueueItem[];
}

export type Handler = (item: QueueItem) => Promise<void>;

export const MAX_ATTEMPTS = 8;
export const BASE_DELAY_MS = 2_000;
export const MAX_DELAY_MS = 5 * 60_000;

/** min(2^attempts × 2 s, 5 min), plus up to 20 % jitter so many phones don't retry in lockstep. */
export function backoffDelay(attempts: number, random: () => number = Math.random): number {
  const base = Math.min(2 ** attempts * BASE_DELAY_MS, MAX_DELAY_MS);
  return Math.round(base + base * 0.2 * random());
}

export type QueueDeps = {
  store: QueueStore;
  handlers: Record<string, Handler>;
  isOnline: () => boolean;
  now?: () => number;
  random?: () => number;
  newId?: () => string;
};

export function createOfflineQueue(deps: QueueDeps) {
  const now = deps.now ?? Date.now;
  const random = deps.random ?? Math.random;
  const newId = deps.newId ?? uuidV4;
  const listeners = new Set<(item: QueueItem) => void>();
  const inFlight = new Set<string>();
  let flushing: Promise<void> | null = null;

  const emit = (id: string) => {
    const item = deps.store.get(id);
    if (item) listeners.forEach((l) => l(item));
  };

  function enqueue<P>(kind: string, payload: P): string {
    if (!deps.handlers[kind]) throw new Error(`No queue handler registered for "${kind}"`);
    const id = newId();
    deps.store.insert({ id, kind, payload, status: 'pending', attempts: 0, nextAt: now(), lastError: null, createdAt: now() });
    emit(id);
    return id;
  }

  async function sendOne(item: QueueItem) {
    if (inFlight.has(item.id)) return;
    inFlight.add(item.id);
    try {
      deps.store.update(item.id, { status: 'sending' });
      emit(item.id);
      await deps.handlers[item.kind]!(item);
      deps.store.update(item.id, { status: 'sent', lastError: null });
    } catch (e) {
      const attempts = item.attempts + 1;
      const failed = attempts >= MAX_ATTEMPTS;
      deps.store.update(item.id, {
        attempts,
        status: failed ? 'failed' : 'pending',
        nextAt: now() + backoffDelay(attempts, random),
        lastError: e instanceof Error ? e.message : String(e),
      });
    } finally {
      inFlight.delete(item.id);
      emit(item.id);
    }
  }

  /** Send everything that is due. Concurrent calls share one run, so an item is never sent twice at once. */
  function flush(): Promise<void> {
    if (!deps.isOnline()) return Promise.resolve();
    if (flushing) return flushing;
    const run = async () => {
      for (const item of deps.store.due(now())) await sendOne(item);
    };
    // Clear in .finally (always async) — clearing inside `run` could happen before this assignment when nothing is
    // due, leaving a stale settled promise that blocks every later flush.
    flushing = run().finally(() => {
      flushing = null;
    });
    return flushing;
  }

  /** Manual retry from the "Couldn't send — Retry" button. */
  function retry(id: string) {
    const item = deps.store.get(id);
    if (!item || item.status !== 'failed') return;
    deps.store.update(id, { status: 'pending', attempts: 0, nextAt: now(), lastError: null });
    emit(id);
  }

  function subscribe(listener: (item: QueueItem) => void) {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return { enqueue, flush, retry, subscribe, get: (id: string) => deps.store.get(id) };
}
export type OfflineQueue = ReturnType<typeof createOfflineQueue>;

/** In-memory store (tests, and web where expo-sqlite persistence is not needed). */
export function memoryStore(): QueueStore {
  const items = new Map<string, QueueItem>();
  return {
    insert: (item) => void items.set(item.id, { ...item }),
    update: (id, patch) => {
      const cur = items.get(id);
      if (cur) items.set(id, { ...cur, ...patch });
    },
    get: (id) => {
      const it = items.get(id);
      return it ? { ...it } : undefined;
    },
    due: (t) => [...items.values()].filter((i) => i.status === 'pending' && i.nextAt <= t).sort((a, b) => a.createdAt - b.createdAt).map((i) => ({ ...i })),
    all: () => [...items.values()].map((i) => ({ ...i })),
  };
}

/** RFC 4122 v4 UUID. Uses crypto.randomUUID when available (Hermes ≥ RN 0.74 / web), else crypto.getRandomValues. */
export function uuidV4(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  const b = new Uint8Array(16);
  if (c?.getRandomValues) c.getRandomValues(b);
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
