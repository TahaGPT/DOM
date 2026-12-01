/** The conversation is kept ON THIS PHONE, one per bike (F6.4). The server never stores it. */
import { kv } from '@/lib/kv';
import type { Reply, Thread, ThreadMessage } from './types';

const KEY = 'ai.threads.v1';
const read = (): Record<string, Thread> => {
  const v = kv.getJson<Record<string, Thread>>(KEY, {});
  return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
};

export const getThread = (bikeId: string): Thread | null => read()[bikeId] ?? null;
export const saveThread = (bikeId: string, t: Thread): void => kv.set(KEY, JSON.stringify({ ...read(), [bikeId]: { ...t, updatedAt: Date.now() } }));
export const clearThread = (bikeId: string): void => {
  const all = read();
  delete all[bikeId];
  kv.set(KEY, JSON.stringify(all));
};
export const deleteAllThreads = (): void => kv.set(KEY, '{}');

/** What is sent to the assistant for each line: the text it said or the rider typed (plain text, no extra data). */
export function toModelMessages(messages: ThreadMessage[]): { role: 'user' | 'assistant'; content: string }[] {
  return messages.map((m) => ({ role: m.role, content: m.content })).slice(-13);
}

export const replyToText = (r: Reply): string =>
  r.type === 'question' ? r.question : `${r.areas.map((a) => a.title).join('; ')}`.slice(0, 900);

export const newThreadId = (): string => `t${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
