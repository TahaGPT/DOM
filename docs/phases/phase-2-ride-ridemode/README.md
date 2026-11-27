# Phase 2: Ride Recording & RideMode

**Goal:**
- A rider can record a ride (the Strava-style part) with the screen off.
- While moving, they use **RideMode**: a glanceable HUD with five glove-friendly gestures, spoken status and voice commands, and a speed lockout that blocks typing.
- After the ride they get a summary, history and a share card.

**Why now:** RideMode is the screen that crash detection (Phase 3), convoy alerts (Phase 4) and quick-find (Phase 5) plug into. Its interaction model must be stable first.

**Key HCI idea:** while moving, the rider's attention belongs to the road. DOM is audio-first and gesture-second. Every gesture has a visible hint, a button alternative, a spoken confirmation, and undo where needed (Week 3 L2, Lecture 04).

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F2.1](F2.1-ride-recording.md) | Ride recording (GPS, background, auto-pause, stats) | Must | F1.4, F1.7 | ⬜ |
| [F2.2](F2.2-ridemode-hud.md) | RideMode HUD (glanceable layout, Sun mode, speed lockout, rain lock) | Must | F2.1, F0.3 | ⬜ |
| [F2.3](F2.3-ridemode-gestures.md) | RideMode gestures (5-gesture vocabulary + tutorial) | Must | F2.2 | ⬜ |
| [F2.4](F2.4-voice-status-commands.md) | Voice: spoken status & commands | Must | F2.2 | ⬜ |
| [F2.5](F2.5-ride-summary-history-share.md) | Ride summary, history & share card | Must | F2.1 | ⬜ |
| [F2.6](F2.6-weather-check.md) | Weather check (pre-ride sheet, event forecast) | Could | F2.1 | ⬜ |

## Exit criteria
- [ ] A 30-min real ride is recorded with the screen off: distance within 2% of the odometer, ≤ 8% battery/hour
- [ ] All 5 gestures work with winter gloves; zero accidental Regroup sends in a 20-min simulated ride
- [ ] Spoken status is audible inside a helmet at 60 km/h (with earbuds/intercom)
- [ ] RG-09 … RG-13 and RG-41 are green

## Phase test gate
`pnpm verify` green with RG-01 to RG-13 (plus RG-41 once F2.6 lands).
