/**
 * The papers wallet store (F6.5). Everything stays on this phone: metadata in the local key-value store, photos copied into
 * DOM's private storage. This module must never import Supabase, analytics or the network (checked by a test).
 */
import { Directory, File, Paths } from 'expo-file-system';
import { kv } from '@/lib/kv';
import type { DocType, PaperDoc } from './types';

const KEY = 'papers.v1';
const ORIGINALS_KEY = 'papers.originals';

export const listDocs = (): PaperDoc[] => {
  const v = kv.getJson<PaperDoc[]>(KEY, []);
  return Array.isArray(v) ? v : [];
};
const write = (docs: PaperDoc[]) => kv.set(KEY, JSON.stringify(docs));
export const getDoc = (id: string): PaperDoc | null => listDocs().find((d) => d.id === id) ?? null;

export type DocInput = Pick<PaperDoc, 'type' | 'bikeId' | 'bikeLabel' | 'photos' | 'number' | 'issueDate' | 'expiryDate' | 'note'>;

export function saveDoc(input: DocInput, id?: string, now: number = Date.now()): PaperDoc {
  const docs = listDocs();
  const old = id ? docs.find((d) => d.id === id) : undefined;
  const doc: PaperDoc = {
    ...input,
    note: input.note.slice(0, 200),
    number: input.number.slice(0, 40),
    id: old?.id ?? `d${now}${Math.floor(Math.random() * 1000)}`,
    reminderIds: old?.reminderIds ?? [],
    updatedAt: now,
  };
  write(old ? docs.map((d) => (d.id === doc.id ? doc : d)) : [...docs, doc]);
  return doc;
}

export function setReminderIds(id: string, reminderIds: string[]): void {
  write(listDocs().map((d) => (d.id === id ? { ...d, reminderIds } : d)));
}

export function deleteDoc(id: string): PaperDoc | null {
  const docs = listDocs();
  const doc = docs.find((d) => d.id === id) ?? null;
  write(docs.filter((d) => d.id !== id));
  if (doc) doc.photos.forEach(deletePhoto);
  return doc;
}

/** "Also delete papers from this phone" on sign-out of a shared phone. */
export function deleteAllDocs(): void {
  listDocs().forEach((d) => d.photos.forEach(deletePhoto));
  write([]);
}

/** Per-type slot on the wallet: one document of each type per bike (and one licence). */
export const findSlot = (type: DocType, bikeId: string | null): PaperDoc | null => listDocs().find((d) => d.type === type && d.bikeId === bikeId) ?? null;

// ── photos ────────────────────────────────────────────────────────────────────

const photoDir = () => new Directory(Paths.document, 'papers');

/** Copies a picked or photographed image into DOM's private storage, so it survives the camera cache being cleaned. */
export async function storePhoto(sourceUri: string): Promise<string> {
  const dir = photoDir();
  dir.create({ idempotent: true });
  const dest = new File(dir, `p${Date.now()}${Math.floor(Math.random() * 1000)}.jpg`);
  await new File(sourceUri).copy(dest);
  return dest.uri;
}

export function deletePhoto(uri: string): void {
  try {
    const f = new File(uri);
    if (f.exists) f.delete();
  } catch {
    // already gone
  }
}

// ── the optional "Originals on me?" pre-ride item ─────────────────────────────

export const originalsCheckEnabled = (): boolean => kv.get(ORIGINALS_KEY) === 'on';
export const setOriginalsCheck = (on: boolean): void => kv.set(ORIGINALS_KEY, on ? 'on' : 'off');
