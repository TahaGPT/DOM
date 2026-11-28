/**
 * In-app notifications inbox store (F1.6). Persists locally via kv so unread state survives restarts;
 * server-backed inbox syncing arrives alongside push-fanout in later phases.
 */
import { create } from 'zustand';
import { kv } from '@/lib/kv';

export type InboxNotification = {
  id: string;
  title: string;
  body: string;
  route?: string;
  createdAt: string;
  read: boolean;
};

const STORAGE_KEY = 'notifications.inbox.v1';

type NotificationsState = {
  items: InboxNotification[];
};

function loadInitial(): InboxNotification[] {
  const raw = kv.getJson<InboxNotification[]>(STORAGE_KEY, []);
  return Array.isArray(raw) ? raw : [];
}

function save(items: InboxNotification[]) {
  kv.setJson(STORAGE_KEY, items);
}

export const useNotificationsStore = create<NotificationsState>(() => ({
  items: loadInitial(),
}));

export function addInboxNotification(item: Omit<InboxNotification, 'read'> & { read?: boolean }) {
  const nextItem: InboxNotification = { ...item, read: item.read ?? false };
  useNotificationsStore.setState((s) => {
    if (s.items.some((x) => x.id === nextItem.id)) return s;
    const items = [nextItem, ...s.items].slice(0, 50);
    save(items);
    return { items };
  });
}

export function markNotificationRead(id: string) {
  useNotificationsStore.setState((s) => {
    const items = s.items.map((x) => (x.id === id ? { ...x, read: true } : x));
    save(items);
    return { items };
  });
}

export function markAllNotificationsRead() {
  useNotificationsStore.setState((s) => {
    const items = s.items.map((x) => (x.read ? x : { ...x, read: true }));
    save(items);
    return { items };
  });
}

export function clearInboxNotifications() {
  save([]);
  useNotificationsStore.setState({ items: [] });
}

