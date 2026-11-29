/**
 * Status ladder for Help Circle recipients (F3.6).
 * - Monotonic: once a step is reached, it never moves back.
 * - Each step records a timestamp when first reached.
 */
import type { TFunction } from 'i18next';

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
/** Localised label for a recipient's status (i18n keys helpCircle.status.*). `t` is optional for non-UI callers. */
export function statusLabel(
  status: RecipientStatus,
  seenAt?: number,
  t?: TFunction,
): string {
  const time = seenAt
    ? `${new Date(seenAt).getHours().toString().padStart(2, '0')}:${new Date(seenAt).getMinutes().toString().padStart(2, '0')}`
    : null;
  const en: Record<RecipientStatus, string> = {
    sending: 'Sending…',
    sent: 'Sent',
    delivered: 'Delivered',
    seen: time ? `Seen ${time}` : 'Seen',
    replied: 'Replied',
    failed: 'Failed',
  };
  if (!t) return en[status];
  if (status === 'seen' && time) return t('helpCircle.status.seenAt', { time });
  return t(`helpCircle.status.${status}`);
}

