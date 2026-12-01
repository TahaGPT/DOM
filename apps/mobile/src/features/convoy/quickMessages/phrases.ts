/**
 * Quick messages (F4.6): eight fixed phrases, always in the same order. Ids stay the same in every language; the words
 * come from i18n (convoy.quick.phrases.<id>). `say` lists what a rider might SAY after "tell the group …" (English and
 * Roman Urdu); the longest match wins, so "police check" beats "check".
 */
import type { IconName } from '@/design/components';

export type PhraseId = 'fuel_stop' | 'pull_over' | 'police_check' | 'food_break' | 'wait_for_me' | 'slow_down' | 'hazard_ahead' | 'im_ok';

export const PHRASES: { id: PhraseId; icon: IconName; say: string[] }[] = [
  { id: 'fuel_stop', icon: 'fuel', say: ['fuel stop', 'petrol stop', 'petrol pump', 'fuel', 'petrol', 'pump', 'tel'] },
  { id: 'pull_over', icon: 'location', say: ['pull over ahead', 'pull over', 'pulling over', 'side par ruko', 'ruko aage'] },
  { id: 'police_check', icon: 'alert', say: ['police check ahead', 'police check', 'check post', 'checkpost', 'police', 'naka'] },
  { id: 'food_break', icon: 'clock', say: ['food break', 'chai break', 'lunch', 'food', 'chai', 'tea', 'khana'] },
  { id: 'wait_for_me', icon: 'clock', say: ['wait for me', 'mera intezar', 'ruko mere liye', 'wait'] },
  { id: 'slow_down', icon: 'alert', say: ['slow down', 'slow', 'dheere', 'aahista'] },
  { id: 'hazard_ahead', icon: 'alert', say: ['hazard ahead', 'road block', 'roadblock', 'accident ahead', 'pothole', 'hazard', 'danger'] },
  { id: 'im_ok', icon: 'check', say: ["i'm ok", 'im ok', 'i am ok', 'all ok', 'theek hoon', 'theek hun'] },
];

export const PHRASE_IDS = PHRASES.map((p) => p.id);
export const isPhraseId = (v: unknown): v is PhraseId => typeof v === 'string' && (PHRASE_IDS as string[]).includes(v);

export type QuickTarget = 'all' | 'lead';
export const MAX_TEXT = 60;

/** The phrase a spoken fragment means, or null. */
export function phraseFromSpeech(fragment: string): PhraseId | null {
  let best: { id: PhraseId; len: number } | null = null;
  for (const p of PHRASES) {
    for (const s of p.say) {
      const hit = fragment === s || new RegExp(`(^|\\s)${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(fragment);
      if (hit && (!best || s.length > best.len)) best = { id: p.id, len: s.length };
    }
  }
  return best?.id ?? null;
}

/** What goes on the channel. `retract` takes a message back (Undo). Nothing here is stored. */
export type QuickMsg = {
  uid: string;
  id: string;
  to: QuickTarget;
  phrase: PhraseId | null;
  text: string | null;
  sentAt: number;
  retract?: boolean;
};

/** Free text is trimmed, stripped of control characters, and cut to 60 characters. */
export function cleanText(v: string): string {
  return v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
}

/** Anything malformed is dropped: another phone's data is never trusted to be well-formed. */
export function parseQuickMsg(p: unknown): QuickMsg | null {
  const m = p as Partial<QuickMsg> | null;
  if (!m || typeof m.uid !== 'string' || typeof m.id !== 'string' || m.id.length === 0 || m.id.length > 64) return null;
  const sentAt = typeof m.sentAt === 'number' && Number.isFinite(m.sentAt) ? m.sentAt : 0;
  const to: QuickTarget = m.to === 'lead' ? 'lead' : 'all';
  if (m.retract === true) return { uid: m.uid, id: m.id, to, phrase: null, text: null, sentAt, retract: true };
  const phrase = isPhraseId(m.phrase) ? m.phrase : null;
  const text = !phrase && typeof m.text === 'string' ? cleanText(m.text) : null;
  if (!phrase && !text) return null;
  return { uid: m.uid, id: m.id, to, phrase, text, sentAt };
}

/** At most one message per sender every `minGapMs`; the receiver applies this so nobody can flood the group. */
export function createThrottle(minGapMs: number) {
  const last = new Map<string, number>();
  return {
    allow(key: string, now: number): boolean {
      const prev = last.get(key);
      if (prev !== undefined && now - prev < minGapMs) return false;
      last.set(key, now);
      return true;
    },
    reset: () => last.clear(),
  };
}
export const RECEIVE_GAP_MS = 10_000;
export const SEND_GAP_MS = 3_000;
export const UNDO_MS = 5_000;
/** chips and free text appear only below this speed */
export const MAX_TYPING_KMH = 5;
