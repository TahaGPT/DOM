# Phase 7: Social (follows & Revs) · everything free

**Owner decisions (2026-12-02):**
- **Social stays small.** Follows and Revs only: no comments, chat, challenges or clubs. More would be more than this app needs.
- **Everything is free for now.** No subscriptions, paywall, Pro/Crew tiers or paid tickets. They are kept below under **Later** as future planning.
- The app's former "Pro" checks all read one switch, `apps/mobile/src/lib/plan.ts` (`EVERYTHING_FREE = true`), so adding paid tiers later is one change. The old free-tier limits became plain abuse guards (migration `20261202000001`): 10 bikes, 10 active hosted rides, 50 live sharers on a ride. The assistant keeps its cap of 5 conversations a month (owner decision) to protect the shared model quota.
- Safety features stay free in any future plan.

## Now
| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F7.1](F7.1-feed-follows.md) | Follows & Revs (feed of followed riders' rides) | Should | F2.5 | 🚧 built, device run pending |
| [F7.5](F7.5-pro-ride-analytics.md) | Ride analytics (GPS-based lean estimate, braking, corners, smoothness, Wrapped): free | Could | F2.5 | 🚧 built (GPS version), device run pending |
| [F7.6](F7.6-route-planner-offline-packs.md) | Route planner & offline packs (no map tiles): free | Could | F5.1 | 🚧 built, device run pending |
| [F7.7](F7.7-family-beacon.md) | Family Beacon: free | Could | F3.5 | 🚧 built, hosted deploy pending |

Suggested order: F7.1 first; F7.5–F7.7 only if time allows. Their specs were written as Pro features; built now, they are free.

## Later (future planning, not being built)
| ID | Feature | Why later |
|---|---|---|
| [F7.3](F7.3-subscriptions-paywall.md) | Subscriptions & paywall (RevenueCat, Pro / Crew) | No time now; everything is free |
| [F7.4](F7.4-paid-ride-ticketing.md) | Paid ride ticketing | Needs payments and Crew |
| [F7.2](F7.2-clubs.md) | Clubs (pages, members, calendar) | Social kept to follows and Revs; the spec depended on Crew |
| (part of F7.1 spec) | Comments, challenges, contact syncing, follow requests | Social kept to follows and Revs |

When paid tiers return, the plan is in [BUSINESS_MODEL.md](../../BUSINESS_MODEL.md). Turning them on means F7.3, then switching `EVERYTHING_FREE` off.

## Exit criteria
- [ ] RG-31 green (follow → feed → Rev)
- [ ] No comment box, no paywall and no "Pro" label anywhere in the app

## Phase test gate
`pnpm verify` green with RG-01 to RG-31.
