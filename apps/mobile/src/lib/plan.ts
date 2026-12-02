/**
 * Owner decision (2026-12-02): everything in DOM is free for now. Subscriptions (Pro / Crew) are future planning
 * (docs/phases/phase-7-social-monetisation/README.md, "Later"). Every former "Pro" check reads this one switch, so adding
 * paid tiers later is a single change here. Safety features stay free in any future plan.
 */
export const EVERYTHING_FREE = true;

/** Whether the rider may use a feature that the original plan reserved for Pro. Always true while everything is free. */
export function hasPro(): boolean {
  return EVERYTHING_FREE;
}

/** Abuse guards (not paywalls). Mirrored by the database (migration 20261202000001). */
export const MAX_BIKES = 10;
