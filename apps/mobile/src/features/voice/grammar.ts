/**
 * Voice command grammar & synonym matcher (F2.4).
 *
 * Matches English + Roman-Urdu commands into structured intents.
 * Low confidence or unrecognised phrases return `clarify` so failures are never silent.
 */

import { phraseFromSpeech, type PhraseId, type QuickTarget } from '@/features/convoy/quickMessages/phrases';

export type FindSlot = 'fuel' | 'mechanic' | 'tyre' | 'ev' | 'hospital';

export type VoiceIntent =
  | { intent: 'status'; confidence: number }
  | { intent: 'find'; slot: FindSlot; confidence: number }
  | { intent: 'regroup'; confidence: number }
  | { intent: 'im_ok'; confidence: number }
  | { intent: 'quick_msg'; phrase: PhraseId; to: QuickTarget; confidence: number }
  | { intent: 'cancel'; confidence: number }
  | { intent: 'sos'; confidence: number }
  | { intent: 'stop_ride'; confidence: number }
  | { intent: 'confirm_yes'; confidence: number }
  | { intent: 'clarify'; confidence: number; raw: string };

const FILLERS = new Set([
  'please', 'can', 'you', 'hey', 'dom', 'find', 'nearest', 'closest', 'me', 'the', 'a', 'an',
  'zara', 'bhai', 'yaar', 'mujhe', 'batao', 'dhundo', 'karo',
]);

export function normalizePhrase(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripFillers(normalized: string): string {
  return normalized
    .split(' ')
    .filter((w) => w && !FILLERS.has(w))
    .join(' ');
}

const FIND_PATTERNS: { slot: FindSlot; terms: string[] }[] = [
  { slot: 'ev', terms: ['ev', 'charger', 'charging', 'charging station', 'electric charger'] },
  { slot: 'tyre', terms: ['tyre', 'tire', 'puncture', 'puncture wala', 'pancher', 'flat'] },
  { slot: 'mechanic', terms: ['mechanic', 'mistri', 'repair', 'workshop', 'garage'] },
  { slot: 'hospital', terms: ['hospital', 'doctor', 'clinic', 'medical', 'haspatal'] },
  { slot: 'fuel', terms: ['fuel', 'petrol', 'petrol pump', 'pump', 'gas', 'diesel', 'pso', 'shell', 'tel'] },
];

export function parseVoiceCommand(raw: string, sttConfidence = 1): VoiceIntent {
  const norm = normalizePhrase(raw);
  if (!norm || sttConfidence < 0.6) {
    return { intent: 'clarify', confidence: sttConfidence, raw };
  }

  // "tell the group fuel stop" · "tell lead police check" · "group ko batao chai break": checked first, because the
  // phrase itself may contain words that mean something else on their own (fuel → find, i'm ok → im_ok)
  const tell = /^(?:tell|message|send|inform|say to)\s+(?:the\s+)?(group|everyone|everybody|all|lead|leader|lead rider)\s+(.+)$/.exec(norm)
    ?? /^(group|sab|sabko|lead|leader)\s+ko\s+(?:batao|bolo|kaho|bata do)\s+(.+)$/.exec(norm);
  if (tell) {
    const to: QuickTarget = /^lead/.test(tell[1]!) ? 'lead' : 'all';
    const phrase = phraseFromSpeech(tell[2]!);
    return phrase ? { intent: 'quick_msg', phrase, to, confidence: 0.9 } : { intent: 'clarify', confidence: 0.3, raw };
  }

  const stripped = stripFillers(norm);
  const text = stripped || norm;

  // Confirmation ("yes, send", "yes", "confirm", "haan")
  if (/\b(yes send|yes|confirm|haan|han|bhejo|bilkul)\b/.test(norm)) {
    return { intent: 'confirm_yes', confidence: 0.95 };
  }

  // SOS (check before generic help)
  if (/\b(sos|emergency|help me|madad|bachao)\b/.test(norm)) {
    return { intent: 'sos', confidence: 0.95 };
  }

  // I'm OK
  if (/\b(i'm ok|im ok|i am ok|all good|theek hoon|theek hun|ok hoon)\b/.test(norm)) {
    return { intent: 'im_ok', confidence: 0.95 };
  }

  // Stop ride
  if (/\b(stop ride|end ride|finish ride|ride band|band karo)\b/.test(norm)) {
    return { intent: 'stop_ride', confidence: 0.9 };
  }

  // Cancel
  if (/\b(cancel|never mind|nevermind|choro|nahi)\b/.test(norm)) {
    return { intent: 'cancel', confidence: 0.9 };
  }

  // Regroup
  if (/\b(regroup|pull over|pulling over|wait up|ruk raha|ruko)\b/.test(norm)) {
    return { intent: 'regroup', confidence: 0.9 };
  }

  // Status
  if (/\b(status|speed|distance|kitni speed|kya haal|haal)\b/.test(norm)) {
    return { intent: 'status', confidence: 0.9 };
  }

  // Find {fuel|petrol|mechanic|tyre|ev|hospital}
  for (const { slot, terms } of FIND_PATTERNS) {
    for (const term of terms) {
      if (text === term || norm.includes(term)) {
        return { intent: 'find', slot, confidence: 0.9 };
      }
    }
  }

  return { intent: 'clarify', confidence: 0, raw };
}

