/**
 * TTS priority queue & caption emitter (F2.4).
 *
 * Priorities: critical > high > normal.
 * - Critical speech (crash, SOS) interrupts current speech and clears lower-priority items.
 * - Every spoken message is emitted to caption subscribers so AlertLayer can display text
 *   (multimodal redundancy for Deaf/HoH riders, POUR).
 */
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

export type SpeechPriority = 'critical' | 'high' | 'normal';

const PRIORITY_WEIGHT: Record<SpeechPriority, number> = {
  critical: 3,
  high: 2,
  normal: 1,
};

export type SpeakOptions = {
  priority?: SpeechPriority;
  interrupt?: boolean;
  language?: string;
  rate?: number;
};

type QueueItem = {
  text: string;
  priority: SpeechPriority;
  language?: string;
  rate?: number;
};

export type TtsAdapter = {
  speak: (text: string, opts: { language?: string; rate?: number; onDone: () => void; onError: () => void }) => void;
  stop: () => void;
};

const defaultAdapter: TtsAdapter = {
  speak(text, opts) {
    if (Platform.OS === 'web') {
      opts.onDone();
      return;
    }
    try {
      Speech.speak(text, {
        language: opts.language,
        rate: opts.rate,
        onDone: opts.onDone,
        onError: opts.onError,
      });
    } catch {
      opts.onError();
    }
  },
  stop() {
    if (Platform.OS === 'web') return;
    try {
      Speech.stop();
    } catch {
      // ignore
    }
  },
};

let adapter: TtsAdapter = defaultAdapter;
let queue: QueueItem[] = [];
let speaking: QueueItem | null = null;
const captionListeners = new Set<(caption: { text: string; priority: SpeechPriority }) => void>();

export function setTtsAdapterForTests(next: TtsAdapter | null) {
  adapter = next ?? defaultAdapter;
}

export function resetTtsForTests() {
  queue = [];
  speaking = null;
}

export function subscribeCaptions(
  fn: (caption: { text: string; priority: SpeechPriority }) => void,
): () => void {
  captionListeners.add(fn);
  return () => captionListeners.delete(fn);
}

function emitCaption(text: string, priority: SpeechPriority) {
  captionListeners.forEach((fn) => fn({ text, priority }));
}

function pump() {
  if (speaking || queue.length === 0) return;
  const next = queue.shift()!;
  speaking = next;
  emitCaption(next.text, next.priority);

  adapter.speak(next.text, {
    language: next.language,
    rate: next.rate,
    onDone: () => {
      speaking = null;
      pump();
    },
    onError: () => {
      speaking = null;
      pump();
    },
  });
}

export function speak(text: string, opts: SpeakOptions = {}) {
  const trimmed = text.trim();
  if (!trimmed) return;

  const priority: SpeechPriority = opts.priority ?? 'normal';
  const item: QueueItem = {
    text: trimmed,
    priority,
    language: opts.language,
    rate: opts.rate,
  };

  if (priority === 'critical' || opts.interrupt) {
    // Drop any queued items of lower priority and interrupt current speech
    queue = queue.filter((q) => PRIORITY_WEIGHT[q.priority] >= PRIORITY_WEIGHT[priority]);
    if (speaking) {
      speaking = null;
      adapter.stop();
    }
  }

  queue.push(item);
  // Sort descending by priority (stable for equal priorities)
  queue.sort((a, b) => PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority]);
  pump();
}

export function stopSpeech() {
  queue = [];
  speaking = null;
  adapter.stop();
}

