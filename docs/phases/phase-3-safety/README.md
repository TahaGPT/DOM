# Phase 3: Safety (crash detection, SOS, auto-dial)

**Goal:** when a rider crashes or presses SOS, the right people find out fast:
- **group riders** (push),
- **emergency contacts** (SMS with a live-location link),
- **emergency services** (Android auto-dials 1122, or 130 on motorways; iOS shows a one-tap call).

The rider gets a **30-second chance to cancel** false alarms. Every action taken is shown honestly on a status screen.

**Why now:** this is DOM's most important promise. It sits on top of ride recording (speed) and RideMode (HUD and alert layer), and it must be solid before group rides multiply the number of people relying on it.

### Safety rules for this phase (read before coding)
1. **Never say emergency services or a hospital were notified** unless a real integration confirms it. DOM says "Call placed to 1122 at 14:32", not "Ambulance on the way".
2. **Non-production builds always dial the TEST number** (F1.1 env guard). Every safety test runs on dev or study builds.
3. **The SOS path never waits on the offline queue.** It tries the network immediately, then falls back to the native SMS composer and the dialer.
4. **Crash-detector changes need the full fixture suite:** 0 false positives on negative traces, 100% detection on positive traces.
5. **Safety features are free**, and no paywall may ever appear in these flows.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F3.1](F3.1-crash-detection-engine.md) | Crash detection engine (state machine + fixtures) | Must | F2.1, F1.7 | ⬜ |
| [F3.2](F3.2-crash-countdown-sos-dispatch.md) | Crash countdown & SOS dispatch (push + SMS + status screen) | Must | F3.1, F1.5, F2.2 | ⬜ |
| [F3.3](F3.3-manual-sos.md) | Manual SOS (hold-to-send + help menu) | Must | F3.2 | ⬜ |
| [F3.4](F3.4-emergency-auto-dial.md) | Emergency auto-dial (Android) & call fallback (iOS) | Must | F3.2 | ⬜ |
| [F3.5](F3.5-live-tracking-rider-down-alerts.md) | Live-tracking link & rider-down alerts | Must | F3.2 | ⬜ |
| [F3.6](F3.6-help-circle.md) | Help Circle: "I've stopped" to trusted people + open-now help | Must | F1.5, F3.3, F3.5, F5.2 | ⬜ |
| [F3.7](F3.7-roadside-beacon.md) | Roadside beacon & get-safe checklist | Should | F2.1, F3.6 | ⬜ |
| [F3.8](F3.8-rescue-tag.md) | Rescue tag (QR sticker & lock-screen card) | Should | F1.5, F3.5 | ⬜ |

## Exit criteria
- [ ] Crash fixtures: 0 false positives (negatives) and 100% detection (positives)
- [ ] J5 (cancel a false alarm ≤ 3 s) and J6 (full dispatch) work end to end on Android and iOS dev builds
- [ ] SMS delivered with a working live link; the link expires after "I'm safe" or 2 h
- [ ] The SOS status screen shows every action with its real delivery status
- [ ] RG-14 … RG-18 and RG-42 … RG-44 are green

## Phase test gate
`pnpm verify` green with RG-01 to RG-18 and RG-42 to RG-44. Plus a **safety review**: two teammates walk through the safety rules above and sign off in the PR.
