/**
 * Optimistic Revs (F7.1). The card changes at once (feedback in under a second); the server then confirms the true state and
 * count, or the change is undone if the call fails. Pure logic, so it is tested without a screen.
 */
import type { RideCard } from './types';

export type RevState = Pick<RideCard, 'revved' | 'revCount'>;

/** What the card shows the moment you tap. */
export function optimisticRev(s: RevState): RevState {
  return s.revved ? { revved: false, revCount: Math.max(0, s.revCount - 1) } : { revved: true, revCount: s.revCount + 1 };
}

/**
 * Tap handler: `apply` updates the card state, `send` calls the server. On success the server's answer wins; on failure the
 * previous state comes back and `onFail` is told (so the screen can say so in words).
 */
export async function toggleRev(
  before: RevState,
  apply: (s: RevState) => void,
  send: (on: boolean) => Promise<{ revved: boolean; count: number }>,
  onFail: () => void,
): Promise<void> {
  const next = optimisticRev(before);
  apply(next);
  try {
    const r = await send(next.revved);
    apply({ revved: r.revved, revCount: r.count });
  } catch {
    apply(before);
    onFail();
  }
}
