# DOM: Testing Guide

Every feature ships with:
1. **Unit tests** for its own logic.
2. **End-to-end (E2E) flow(s)** for its user journey.
3. **A green run of the whole-app regression suite.** Adding a feature must not break anything that already works.

Usability evaluation with real people (D5) is a different activity; see [F8.3](phases/phase-8-evaluation-release/F8.3-d5-evaluation-kit.md).

---

## 1. Test layers

| Layer | Tool | Where | What it covers |
|---|---|---|---|
| Pure-TS package tests (`packages/tokens`, `packages/engine`, `packages/shared`) | **`node:test`**. Node 22 runs TypeScript directly, so no test framework or build step is needed. | `packages/<pkg>/src/**/__tests__/*.test.ts` | Tokens: contrast of every allowed pair in both themes, token shape, typography, Tailwind preset, map style validity. Engine: crash detector, convoy engine, ride stats, lean angle, geo helpers, all run on **recorded fixtures**. Engine target ≥ 95% line coverage (`--experimental-test-coverage`). |
| App unit/component tests | Jest + React Native Testing Library | `apps/mobile/src/features/<f>/__tests__/*.test.tsx` | Hooks, stores, components, screen states (loading/empty/error/offline/success), accessibility props |
| Database tests | pgTAP (`supabase test db`) | `supabase/tests/*.sql` | RLS policies, PostGIS queries, triggers, constraints |
| Edge Function tests | `node:test` on Node ≥ 22.18 (also runs under `deno test`). Handlers are pure with injected dependencies. | `supabase/functions/<fn>/*.test.ts` | Idempotency, validation, provider calls mocked (Twilio, Expo Push, Claude, RevenueCat) |
| E2E | **Maestro** on an Android emulator/device (dev build) + iOS simulator | `apps/mobile/e2e/flows/<area>/*.yaml` | Real user journeys. Each flow is tagged `regression` and `RG-xx`. |
| Accessibility (automated) | axe-core / Lighthouse on the Expo web export; Android Accessibility Scanner | `pnpm a11y:web` | Contrast, labels, roles, focus order |
| Accessibility (manual) | TalkBack, VoiceOver, keyboard on web | Checklist in [F8.2](phases/phase-8-evaluation-release/F8.2-accessibility-audit.md) | |
| Field / device | Real phones on a handlebar mount | Device matrix §6 | GPS accuracy, battery, alert audibility in a helmet, gloves |

## 2. Commands (created in F1.1)

```bash
pnpm test               # all unit tests (engine + app + shared)
pnpm test:engine        # packages/engine only
pnpm test:app           # apps/mobile unit/component tests
pnpm test:db            # supabase test db  (pgTAP, needs `supabase start`)
pnpm test:functions     # node --test supabase/functions/**/*.test.ts
pnpm e2e                # maestro test apps/mobile/e2e/flows
pnpm e2e:regression     # maestro test --include-tags regression apps/mobile/e2e
pnpm a11y:web           # expo export -p web + axe scan of key routes
pnpm lint && pnpm typecheck
pnpm verify             # = lint + typecheck + test + test:db + test:functions + e2e:regression
```

**Status (F1.1, 2026-11-25):** everything above exists. `pnpm verify` currently runs lint, 4 typechecks and **102 unit tests**: app 38, tokens 45, brand 13, engine 4, shared 2. `pnpm test:db` runs 7 pgTAP tests (needs `pnpm exec supabase start`). `pnpm e2e` needs Maestro plus a development build on a device/emulator. `pnpm test:functions` needs Deno and starts being used with the first Edge Function (F1.2).

Generators:
```bash
pnpm --filter @dom/tokens report      # regenerate packages/tokens/CONTRAST.md
pnpm --filter @dom/tokens build:map   # regenerate assets/map/*.json
pnpm --filter @dom/brand-tools build  # regenerate assets/brand/*
pnpm --filter @dom/brand-tools palette   # regenerate packages/tokens/previews/*.png
pnpm --filter @dom/shared gen:types   # regenerate DB types from the local Supabase
```

**Test file naming:** app tests are `src/**/__tests__/*.test.ts(x)` (Jest, jest-expo, Jest 30, RNTL 14, where `render` is **async**: `await render(...)`); package tests are `src/**/__tests__/*.test.ts` (node:test).

CI (GitHub Actions) runs `lint`, `typecheck`, `test`, `test:db` and `test:functions` on every PR. `e2e:regression` runs nightly and before every release.

## 3. Fixtures and simulation (from F1.7 / F8.1)

| Fixture | Location | Used by |
|---|---|---|
| GPS traces: `isb-murree-solo.json`, `city-commute.json`, `stop-and-go.json`, `tunnel-gps-loss.json` ✅ synthetic (regenerate: `pnpm --filter @dom/engine build:fixtures`; real rides via `gpx-to-fixture`) | `packages/engine/fixtures/gps/` | Ride stats, auto-pause, convoy, map-matching |
| Multi-rider convoy traces: `convoy-4-normal.json`, `convoy-rider-falls-behind.json`, `convoy-rider-ahead.json`, `convoy-signal-lost.json`, `convoy-no-route.json` | `packages/engine/fixtures/convoy/` | Convoy engine |
| Sensor traces (50 Hz DeviceMotion + GPS speed): **positives** `drop-on-padding-at-speed.json`, `simulated-lowside.json`; **negatives** `pothole-hit.json`, `speed-bump.json`, `phone-dropped-parked.json`, `phone-handled-at-light.json`, `rough-road-10min.json` | `packages/engine/fixtures/sensors/` | Crash detector |
| Seed data | `supabase/seed.sql`, `supabase/seed_study.sql` | E2E + Study Mode |

**Safety rule for all tests:** `EXPO_PUBLIC_APP_ENV` ≠ `prod` ⇒ the emergency number is replaced by `TEST_EMERGENCY_NUMBER`, and a unit test enforces this (RG-15 checks it too). Never run crash or SOS tests on a prod build.

## 4. Whole-app regression suite

**Run the entire suite after every feature merges** (`pnpm verify`). A feature's E2E flow joins the suite when that feature reaches ✅.

Each row is one Maestro flow (or a small group of flows) tagged `RG-xx`.

| ID | Flow | Covers | Added by | Status |
|---|---|---|---|---|
| RG-01 | Cold start → animated splash → sign-in screen (first launch), no crash | App boot, brand assets | F0.1, F1.1 | ⬜ |
| RG-02 | Component gallery: renders, contrast summary passes, switch to Sun, 2× text, RTL, undo toast (`e2e/flows/design/gallery-themes.yaml`) | Tokens, components | F0.2, F0.3 | ⬜ flow written; run on a device pending |
| RG-03 | Sign up with phone OTP (test number) → onboarding → Home → restart keeps session → sign out → sign in goes straight to Home (`e2e/flows/auth/phone-signup-signin.yaml`) | Auth | F1.2 | ⬜ flow written; same steps verified in Chrome against the local stack; device run pending |
| RG-04 | Onboarding end to end: profile → bike → contact → permission primers → crash opt-in → tutorial | Onboarding | F1.3 | ⬜ |
| RG-05 | Add, edit and set a primary bike; validation error keeps input | Garage | F1.4 | ⬜ |
| RG-06 | Add emergency contact from the phone book and manually; reorder; delete with undo | Contacts | F1.5 | ⬜ |
| RG-07 | Visit all 5 tabs; SOS pill reachable from each; deep link `dom://event/{id}` opens | Navigation | F1.6 | ⬜ |
| RG-08 | Simulation harness: play a GPS trace; position moves on the map | Dev harness | F1.7 | ⬜ flow written (`e2e/flows/sim/replay-trace.yaml`); verified in Chrome; device run pending |
| RG-09 | Start solo ride → simulated trace → auto-pause → resume → stop → summary saved | Recording | F2.1 | ⬜ |
| RG-10 | RideMode HUD shows speed/time/distance; above 10 km/h, a typing screen shows the lockout | HUD | F2.2 | ⬜ |
| RG-11 | Each of the 5 gestures + its button twin; swipe-down Regroup then UNDO | Gestures | F2.3 | ⬜ |
| RG-12 | Double-tap → spoken status (TTS spy); voice "find fuel" (mocked recogniser) | Voice | F2.4 | ⬜ |
| RG-13 | Ride history list → detail → share card generated; discard with undo | Summary/history | F2.5 | ⬜ |
| RG-14 | Simulated crash trace → countdown appears → I'M OK cancels → no actions sent | Crash cancel | F3.1, F3.2 | ⬜ |
| RG-15 | Simulated crash → countdown expires → push + SMS logged → **test number** dialled; status screen lists every action | Crash dispatch | F3.2, F3.4 | ⬜ |
| RG-16 | Manual SOS: hold < 3 s releases harmlessly; hold 3 s dispatches | Manual SOS | F3.3 | ⬜ |
| RG-17 | Live-tracking link opens in a browser and updates; "I'm safe" ends it and the link expires | Live link | F3.5 | ⬜ |
| RG-18 | Second account in the same convoy receives a rider-down alert → Navigate | Rider-down | F3.5 | ⬜ |
| RG-19 | Create-ride wizard → validation → review → publish → "Published ✓" + share sheet | Create ride | F4.1 | ⬜ flows written (`e2e/flows/events/create-ride.yaml`, `edit-and-notify.yaml`); device run pending |
| RG-20 | Discover → event detail → RSVP Going → open share link on a 2nd account → join | Discover/RSVP | F4.2 | ⬜ flows written (`e2e/flows/events/discover-rsvp-share.yaml`, `waitlist.yaml`); checked in Chrome on the local DB; device run pending |
| RG-21 | Lobby: geofence check-in (mocked location) + QR fallback; host assigns Lead/Sweep | Check-in | F4.3 | ⬜ flow written (`e2e/flows/events/lobby-checkin.yaml`); checked in Chrome on the local DB; device run pending |
| RG-22 | Start convoy sharing → pill visible everywhere → stop in one tap → auto-expiry when the ride ends | Convoy sharing | F4.4 | ⬜ flow written (`e2e/flows/convoy/sharing-lifecycle.yaml`); checked in Chrome with a 2nd client on the local backend; device run pending |
| RG-23 | Bot convoy: bot falls behind → alerts to rider + Lead/Sweep; bot ahead → alerts; signal lost ≠ behind; Regroup ping | Convoy engine | F4.5 | ⬜ flow written (`e2e/flows/convoy/gap-alerts.yaml`); engine scenarios pass with bots; device run pending |
| RG-24 | Nearby: each category → list/map → place detail → Call / Navigate intents | Nearby | F5.1, F5.2 | 🚧 flows written (`nearby/categories.yaml`, `nearby/offline.yaml`), device run pending |
| RG-25 | Add community spot → appears as "Community · unverified" → confirm from a 2nd account | Community | F5.3 | 🚧 flow written (`nearby/community-spot.yaml`), device run pending |
| RG-26 | Save parking (airplane mode) → reopen → navigate back | Parking | F5.4 | 🚧 flow written (`parking/save-find.yaml`), device run pending |
| RG-29 | Add oil-change record → reminder recalculated → notification scheduled | Maintenance | F6.3 | 🚧 flow written (`maintenance/oil-change.yaml`), device run pending |
| RG-30 | AI chat: symptom → questions → advice; safety-critical symptom → "stop riding" escalation; AI offline → fallback | AI | F6.4 | 🚧 flow written (`ai/troubleshoot.yaml`), device run pending; needs the deployed function for the AI steps |
| RG-31 | Find a rider → Follow → their ride in the feed → Rev → take it back → Block hides them (no comments: owner decision) | Social | F7.1 | 🚧 flow written (`social/follow-rev.yaml`); device run pending |
| RG-32 | Club page → join → club calendar shows its rides | Clubs | F7.2 | ⬜ |
| RG-33 | Paywall → sandbox purchase → Pro features unlocked; **safety features never gated** before or after | Subscriptions | F7.3 | ⬜ |
| RG-34 | Paid ride → sandbox checkout → ticket issued → check-in with ticket | Ticketing | F7.4 | ⬜ |
| RG-35 | Pro ride summary shows lean angle and braking events | Pro analytics | F7.5 | 🚧 flow written (`analytics/ride-summary.yaml`), device run pending |
| RG-36 | Plan a curvy route with fuel stops → download offline pack → airplane mode → map + POIs still visible | Planner/offline | F7.6 | 🚧 flow written (`planner/plan-download-offline.yaml`), device run pending |
| RG-37 | Start Beacon → WhatsApp buttons send the link → arrival: the family page says "reached safely" and the rider is reminded to tell them on WhatsApp | Beacon | F7.7 | 🚧 flow written (`family/beacon.yaml`: start → WhatsApp buttons → pill on every screen → stop; arrival covered by unit tests); live-site publish + device run pending |
| RG-38 | Study Mode: start session → run a task → log exported as CSV → one-tap reset restores the seed | Study Mode | F8.1 | ⬜ |
| RG-39 | `pnpm a11y:web` on all key routes: 0 critical/serious violations | A11y | F8.2 | 🚧 `pnpm a11y:web` built: 0 critical/serious on 20 routes (390 px and 320 px); manual keyboard + screen-reader passes are for the team |
| RG-40 | Release build smoke: production config, prod emergency numbers present, **test-number guard disabled only in prod** | Release | F8.4 | ⬜ |
| RG-41 | Pre-ride sheet shows the forecast (mocked provider) and suggests rain lock when rain is likely | Weather | F2.6 | ⬜ |
| RG-42 | Help Circle: I've stopped → person → problem → cancel in countdown → send → Seen + reply → I'm moving stops sharing | Help Circle | F3.6 | ⬜ |
| RG-43 | Replayed highway stop → beacon offered → beacon + checklist → stop restores brightness | Beacon | F3.7 | ⬜ |
| RG-44 | Rescue tag: enable → preview → save image → public page shows only chosen fields → revoke → inactive | Rescue tag | F3.8 | ⬜ |
| RG-45 | Group ride with bots: send "Fuel stop" → bot receives → undo retracts | Quick messages | F4.6 | ⬜ flow written (`e2e/flows/convoy/quick-messages.yaml`); transport checked on local Realtime; device run pending |
| RG-46 | Documents: add licence with expiry → airplane mode → Papers → officer view ≤ 10 s | Documents | F6.5 | 🚧 flow written (`documents/wallet.yaml`), device run pending |
| RG-47 | Dues: add token tax + challan → Home card → mark paid → card clears | Dues | F6.6 | 🚧 flow written (`documents/dues.yaml`), device run pending |

> Update the **Status** column here when a flow first goes green (⬜ → ✅). If an existing flow breaks, mark it ⛔ and fix it before closing the feature.

## 5. Definition of Done (applies to every feature)

- [ ] Every item in the feature's **Implementation checklist** is ticked
- [ ] Every **unit test** listed is written and passing; new code has ≥ 80% coverage (engine ≥ 95%)
- [ ] The feature's **E2E flow(s)** exist, are tagged `regression`, and pass on Android and iOS
- [ ] **Whole-app regression** (`pnpm verify`) is green; no flow regressed
- [ ] The **HCI review checklist** ([HCI_GUIDE §9](HCI_GUIDE.md#9-per-screen-hci-review-checklist-copy-into-every-pr-that-adds-or-changes-a-screen)) is ticked for every new or changed screen
- [ ] Copy is in i18n (en + ur); no hard-coded colours
- [ ] The feature file and [PROGRESS.md](PROGRESS.md) are updated to ✅ with the date

## 6. Device test matrix

| Device class | Example | Why |
|---|---|---|
| Low/mid Android | Infinix / Tecno / Redmi (Android 12–14) | Most common among riders in Pakistan; battery and GPS behaviour |
| Flagship Android | Pixel / Samsung S-series | Foreground service and Doze behaviour |
| iPhone (iOS 17+) | iPhone 12+ | Background location, Critical Alerts, no auto-call |

**Field checks** (repeat after Phases 2, 3, 4 and 7):

| Check | Pass condition |
|---|---|
| 30-min ride with the phone mounted and RideMode on | ≤ 8% battery/hour; no thermal throttling |
| GPS track vs reality | Distance within 2% of the odometer |
| Alert audibility | TTS audible inside a full-face helmet at 60 km/h (with earbuds/intercom, and phone speaker only) |
| Gloves | Every RideMode gesture works with winter gloves |
| Rain | Rain lock prevents phantom touches (spray the screen while stationary) |

## 7. Safety-critical test rules

1. **Never trigger real emergency calls or SMS to real emergency services.** All builds other than prod are guarded.
2. Crash-detector changes require the **full fixture suite**: 0 false positives on negative traces, 100% detection on positive traces.
3. Changes to `sos-dispatch` require the idempotency test: calling it twice for the same incident sends nothing twice.
4. Any change to RideMode needs a quick in-helmet audibility recheck before release.

## 8. Usability testing (D5): pointer only

D5 Part B usability sessions are run by the team with real riders. The protocol, task wording rules, metrics, consent and analysis templates are in [F8.3 D5 evaluation kit](phases/phase-8-evaluation-release/F8.3-d5-evaluation-kit.md). Study Mode ([F8.1](phases/phase-8-evaluation-release/F8.1-study-mode.md)) provides the clean state, simulations and timing logs those sessions need.

## Test riders (F1.2)
These numbers are fake and never receive an SMS. Do not add real people's numbers here.

| Phone | Code | Used by |
|---|---|---|
| +92 300 0000001 | 123456 | RG-03 (Maestro), manual testing |
| +92 300 0000002 | 123456 | Second account (convoy and group-ride tests later) |

- **Local stack:** already configured in `supabase/config.jsonc` (`auth.sms.test_otp`). After changing it, run `pnpm exec supabase stop && pnpm exec supabase start`.
- **Hosted project:** Dashboard → Authentication → Providers → Phone → "Test phone numbers": `923000000001=123456,923000000002=123456`.
- **pgTAP tests** insert their own users with `92000000009x` numbers, so they never clash with these.

## Testing the convoy on ONE phone (simulated convoy, dev builds / Expo Go)
Needs the dev rider (sign-in screen → “Continue as test rider”) or a real login; no server, no second phone.
1. Open **Simulation (dev)**, pick **4 bots**. They become your live group (the red LIVE · Group pill appears). Optional: **This phone rides as** a bot, so its commands happen to you (bot 4 = Sweep: the others' gap alerts reach you; bot 2: you hear “You're 1.5 kilometres behind the group”).
2. Open RideMode (Start a ride). The Stats and Convoy panels show the bots; **Convoy** has the quick-message chips (only when the speed is under 5 km/h: make the bot you ride as **Crash**, or start with it stopped).
3. Per bot: **Fall behind / Surge ahead / Go silent / Crash / Regroup**, **Says: fuel stop / police check**, **Pulling over ping / Regroup ping**. Wait about 25 s after a gap opens: one alert is spoken and shown, and the convoy bar marks the rider. A silent bot shows “Signal lost” after 60 s and never “behind”.
4. Anything you send (quick message, Undo, Regroup) shows under **What the bots received from you**.
5. The same by link (Maestro): `dom://dev/bots?n=4&me=4`, `dom://dev/bot/2/fall-behind?m=1500`, `dom://dev/bot/2/say?phrase=fuel_stop&to=lead`, `dom://dev/bot/1/ping?kind=regroup`, `dom://dev/bots/me?n=2`, `dom://dev/reset`.
It does not test: the real channel, notifications, background GPS or the camera. Those need a development build and two phones.

