# Phase 7: Social & Monetisation (DOM Pro / DOM Crew)

**Goal:**
- The **community layer**: following riders, a feed of rides with "Revs" and comments, and club pages.
- The **business model** from [BUSINESS_MODEL.md](../../BUSINESS_MODEL.md): subscriptions (Pro for riders, Crew for clubs), paid ride ticketing, and the Pro features (advanced analytics, route planner with offline packs, Family Beacon).

**Hard rule for this phase:** no safety feature may be gated. Every paywall change must keep RG-33's "safety never gated" assertions green.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F7.1](F7.1-feed-follows.md) | Feed, follows, Revs & comments | Should | F2.5 | ⬜ |
| [F7.2](F7.2-clubs.md) | Clubs (pages, members, calendar) | Should | F4.1, F7.3 | ⬜ |
| [F7.3](F7.3-subscriptions-paywall.md) | Subscriptions & paywall (RevenueCat, entitlements) | Must | F1.2 | ⬜ |
| [F7.4](F7.4-paid-ride-ticketing.md) | Paid ride ticketing (Crew) | Could | F4.2, F7.3 | ⬜ |
| [F7.5](F7.5-pro-ride-analytics.md) | Pro ride analytics (lean angle, braking, corners, Wrapped) | Should | F2.5, F7.3 | ⬜ |
| [F7.6](F7.6-route-planner-offline-packs.md) | Route planner & offline packs (Pro) | Should | F5.1, F7.3 | ⬜ |
| [F7.7](F7.7-family-beacon.md) | Family Beacon (Pro) | Should | F3.5, F7.3 | ⬜ |

Suggested order: F7.3 → F7.1 → F7.5 → F7.7 → F7.6 → F7.2 → F7.4.

## Exit criteria
- [ ] A sandbox purchase unlocks Pro on both platforms; Restore works; cancel instructions are linked
- [ ] RG-33 proves crash, SOS, gap alerts, hazards and nearest hospital work identically for Free users
- [ ] Ticketed ride: sandbox payment → ticket → check-in
- [ ] RG-31 … RG-37 are green

## Phase test gate
`pnpm verify` green with RG-01 to RG-37.
