/**
 * expo-sqlite implementation of QueueStore (F1.1). Survives app restarts and kills.
 */
import * as SQLite from 'expo-sqlite';
import type { QueueItem, QueueStore } from './offlineQueue';

type Row = {
  id: string; kind: string; payload: string; status: QueueItem['status'];
  attempts: number; next_at: number; last_error: string | null; created_at: number;
};

const toItem = (r: Row): QueueItem => ({
  id: r.id, kind: r.kind, payload: JSON.parse(r.payload), status: r.status, attempts: r.attempts,
  nextAt: r.next_at, lastError: r.last_error, createdAt: r.created_at,
});

export function sqliteQueueStore(dbName = 'dom.db'): QueueStore {
  const db = SQLite.openDatabaseSync(dbName);
  db.execSync(`
    CREATE TABLE IF NOT EXISTS queue (
      id TEXT PRIMARY KEY NOT NULL,
      kind TEXT NOT NULL,
      payload TEXT NOT NULL,
      status TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      next_at INTEGER NOT NULL,
      last_error TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS queue_due ON queue (status, next_at);
  `);
  // An app killed mid-send leaves items in 'sending': put them back so they are retried (server dedupes by id).
  db.runSync(`UPDATE queue SET status = 'pending' WHERE status = 'sending'`);

  return {
    insert: (i) => {
      db.runSync(
        'INSERT INTO queue (id, kind, payload, status, attempts, next_at, last_error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
        i.id, i.kind, JSON.stringify(i.payload), i.status, i.attempts, i.nextAt, i.lastError, i.createdAt,
      );
    },
    update: (id, p) => {
      const cur = db.getFirstSync<Row>('SELECT * FROM queue WHERE id = ?', id);
      if (!cur) return;
      const n = { ...toItem(cur), ...p };
      db.runSync(
        'UPDATE queue SET status = ?, attempts = ?, next_at = ?, last_error = ?, payload = ? WHERE id = ?',
        n.status, n.attempts, n.nextAt, n.lastError, JSON.stringify(n.payload), id,
      );
    },
    get: (id) => {
      const r = db.getFirstSync<Row>('SELECT * FROM queue WHERE id = ?', id);
      return r ? toItem(r) : undefined;
    },
    due: (now) => db.getAllSync<Row>(`SELECT * FROM queue WHERE status = 'pending' AND next_at <= ? ORDER BY created_at`, now).map(toItem),
    all: () => db.getAllSync<Row>('SELECT * FROM queue ORDER BY created_at').map(toItem),
  };
}
