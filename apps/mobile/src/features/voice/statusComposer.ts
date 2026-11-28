/**
 * Spoken status composer (F2.4).
 *
 * HCI: Working memory ~4 chunks, most important first (Week 2).
 * Targets ≤ 6 s of speech (~18 words max) by dropping lower-priority chunks when needed:
 *   1. Speed (always)
 *   2. Convoy position (if in group)
 *   3. Next alert-worthy item (hazard / low fuel)
 *   4. Ride distance (dropped if word budget exceeded)
 */

export type StatusComposerInput = {
  speedKmh: number;
  distanceKm: number;
  mode: 'solo' | 'group';
  /** Positive = group ahead of you (m); negative = behind you (m); 0 = with group. */
  groupGapM?: number | null;
  hazardAhead?: boolean;
  lowFuel?: boolean;
  weatherAlert?: string | null;
  language?: 'en' | 'ur';
};

const MAX_WORDS = 18;

function wordCount(s: string): number {
  return s.trim().split(/\s+/).filter(Boolean).length;
}

function formatGapEn(gapM: number): string {
  const abs = Math.abs(gapM);
  if (abs < 100) return 'With the group.';
  const dist = abs >= 1000 ? `${(abs / 1000).toFixed(1)} kilometres` : `${Math.round(abs)} metres`;
  return gapM > 0 ? `Group ${dist} ahead.` : `Group ${dist} behind.`;
}

function formatGapUr(gapM: number): string {
  const abs = Math.abs(gapM);
  if (abs < 100) return 'گروپ کے ساتھ ہیں۔';
  const dist = abs >= 1000 ? `${(abs / 1000).toFixed(1)} کلومیٹر` : `${Math.round(abs)} میٹر`;
  return gapM > 0 ? `گروپ ${dist} آگے ہے۔` : `گروپ ${dist} پیچھے ہے۔`;
}

export function composeSpokenStatus(input: StatusComposerInput): string {
  const lang = input.language ?? 'en';
  const speed = Math.round(input.speedKmh);
  const dist = input.distanceKm.toFixed(1);

  const chunks: string[] = [];

  if (lang === 'ur') {
    chunks.push(`رفتار ${speed} کلومیٹر فی گھنٹہ۔`);
    if (input.mode === 'group' && input.groupGapM != null) {
      chunks.push(formatGapUr(input.groupGapM));
    }
    if (input.hazardAhead) {
      chunks.push('آگے خطرہ ہے۔');
    } else if (input.lowFuel) {
      chunks.push('ایندھن کم ہے۔');
    } else if (input.weatherAlert) {
      chunks.push(input.weatherAlert);
    }
    const distChunk = `فاصلہ ${dist} کلومیٹر۔`;
    const currentWords = wordCount(chunks.join(' '));
    if (currentWords + wordCount(distChunk) <= MAX_WORDS) {
      chunks.push(distChunk);
    }
    return chunks.join(' ');
  }

  chunks.push(`${speed} kilometres an hour.`);
  if (input.mode === 'group' && input.groupGapM != null) {
    chunks.push(formatGapEn(input.groupGapM));
  }
  if (input.hazardAhead) {
    chunks.push('Hazard ahead.');
  } else if (input.lowFuel) {
    chunks.push('Low fuel.');
  } else if (input.weatherAlert) {
    chunks.push(input.weatherAlert);
  }

  const distChunk = `Distance ${dist} kilometres.`;
  if (wordCount(chunks.join(' ')) + wordCount(distChunk) <= MAX_WORDS) {
    chunks.push(distChunk);
  }

  return chunks.join(' ');
}

