# Phase 4: Group Rides & Live Convoy

**Goal:** the Luma-style part and the **"never lose a rider"** promise.
- Organisers create beautiful ride events.
- Friends RSVP from a WhatsApp link.
- Everyone checks in at the meeting point; Lead and Sweep are assigned.
- During the ride, an opt-in **live convoy** tells a rider who **falls behind** or **races ahead**, tells Lead/Sweep, and lets anyone send a one-swipe **Regroup**.

**Why now:** this is DOM's main differentiator. It needs RideMode (Phase 2) for display and Safety (Phase 3) for rider-down alerts within the convoy.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F4.1](F4.1-create-manage-rides.md) | Create & manage group rides (wizard, route, updates) | Must | F1.6, F0.3 | 🚧 |
| [F4.2](F4.2-discover-rsvp-share.md) | Discover, RSVP & share (WhatsApp deep links, calendar) | Must | F4.1 | 🚧 |
| [F4.3](F4.3-checkin-ride-roles.md) | Check-in & ride roles (geofence/QR, Lead/Sweep) | Must | F4.2 | 🚧 |
| [F4.4](F4.4-live-convoy-sharing.md) | Live convoy sharing (consent, indicator, auto-expiry) | Must | F4.3, F2.1 | 🚧 |
| [F4.5](F4.5-convoy-engine-gap-alerts.md) | Convoy engine, gap alerts & regroup | Must | F4.4, F2.2, F2.4 | 🚧 |
| [F4.6](F4.6-quick-messages.md) | Quick messages (preset rider-to-rider, voice while moving) | Could | F4.4, F2.3, F2.4 | 🚧 |

## Exit criteria
- [ ] J3: create ≤ 90 s (R6), join from a link ≤ 30 s (R7), measured with a teammate who didn't build it
- [ ] J4: bot falls behind → rider + Lead/Sweep alerted by audio; signal-lost is never reported as "behind"
- [ ] Sharing state is always visible and stops automatically when the ride ends (R4)
- [ ] Field test: a 4-rider real convoy (teammates) completes a short loop with gap alerts verified
- [ ] RG-19 … RG-23 and RG-45 are green

## Phase test gate
`pnpm verify` green with RG-01 to RG-23 (plus RG-45 once F4.6 lands).
