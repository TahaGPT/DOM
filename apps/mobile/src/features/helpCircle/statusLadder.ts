/**
 * Status ladder for Help Circle recipients (F3.6).
 * - Monotonic: once a step is reached, it never moves back.
 * - Each step records a timestamp when first reached.
 */

export type RecipientStatus = 'sending' | 'sent' | 'delivered' | 'seen' | 'replied' | 'failed';

export const STATUS_ORDER: RecipientStatus[] = [
  'sending',
  'sent',
  'delivered',
  'seen',
  'replied',
];

export type StatusStep = {
  status: RecipientStatus;
  reachedAt: number; // ms since epoch
};

export type StatusLadder = {
  current: RecipientStatus;
  steps: Partial<Record<RecipientStatus, number>>; // status → timestamp
  failed: boolean;
};

/** Returns true if `next` is strictly further along the ladder than `current`. */
export function isMonotonicAdvance(current: RecipientStatus, next: RecipientStatus): boolean {
  if (next === 'failed') return true;
  const ci = STATUS_ORDER.indexOf(current);
  const ni = STATUS_ORDER.indexOf(next);
  return ni > ci;
}

/** Apply an update to the ladder; monotonic — never go backwards. */
export function applyStatusUpdate(
  ladder: StatusLadder,
  next: RecipientStatus,
  nowMs: number = Date.now(),
): StatusLadder {
  if (next === 'failed') {
    // Only mark failed if still in 'sending'
    if (ladder.current !== 'sending') return ladder;
    return { ...ladder, current: 'failed', failed: true };
  }
  if (!isMonotonicAdvance(ladder.current, next)) return ladder;
  return {
    current: next,
    failed: false,
    steps: { ...ladder.steps, [next]: ladder.steps[next] ?? nowMs },
  };
}

/** Create an initial ladder entry. */
export function initialLadder(): StatusLadder {
  return {
    current: 'sending',
    steps: { sending: Date.now() },
    failed: false,
  };
}

/** Human-readable label for a status. */
export function statusLabel(status: RecipientStatus, seenAt?: number): string {
  switch (status) {
    case 'sending':   return 'Sending…';
    case 'sent':      return 'Sent';
    case 'delivered': return 'Delivered';
    case 'seen':
      if (seenAt) {
        const d = new Date(seenAt);
        return `Seen ${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
      }
      return 'Seen';
    case 'replied':   return 'Replied';
    case 'failed':    return 'Failed';
  }
}

