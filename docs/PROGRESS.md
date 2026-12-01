# DOM: Progress Tracker (master checklist)

_Last updated: 2026-11-24_

This is the **single source of truth** for what's done, what's in progress and what's left. Each feature's own file has the detailed checklists: implementation, unit tests, E2E, and whole-app regression.

### How to update this file
1. **Starting a feature:**
   - Move its line from **⬜ To do** to **🚧 In progress**.
   - Set the header `Status` in its feature file to `🚧 In progress`.
   - Update the phase table below.
2. **While working:** tick items inside the feature file. You don't need to touch this file.
3. **Finishing a feature:** only when *all four* of its checklists are ticked (implementation · unit tests · E2E · whole-app regression):
   - Move its line to **✅ Done** with the date.
   - Change `- [ ]` to `- [x]`.
   - Update the phase table.
   - Add a line to the change log.
4. **Blocked:** keep the line where it is, prefix it with ⛔, and write the reason.

**Legend:** ⬜ To do · 🚧 In progress · ✅ Done · ⛔ Blocked

---

## Summary by phase

| Phase | Features | ✅ Done | 🚧 In progress | ⬜ To do | Phase status |
|---|---|---|---|---|---|
| 0 — Brand & Design System | 3 | 0 | 3 | 0 | 🚧 |
| 1 — Foundation | 7 | 0 | 7 | 0 | 🚧 |
| 2 — Ride & RideMode | 6 | 0 | 6 | 0 | 🚧 |
| 3 — Safety | 8 | 0 | 8 | 0 | 🚧 |
| 4 — Group Rides & Convoy | 6 | 0 | 6 | 0 | 🚧 |
| 5 — Nearby & Parking *(D4 cut line)* | 4 | 0 | 0 | 4 | ⬜ |
| 6 — Hazards, Maintenance & AI | 6 | 0 | 0 | 6 | ⬜ |
| 7 — Social & Monetisation | 7 | 0 | 0 | 7 | ⬜ |
| 8 — Evaluation & Release | 4 | 0 | 0 | 4 | ⬜ |
| **Total** | **51** | **0** | **30** | **21** | |

Regression suite: **0 / 47** flows green (see [TESTING.md §4](TESTING.md#4-whole-app-regression-suite)).

---

## ✅ Done

- [x] **P0.1** Research: RideMate system design, CS3014 lecture slides (Weeks 1–3, Lecture 04, Week 6, Prototype), heuristic evaluation decks, user-testing supplements, D5 brief, journey-map template — *2026-11-24*
- [x] **P0.2** Product & build plan agreed: stack (Expo + Supabase + MapLibre), feature set, safety rules, business model, HCI mapping — *2026-11-24*
- [x] **P0.3** Implementation docs written: README, overview, architecture, HCI guide, testing guide, business model, 9 phase READMEs, 44 feature files, template — *2026-11-24*

## 🚧 In progress

> **Status check 2026-11-29 (code review of PRs #1–#12, [REVIEW_2026-11-29.md](REVIEW_2026-11-29.md)).**
> - **Verified green locally on all features:** `pnpm verify`, `pnpm test:db` (121 checks), `pnpm test:functions` (42) and `pnpm bundle:check:prod`.
> - **Already done on the hosted project:** migrations up to `20261129000005` and all 7 functions. Older "Open: hosted push / `supabase test db`" notes below are **done**.
> - **Review fixes on the hosted project ✅ (2026-11-29):** migration `20261129120000_review_fixes.sql` applied; `sos-dispatch`, `help-dispatch`, `live-track`, `rescue-notify`, `contact-test-sms` and `delete-account` redeployed.
>   - Checked from outside: public functions reachable, unauthenticated calls 401, forged SMS callbacks 403, `claim_incident` not exposed to anon.
> - **Not yet on the hosted project:**
>   - ~~the live page~~ ✅ deployed 2026-11-29 at https://dom.activelang72.workers.dev; `LIVE_BASE_URL` set on the backend (each developer still adds `EXPO_PUBLIC_LIVE_BASE_URL` to `.env.local`);
>   - an SMS provider (see `docs/DEPLOY_LIVE.md` § SMS providers).
> - **Nothing below is ✅ yet.** Every feature still needs its device run (0 of 47 regression flows have run on a phone), and the native features also need an EAS development build.

- [ ] 🚧 [F0.1 Brand assets](phases/phase-0-brand-design-system/F0.1-brand-assets.md) — RG-01
  - **Part A (asset production) ✅ 2026-11-24:** 23 assets + pipeline + 13/13 asset tests + brand sheet. Brand orange measured as **#FC6B05**.
  - **Part B ✅ 2026-11-25:** assets in `app.config.ts` (in F1.1) + AnimatedSplash (wheel-arc rev, < 1 s, Reduce Motion, 4 tests). Open: RG-01 on a device; notification icon with F1.6.
- [ ] 🚧 [F0.2 Design tokens & theme](phases/phase-0-brand-design-system/F0.2-design-tokens-theme.md) — RG-02
  - **Part A (`@dom/tokens` package) ✅ 2026-11-24:** dark + Sun themes, 47 allowed colour pairs contrast-tested in both themes (0 failing), Tailwind/NativeWind preset, MapLibre styles, generated CONTRAST.md + palette previews. 45/45 tests.
  - **Part B ✅ 2026-11-27:** ThemeProvider (dark / Sun / auto, persisted), real fonts (Inter, Barlow Condensed, Michroma, Noto Nastaliq Urdu), NativeWind preset, hex lint rule. Open: RG-02 on a device.

- [ ] 🚧 [F1.1 Project setup & tooling](phases/phase-1-foundation/F1.1-project-setup-tooling.md) — RG-01
  - **Built and verified locally 2026-11-25:** pnpm/Turborepo workspace, Expo SDK 58 app (Router, NativeWind on tokens, i18n en/ur, offline queue, emergency-number guard, privacy-filtered Sentry/PostHog), Supabase local + 2 migrations, CI. `pnpm verify` = lint + typecheck + 102 unit tests ✅ · pgTAP 7/7 ✅ · Android + web Metro bundles ✅ · web build boots in Chrome ✅.
  - **Open:** EAS development build, RG-01 on a device, a second teammate repeats setup. *(Hosted Supabase linked + verified ✅ 2026-11-27; first CI run green ✅.)*
  - Also completed the F0.1/F0.2 Part B items that depended on it: brand assets in `app.config.ts`, NativeWind token preset, hex-literal lint rule.

- [ ] 🚧 [F0.3 Component library & gallery](phases/phase-0-brand-design-system/F0.3-component-library.md) — RG-02
  - **Built 2026-11-27:** 25+ components (buttons, hold/SOS, chips, status pills, text fields, segmented control, switch, sheet, dialog, toasts with undo, skeleton/empty/error/offline, HUD numbers, icons, haptic signatures) + dev Component Gallery. 43 new tests (89 app total). Real screenshots in dark and Sun. Open: RG-02 on a device, 2×/RTL phone check, team review.

- [ ] 🚧 [F1.7 Simulation harness](phases/phase-1-foundation/F1.7-dev-simulation-harness.md) — RG-08
  - **Built 2026-11-27:** GPS/motion hub (every feature reads sensors through it), replay 1–20×, 7 synthetic fixtures, GPX tool, bot convoy with commands, dev menu, `dom://dev/*` links, SIMULATION badge, lint rule, production-strip check (passing). Open: bots on a second device (F4.4), real recorded fixtures, RG-08 on a device.
- [ ] 🚧 [F1.2 Authentication](phases/phase-1-foundation/F1.2-authentication.md) — RG-03 · code + tests done; migration + `delete-account` live on the hosted project; phone provider, Google/Apple (dashboard) and device run pending
  - **Review 2026-11-29:** no code issues. Still open: Phone provider + test numbers + redirect URLs in the dashboard, Google/Apple, RG-03 on a device.
- [ ] 🚧 [F1.6 Navigation shell & SOS pill](phases/phase-1-foundation/F1.6-navigation-shell-sos-pill.md) — RG-07
  - **Built 2026-11-28:** 5-tab shell (custom blurred TabBar), global SosPill in Header (→ /sos/manual, never dispatches), deep link resolver (dom:// + https://dom.app universal links), push token registration with dedup, Android notification channels (default/ride_alerts/sos_critical), foreground notification handler + tap routing, deferred link queue, DevGesture (dev only). DB migration: `push_tokens` table + RLS + `delete_user_data` (applied to hosted Supabase ✅). Universal link stubs (AASA + assetlinks.json). 172/172 tests (14 new). PR #1 merged ✅. Open: RG-07 on a device; Android fingerprint in assetlinks.json (needs EAS build).
  - **Review 2026-11-29:** `dom://l/…` links now open the configured live page (no made-up domain). Still open: RG-07 on a device, assetlinks fingerprint (EAS build).
- [ ] 🚧 [F1.3 Onboarding & permission primers](phases/phase-1-foundation/F1.3-onboarding-permissions.md) — RG-04
  - **Built 2026-11-28:** 8-step onboarding flow (`welcome`, `profile`, `bike`, `contacts`, `permissions/[kind]`, `crash`, `tutorial`, `ready`) with kv resume-from-step persistence, `permissions.ts` (`locationForeground`, `locationBackground`, `motion`, `notifications`, `callPhone`, `contacts`), Android-only auto-dial opt-in (default OFF), `user_safety_settings` migration + pgTAP test, Home "Finish setup" card reading permissions + contacts, and E2E flows (`RG-04`, `denied-permissions`). 180/180 tests (8 new). Open: hosted `user_safety_settings` migration push, RG-04 on device, J1 ≤ 3 min timing.
  - **Review 2026-11-29:** fixed **contacts and bike never reaching the server** (a crash after onboarding alerted nobody); the offline SOS contact cache is now filled at once. Still open: RG-04 on a device, J1 ≤ 3 min timing.
- [ ] 🚧 [F1.4 Profile & garage](phases/phase-1-foundation/F1.4-profile-garage.md) — RG-05
  - **Built 2026-11-28:** `bikes` migration (`20261128000003_bikes.sql`) with Pro-gate trigger + RLS + `0005_bikes_rls.sql`, storage buckets `avatars/` + `bikes/`, 47-model PK catalogue (`catalogue.ts`), `useBikes`, `useActiveBike`, `BikeForm` (progressive disclosure, autocomplete, blur validation), `ProfileEdit` (avatar upload), screens (`/you`, `/you/profile`, `/garage`, `/garage/new`, `/garage/[id]`), `en`+`ur` i18n, 32 new unit tests (212/212 total), E2E `RG-05`. Open: hosted migration push, `supabase test db`, RG-05 on device.
  - **Review 2026-11-29:** fixed profile columns that didn't exist (`bio`, `units`, `is_public`, `avatar_path`), avatar upload crashing on SDK 58, photos left behind after account deletion, bike-limit trigger `search_path`, year cap 2027. Still open: RG-05 flow (not written) + device run.
- [ ] 🚧 [F1.5 Emergency contacts](phases/phase-1-foundation/F1.5-emergency-contacts.md) — RG-06
  - **Built 2026-11-28:** `emergency_contacts` + `test_messages` migration (`20261128000004_emergency_contacts.sql`) with max-5 trigger, `help_circle`, owner-only RLS + `0006_contacts_rls.sql`, `contact-test-sms` Edge Function (3/day limit, Twilio + status callback, 4 tests), `normalize.ts` (PK + international E.164), encrypted `cache.ts` (`authStorage`), `ContactsList` (up/down reorder, SMS + Help Circle toggles, 5 s Undo + focus management), `SmsPreview`, `ContactPicker`, `/settings/contacts` screens, `en`+`ur` i18n, unit tests + `RG-06`.
  - **Review 2026-11-29:** SMS preview showed `[object Object]`; test SMS uses the shared honest sender; delivery callbacks now signature-checked (function redeploy needed). Still open: RG-06 flow (not written) + device run, SMS provider account.
- [ ] 🚧 [F2.1 Ride recording](phases/phase-2-ride-ridemode/F2.1-ride-recording.md) — RG-09
  - **Built 2026-11-28:** `@dom/engine` ride modules (`filter`, `autoPause`, `stats`, `polyline`), 13 new tests incl. `isb-murree-solo.json` ≤ 2% check), `rideStore` + SQLite/memory `rideStorage` with crash recovery, `locationTask` (`expo-task-manager` + `expo-location` foreground service), `RideLocationBridge` (`locationHub` + `expo-battery` < 15% warning), `PreRideSheet`, `/ride/pre-ride`, `/ride/recording` stub, `RIDE` tab recovery dialog, `activities` migration (`20261128000005_activities.sql`) + privacy trim + `0007_activities_rls.sql`, `en`+`ur` i18n, `rideStore.test.ts` (10 tests), E2E stub `RG-09`. Open: hosted `activities` migration push, `supabase test db`, RG-09 on device.
  - **Review 2026-11-29:** one GPS source per ride (real fixes were mixed into simulated replays); the background GPS task now also feeds crash detection with the screen off. Still open: RG-09 flow (not written), field test that motion sensors keep running with the screen off.
- [ ] 🚧 [F2.2 RideMode HUD](phases/phase-2-ride-ridemode/F2.2-ridemode-hud.md) — RG-10
  - **Built 2026-11-28:** `/ride/ridemode` HUD (`RideModeHud` + `expo-keep-awake`), `HudStats` (140pt speed + 1 Hz throttle + single a11y summary), `StatusStrip` (REC, GPS colour+icon+label, battery, SIM badge, long-press Sun mode toggle), `ConvoyBar` (solo chip + group view model with caution icon+text), `AlertLayer` (`AlertProvider` + priority queue + TTL auto-dismiss), `HintChips` (5s auto-fade), `StopHold` (1s `HoldButton`), `lockout.tsx` (`useSpeedLockout` 10/5 km/h 3s hysteresis + `LockoutGuard`), `rainLock` (`pointerEvents="box-none"`/`none`), `en`+`ur` i18n, 6 unit test suites (19 new tests, 252/252 total), E2E stub `RG-10`. Open: MapLibre map panel (F2.5), gesture detector (F2.3), voice chip (F2.4), RG-10 on device.
  - **Review 2026-11-29:** RideMode SOS now sends the rider's name and current language. Still open: map panel (MapLibre, needs EAS build), RG-10 flow (not written).
- [ ] 🚧 [F2.3 RideMode gestures](phases/phase-2-ride-ridemode/F2.3-ridemode-gestures.md) — RG-11
  - **Built 2026-11-29:** `gestures/thresholds.ts` (40%/800 px/s standard, 35%/600 px/s gloves, 30° off-axis, 24 dp edge guard), `gestures/actions.ts` (5-action registry + Pro-gated override + left-handed mirror + analytics), `gestures/QuickFind.ts` (2-step 5 s confirm + EV bike support), `gestures/Regroup.ts` + `UndoBar.tsx` (72 dp, 5 s cancel window, solo guard), `gestures/GestureLayer.tsx` (`Gesture.Exclusive(doubleTap, pan)` + `ButtonTwins` for TalkBack/settings), `gestures/Tutorial.tsx` (upgraded onboarding step 6 + replayable), `/settings/gestures` (sensitivity, show buttons, mirror, Pro remap), `en`+`ur` i18n, 6 unit test suites (25 new tests, 277/277 total), E2E stubs `RG-11` + `gesture-fuzz`. Open: F2.4 voice status hook, F4.5 Realtime channel broadcast, glove field test.
- [ ] 🚧 [F2.4 Voice status & commands](phases/phase-2-ride-ridemode/F2.4-voice-status-commands.md) — RG-12
  - **Built 2026-11-29:** `voice/tts.ts` (priority queue `critical > high > normal`, critical interruption, caption emitter into `AlertLayer`), `voice/statusComposer.ts` (≤ 4 chunks / ≤ 18 words, `en`+`ur` templates), `voice/grammar.ts` (en + Roman-Urdu synonyms, `clarify` fallback), `voice/confirmations.ts` (5 s spoken confirmation for `sos`/`stop_ride`), `voice/recognizer.ts` (`expo-speech-recognition` wrapper + `dom://dev/voice?say=` injector), `voice/VoiceSheet.tsx` (listening/processing/clarifying/error + 5 suggestion chips) + 72 dp Mic chip on `RideModeHud`, `/settings/voice`, `en`+`ur` i18n, 5 unit test suites (64 new tests, 341/341 total), E2E stub `RG-12`. Open: EAS native STT build + helmet audibility field check.
- [ ] 🚧 [F2.5 Ride summary, history & share](phases/phase-2-ride-ridemode/F2.5-ride-summary-history-share.md) — RG-13
  - **Built 2026-11-29:** `/ride/summary/[localId]` (stat grid, auto-title via Photon reverse-geocode with ~1 km cache & offline fallback, notes, visibility picker, Save sync status, Discard confirm + 5 s undo), `ShareCard.tsx` (3 templates `route_art`/`map`/`minimal` × 2 aspects `9:16`/`1:1` + 200 m client-side `trimPolyline`), `/(tabs)/rides` history (month/week totals in `Asia/Karachi` via `useRideHistory`), `/activity/[id]` detail (soft-delete + 5 s undo, Pro-gated GPX 1.1 export), `StopHold` wired to summary, `20261129000001_activities_v2.sql` + `0008_activities_visibility.sql`, `en`+`ur` i18n, 5 unit test suites (43 new tests, 384/384 total), E2E stub `RG-13`. Open: MapLibre route render, photos, `supabase test db`, RG-13 on device.
- [ ] 🚧 [F2.6 Weather check](phases/phase-2-ride-ridemode/F2.6-weather-check.md) — RG-41
  - **Built 2026-11-29:** `weather` Edge Function (`handler.ts`, `index.ts`, 5 `handler.test.ts` tests via `node:test`: 30-min ~1 km grid cache, 400 validation, 502 error), `riskChips.ts` (rain ≥ 60%, gusts ≥ 40 km/h, heat ≥ 40 °C, visibility < 1 km, `shouldSuggestRainLock`, `voiceWeatherAlert`), `weatherApi.ts` (`useWeather` + `kv` offline fallback), `WeatherLine.tsx` (summary + expandable 6-hr strip + rain-lock suggestion) wired into `PreRideSheet`, `rideStore.rainLockPreferred` → `RideModeHud`, `statusComposer.ts` (`weatherAlert`), `en`+`ur` i18n, 2 new mobile test suites (14 new tests, 398/398 total), E2E stub `RG-41`. Open: event-page forecast (F4.2), Edge Function deploy, RG-41 on device.
  - **Review 2026-11-29:** no blocking issues found. Still open: event-page forecast (F4.2), RG-41 on a device.
- [ ] 🚧 [F3.1 Crash detection engine](phases/phase-3-safety/F3.1-crash-detection-engine.md) — RG-14
  - **Built 2026-11-29:** `@dom/engine/crash` (`filters.ts`: 1st-order high-pass gravity filter α=0.98, 3-sample median `PeakWindow`, `StillnessVarianceTracker`; `crashDetector.ts`: `IDLE → DISARMED → ARMED (>20 km/h) → IMPACT → DECEL (<5 km/h) → TRIGGER/COOLDOWN` with Low/Medium/High profiles, 2 s screen-touch & >10 km/h movement suppression, 6 `node:test` suites covering state transitions, arming, positive/negative fixtures, suppression, filters), app `safety/crashService.ts` (adaptive 10/50 Hz sampling, `motionHub`+`locationHub` wiring, near-trigger ring buffer `nearTriggerLog.ts`, `crashSettings.ts` with remote kill-switch), `DevCrashOverlay.tsx` (dev-only), `crashService.test.ts` (401/401 app tests). Open: F3.2 countdown & SOS dispatch, real-mount field fixtures, RG-14 on device.
- [ ] 🚧 [F3.2 Crash countdown & SOS dispatch](phases/phase-3-safety/F3.2-crash-countdown-sos-dispatch.md) — RG-14, RG-15
  - **Built 2026-11-29:** `incidents` + `incident_actions` + `live_tracks` migration (`20261129000002_incidents.sql`) + `delete_user_data` extension + `0009_incidents_rls.sql`; `sos-dispatch` Edge Function (`handler.ts`, `index.ts`, 3 `handler.test.ts` tests: idempotent on `incident_id`, 2 h `live_tracks` expiry, `smsEnabled` filter, `?action=resolve` follow-up, `?callback=1` Twilio webhook); `incidentStore.ts` (30 s countdown, cancel, sendNow, double-trigger guard, `kv` history), `dispatch.ts` (direct 3 s retry up to 30 s, offline/10 s `expo-sms` native composer fallback), `alarm.ts` (haptics + critical TTS), `messages.ts` (`en`+`ur` ≤ 2 SMS segments), `CountdownScreen.tsx` (`/sos/countdown`, ≥ 50% bottom I'M OK tap/1 s hold), `StatusScreen.tsx` (`/sos/status/[incidentId]`, Realtime `incident_actions`, nearest hospitals, "I'm safe"), `/settings/safety` (You → Safety + "How crash detection works"), `en`+`ur` i18n, 5 mobile test suites (413/413 app tests, 16/16 function tests, prod bundle clean), E2E stubs `RG-14`/`RG-15`/`crash-offline`. Open: EAS Android full-screen intent & `USAGE_ALARM`, `supabase test db`, hosted migration push/deploy, RG-14/RG-15 on device.
  - **Review 2026-11-29:** fixed incident takeover by id, double-send on overlapping retries, fake "delivered" SMS, no native-SMS fallback when the server sent nothing, a countdown stretched by paused timers, "I'm safe" lost offline, UTC times, phone number used as the name, "call 1122" in TEST SMS, a dead link domain. Still open: deploy the fixes, full-screen intent/alarm on a device (EAS), RG-14/15 on a device.
- [ ] 🚧 [F3.3 Manual SOS & help menu](phases/phase-3-safety/F3.3-manual-sos.md) — RG-16
  - **Built 2026-11-29:** `incidentStore.dispatchNow` (skips 30 s countdown) + `recordAssistIncident`; `ManualSos.tsx` + `/sos/manual` (3 s `SosButton` hold, release < 3 s cancels); `HelpMenu.tsx` (stationary-gated < 5 km/h, separates accident/medical → full SOS from non-urgent tiles → `/sos/help-circle?problem=...` per §14); `nonEmergency.ts` (never calls `emergencyNumber()`, group ping vs solo Share sheet, assist history); `LocationPreview.tsx` (accuracy + stale age) + `/sos/help-circle` preview route; `RideModeHud` inline SOS wired to `dispatchNow`; `en`+`ur` i18n, 4 new mobile test suites (419/419 app tests, prod bundle clean), E2E stubs `RG-16` + `help-flat-tyre`. Open: F3.6 full Help Circle, F4.4 Realtime broadcast, glove timing & RG-16 on device.
  - **Review 2026-11-29:** manual SOS with no ride recording now sends a location (sensor hub fallback); black-on-red contrast fixed on the emergency tiles. Still open: RG-16 on a device.
- [ ] 🚧 [F3.4 Emergency auto-dial & call fallback](phases/phase-3-safety/F3.4-emergency-auto-dial.md) — RG-15
  - **Built 2026-11-29:** Local `modules/auto-dial` Expo module (`AutoDialModule.kt` `ACTION_CALL` + speakerphone, `AutoDialModule.swift` stub, TS bindings + `bindings.test.ts`); `CALL_PHONE` permission in `app.config.ts`; `pk-motorways.geojson` / `pk-motorways.json` + `motorway.ts` ray-casting lookup (M-1..M-5, M-9); `emergencyNumber.ts` (`resolveEmergencyNumber` with non-prod TEST guard first, then prod custom > motorway 130 > 1122); `emergencyCall.ts` wired into `dispatch.ts` + motorway notice on `StatusScreen.tsx`; `/settings/safety` emergency number section (Android opt-in, Auto/Custom, labelled Test call); `en`+`ur` i18n, 4 new test suites (426/426 app tests, prod bundle clean), E2E stub `emergency-number-settings`. Open: EAS native build for `AutoDialModule` + RG-15 on device.
  - **Review 2026-11-29:** dial paths confirmed to never call 1122 from test builds. Still open: **the Kotlin module has never been compiled** (needs EAS dev build), RG-15 on a device.

- [ ] 🚧 [F3.5 Live-tracking link & rider-down alerts](phases/phase-3-safety/F3.5-live-tracking-rider-down-alerts.md) — RG-17, RG-18
  - **Built 2026-11-29:** `20261129000003_live_tracks_v2.sql` + `0010_live_tracks_rls.sql`; `live-track` Edge Function (scoped JWT, 410/404, once-only `seen_at`, replies, 3 `handler.test.ts` tests); `apps/live` (`index.html`, `staleness.ts`, 2 `node:test` suites); `livePublisher.ts` (10 s moving / 30 s stationary, 60 s DB upsert); `SharingPill.tsx` on `StatusScreen`; `RiderDownScreen.tsx` + `/sos/rider-down/[incidentId]`; `en`+`ur` i18n; 2 new mobile test suites (428/428 app tests, 19/19 function tests, prod bundle clean), E2E stubs `RG-17`/`RG-18`. Open: `apps/live` static deploy, `supabase test db` (0010), hosted migration/function deploy, RG-17/RG-18 on device. (AI-assisted, disclosed)
  - **Review 2026-11-29:** fixed the live page having no code (built + browser-verified), the publisher never starting, a leaked channel per tick, rider-down showing "Rider · 0.5 km", the responder reply blocked by RLS, cross-incident writes, and the hard-coded JWT secret. Still open: **deploy `apps/live`** ([DEPLOY_LIVE.md](DEPLOY_LIVE.md)), convoy push tokens (F4.4), RG-17/18 on a device.
- [ ] 🚧 [F3.6 Help Circle ("I've stopped")](phases/phase-3-safety/F3.6-help-circle.md) — RG-42
  - **Built 2026-11-29:** `20261129000004_help_requests.sql` + `0011_help_requests_rls.sql` + `delete_user_data()` update; `help-dispatch` Edge Function (`handler.ts`, `index.ts`, 6 `handler.test.ts` tests: idempotent `clientId`, push/sms/composer routing, `?action=close`, Twilio callback); `statusLadder.ts` (monotonic ladder with timestamps), `problemToCategory.ts`, `useHelpRequest.ts` (5 s countdown, Realtime recipient status), `HelpCircleFlow.tsx` (screens 1–5 + empty/offline states) replacing `/sos/help-circle` placeholder; `en`+`ur` i18n; 3 new mobile test suites + E2E stub `RG-42`. Open: `supabase test db` (0011), hosted migration/function deploy, F5.2 open-now nearby integration, app shortcut + Android notification action, RG-42 on device. (AI-assisted, disclosed)
  - **Review 2026-11-29:** fixed **every request failing** (missing `client_id` column), a crash on phones (`crypto.randomUUID`), the server texting client-supplied numbers, closing other riders' requests, "Rider" as the name, status stuck on Sending, no offline path, the pre-selected problem skipping people, and English-only labels. Still open: per-recipient live link + Seen/Replied for SMS recipients (needs a token per recipient), open-now nearby list (F5.2), app shortcut + Android notification action, RG-42 on a device.
- [ ] 🚧 [F3.7 Roadside beacon & get-safe checklist](phases/phase-3-safety/F3.7-roadside-beacon.md) — RG-43
  - **Built 2026-11-29:** `flashPattern.ts` (1.5 Hz ≤ 3 Hz WCAG 2.3.1, steady mode, 20-min auto-dim, 4-item get-safe checklist), `useStopOffer.ts` (`StopOfferDetector` > 60 km/h → < 5 km/h for 30 s, POI exclusion, `stop-and-go` & `isb-murree-solo` fixtures), `StopOfferBanner.tsx` (spoken once), `BeaconScreen.tsx` + `/sos/beacon` (photosensitivity first-use dialog, steady preference + Reduce Motion, `expo-keep-awake`, `expo-brightness` save/20-min auto-dim/restore, `expo-battery`, torch/tone toggles, 72 dp Stop button); entry points on Home, `StatusScreen`, and `HelpCircleFlow`; `en`+`ur` i18n; 3 new unit test suites + E2E stub `RG-43`. Open: `expo-camera`/`expo-av` hardware adapter in EAS dev build + RG-43 on device. (AI-assisted, disclosed)
  - **Review 2026-11-29:** no blocking issues found. Still open: torch/tone on a device (EAS), outdoor visibility test at dusk, RG-43.
- [ ] 🚧 [F3.8 Rescue tag (QR)](phases/phase-3-safety/F3.8-rescue-tag.md) — RG-44
  - **Built 2026-11-29:** `20261129000005_rescue_tags.sql` (`rescue_tags`, `rescue_tag_scans`, RLS, `get_rescue_tag_by_token` security-definer RPC, `delete_user_data()` update) + `0012_rescue_tags.sql`; `rescue-notify` Edge Function (3/hr rate limit, SMS template, 5 `handler.test.ts` tests); `apps/live/rescue.html` + `src/rescue.ts` (EN+UR public page, `tel:` buttons, geolocation SMS alert, revoked message); `RescueTagSettings.tsx` + `/settings/rescue-tag` (off by default, per-contact toggles, 200-char medical note, live preview, QR sticker PDF via `expo-print` + lock-screen PNG via `react-native-view-shot`, revoke & rotate, scan log); `en`+`ur` i18n; `RescueTagSettings.test.tsx` + E2E stub `RG-44`. Open: `supabase test db`, hosted migration/function deploy, RG-44 on device. (AI-assisted, disclosed)
  - **Review 2026-11-29:** fixed a guessable token (`Math.random`), made-up page domain, rescue page config/token format, "sent" shown when nothing was sent, UTC time. Sticker buttons stay disabled until the live page is deployed. Still open: deploy `apps/live`, RG-44 on a device.
- [ ] 🚧 [F4.1 Create & manage rides](phases/phase-4-group-rides-convoy/F4.1-create-manage-rides.md) — RG-19
  - **Built 2026-11-30 (on `main`, from the spec; `humna-dev`'s version not used):**
    - 4-step wizard with a persistent summary, a resumable draft and Publish reasons;
    - WebView MapLibre pin picker + Photon search + Valhalla motorcycle routing with a "publish without it" fallback;
    - covers (presets + upload); closure + share;
    - manage screen (updates, edits that post automatic updates, start/end, cancel naming the effect);
    - Rides tab Group rides / History; ride page + share-code lookup.
    - Migration `20261130000001_events.sql` (RLS, unlisted via RPC, host limit, host = lead) and `push-fanout` Edge Function.
    - Tests: 14 unit, 19 pgTAP, 2 function.
  - **Hosted ✅ 2026-11-30:** migration `20261130000001_events.sql` applied and `push-fanout` deployed (JWT on). Checked from outside: signed-out visitors can't read events or call the lookup, `push-fanout` refuses calls without a login, `covers` bucket exists.
  - **Still open:** RG-19 on a device; R6 timing; real sign-in needed to publish (Phone provider in the dashboard).

- [ ] 🚧 [F4.2 Discover, RSVP & share](phases/phase-4-group-rides-convoy/F4.2-discover-rsvp-share.md) — RG-20
  - **Built 2026-11-30 (on `main`):**
    - Discover (join by code, search, chips This weekend · Near me · My bike class · Pace, visible count) and My rides (Drafts · Hosting · Going · Past);
    - ride page: time + meeting point first, Directions, Add to calendar (1 h alarm; Google Calendar fallback), Share, who's going, updates, sticky RSVP bar stating the state in words (going / maybe / pending / waitlist #n / declined + reason / full / closed / saved on phone);
    - offline RSVP through the queue; 24 h + 1 h local reminders;
    - host approvals in Manage (approve / decline);
    - migration `20261130000002_rsvp_discover.sql`: `rsvp()` (idempotent, capacity → waitlist, leave → promote, approval → pending), `host_decide()`, `event_stats()`, `discover_events()`, `my_events()`, public `event_share_card()`; riders write attendee rows only through these functions;
    - `push-fanout` kinds `rsvp_promoted`, `rsvp_decision`, `rsvp_request`;
    - share links `<live>/r/CODE`: Cloudflare Worker renders the ride page with link-preview tags (default DOM image or the uploaded cover), "Open in DOM" and the code to enter.
    - Tests: 22 unit, 24 pgTAP, 3 function, 2 live-page. Verified in Chrome against the local database: host publishes → 2nd rider finds it in Discover → Going → "2 going", names listed.
  - **Hosted ✅ 2026-11-30:** migration `20261130000002` applied, `push-fanout` redeployed, Worker live (`/r/CODE`). Checked from outside: signed-out visitors get only the share card (private/unknown codes → "Ride not found", 404); `rsvp`, `discover_events`, `promote_waitlist` and `push-fanout` refuse them.
  - **Still open:** deferred deep link (needs a store listing); generated OG image per ride (uses the cover or the DOM image instead); RG-20 on a device; R7 timing.

- [ ] 🚧 [F4.3 Check-in & ride roles](phases/phase-4-group-rides-convoy/F4.3-checkin-ride-roles.md) — RG-21
  - **Built 2026-11-30 (on `main`):**
    - ride-day lobby (from 60 min before): Here · On the way · Not checked in, with counts; ▲ LEAD / ▼ SWEEP as words;
    - auto check-in within 150 m (shared GPS hub), host's rotating QR + rider scanner (`expo-camera`), host "Mark here";
    - "On my way" with minutes; host Options per rider (Lead, Sweep, mark, remove); Start ride from 15 min early, naming who's missing;
    - migration `20261130000003_checkin_roles.sql`: all rules in the database (200 m check, time window, QR code signed with a per-ride secret and valid about 2 minutes, one Lead + one Sweep, leaving clears role/check-in);
    - `push-fanout` kind `ride_started` (host only, live ride, checked-in riders).
    - Tests: 9 app, 24 pgTAP, 1 function. Verified in Chrome with a simulated position: rider arrives → auto check-in; host QR → Sweep → "Start anyway?" names the missing rider → live.
  - **Hosted ✅ 2026-11-30:** migration `20261130000003` applied and `push-fanout` redeployed. Checked from outside: signed-out visitors are refused by every check-in function, by `event_secrets` and by `push-fanout`.
  - **Still open:** background geofencing with the app closed (development build); live online presence (the list refreshes every 10 s); marshals (Crew, F7.3); camera scan and RG-21 on a device.

- [ ] 🚧 [F4.4 Live convoy sharing](phases/phase-4-group-rides-convoy/F4.4-live-convoy-sharing.md) — RG-22
  - **Built 2026-11-30 (on `main`):**
    - consent sheet (who / what / when it stops), “● LIVE · Group” pill in the header and RideMode strip (also says “Waiting for GPS” / “Reconnecting”), one-tap Stop with “Share again”, not-sharing banner;
    - convoy screen: riders in words (role, distance, age, battery) + map;
    - positions sent every 3 s moving / 10 s stopped over a **private** Realtime channel, never stored;
    - migration `20261130000004_convoy_sessions.sql`: opt-in sessions (no positions), 12-sharer free cap, 12 h expiry (pg_cron), automatic end on ride end / leaving / removal, channel rules on `realtime.messages`.
    - Tests: 22 app, 28 pgTAP. Also checked with real clients against the local Realtime server: not-opted-in and signed-out clients are refused; a public channel of the same name receives nothing; app ↔ second client in Chrome (positions both ways, Stop, Share again, ride end).
    - **Found and fixed while testing:** Realtime only checks permission on join, so a removed rider kept receiving → the channel now carries a number that changes on removal/leave; a first GPS fix could be dropped and delay appearing by 10 s.
  - **Hosted ✅ 2026-12-01:** migration `20261130000004` applied. Checked from outside: signed-out visitors are refused by every convoy function and by `convoy_sessions`. (pg_cron expiry and the channel rules are confirmed locally only.)
  - **Known limit:** a rider who is allowed on the channel could send a position under another rider's id with a modified app (one shared channel, as specified). Revisit before gap alerts are trusted for safety (F4.5).
  - **Still open:** hosted migration; online presence (battery and freshness come with each position instead); rider markers inside the RideMode map; sharing with the screen off without a ride recording (device test, development build); R4 pre-check with 5 teammates (a team task); RG-22 on a device.

- [ ] 🚧 [F4.5 Convoy engine, gap alerts & regroup](phases/phase-4-group-rides-convoy/F4.5-convoy-engine-gap-alerts.md) — RG-23
  - **Built 2026-12-01 (engine `@dom/engine/convoy` + app):** progress along the route (150 m off-route rule) and breadcrumb from the Lead's trail, pack detection (500 m split, tie → Lead), threshold (max 1 km, 1 min of riding; exit 0.6×; 20 s sustain), per-rider state (behind / ahead / signal lost after 60 s / stopped off-pack after 2 min / incident), alert decisions (one per change; repeat on +50 % or 5 min; self vs Lead/Sweep wording; spoken distances).
    - Tests: 25 new engine tests, including the spec's five situations played by the F1.7 bots (falls behind, ahead, signal lost without a behind alert, no-route breadcrumb within 10 %, no flapping).
    - **App side:** the engine runs every 3 s while sharing (`useConvoyEngine`, tested with the bots); alerts are spoken in the rider's language, shown as a banner/caption with the gap haptic, following Settings → Voice → group alerts (Only me / Lead & Sweep (default) / Everyone); the convoy bar marks each rider with icon + words (behind, ahead, signal lost, stopped); Regroup (swipe) and “I'm pulling over” pings travel on the convoy channel; one phone (Lead, else host, else Sweep) asks the server to push to riders who may be backgrounded — the server checks that sender and writes the words (`push-fanout` kind `convoy_alert`); my own crash/SOS shows as “Needs help” instead of a gap.
    - Tests: engine 26, app 7, function 1 (totals: engine 65, app 545, functions 47). Found while testing: without a planned route, riders behind where the Lead's trail began were all placed “at the start”; the trail now extends in a straight line.
  - **Hosted ✅ 2026-12-01:** `push-fanout` redeployed with `convoy_alert` (function-level checks run in unit tests; not exercised online yet).
  - **Still open:** “regroup at {next stop}” suggestion (needs F5.1), bots on a second real device (they only act inside one phone), alerts while DOM is closed (only the push covers that), other riders' crashes feeding the state (needs F3.5 rider-down broadcasts), field test with 4 real riders and the R3 listening check, RG-23 on a device.

- [ ] 🚧 [F4.6 Quick messages](phases/phase-4-group-rides-convoy/F4.6-quick-messages.md) — RG-45 · *new 2026-11-28*
  - **Built 2026-12-01 (on `main`):**
    - 8 fixed phrases (fuel stop, pull over, police check, food break, wait for me, slow down, hazard, I'm OK) in en + ur, same order every time;
    - “Message the group” chips + free text (≤ 60 characters) in the convoy panel **only below 5 km/h** (unknown speed counts as moving); while moving a hint points to voice;
    - voice: “tell the group fuel stop”, “tell lead …”, Roman Urdu (“group ko batao chai break”), at any speed; “cancel” takes back a message sent in the last 5 s;
    - To: Everyone or Lead (Lead = the Lead, else the host); 5 s Undo bar sends a retraction; phone-side limit of one send per 3 s, receiver-side one per sender per 10 s (retractions always pass);
    - receivers hear “Ali says fuel stop” (spoken once), see a 5 s banner and a haptic; nothing is stored;
    - riders with DOM in the background get a push through `push-fanout` kind `quick_msg` (sent only after the undo window; the server checks the sender is sharing on a live ride, writes the words itself, 10 s limit); a push is not shown while DOM is open (the channel already delivered it).
    - Tests: app 23 new (593 total), function 1 (49 total). Checked on the local Realtime server: the other rider received it in 4 ms (target 3 s), the retraction arrived, no echo to the sender.
  - **Hosted ✅ 2026-12-01:** `push-fanout` redeployed with `quick_msg` (refuses callers without a login; sender checks are covered by unit tests).
  - **Bots ✅ 2026-12-01** (simulated convoy, see the change log). **Still open:** “Undo (5)” countdown number on the bar; voice in wind noise (helmet test); RG-45 on a device.

**Next up:**
1. Deploy the review fixes and `apps/live`.
2. Make an EAS development build and run the regression flows on a device.
3. Device tests for Phase 4 (the simulated convoy lets one phone test most of it: see TESTING.md); then Phase 5.

## ⬜ To do

### Phase 0 — Brand & Design System · [README](phases/phase-0-brand-design-system/README.md)

### Phase 1 — Foundation · [README](phases/phase-1-foundation/README.md)

### Phase 2 — Ride & RideMode · [README](phases/phase-2-ride-ridemode/README.md)

### Phase 3 — Safety · [README](phases/phase-3-safety/README.md)

### Phase 4 — Group Rides & Convoy · [README](phases/phase-4-group-rides-convoy/README.md)

### Phase 5 — Nearby & Parking *(D4 cut line)* · [README](phases/phase-5-nearby-parking/README.md)
- [~] [F5.1 POI data pipeline](phases/phase-5-nearby-parking/F5.1-poi-data-pipeline.md) — RG-24
- [~] [F5.2 Nearby services UI](phases/phase-5-nearby-parking/F5.2-nearby-services-ui.md) — RG-24
- [~] [F5.3 Community spots](phases/phase-5-nearby-parking/F5.3-community-spots.md) — RG-25
- [ ] [F5.4 Parking saver](phases/phase-5-nearby-parking/F5.4-parking-saver.md) — RG-26

### Phase 6 — Hazards, Maintenance & AI · [README](phases/phase-6-hazards-maintenance-ai/README.md)
- [ ] [F6.1 Hazard reporting](phases/phase-6-hazards-maintenance-ai/F6.1-hazard-reporting.md) — RG-27
- [ ] [F6.2 Hazard lifecycle & alerts](phases/phase-6-hazards-maintenance-ai/F6.2-hazard-lifecycle-alerts.md) — RG-28
- [ ] [F6.3 Maintenance log & reminders](phases/phase-6-hazards-maintenance-ai/F6.3-maintenance-log-reminders.md) — RG-29
- [ ] [F6.4 AI bike assistant](phases/phase-6-hazards-maintenance-ai/F6.4-ai-bike-assistant.md) — RG-30
- [ ] [F6.5 Bike documents wallet & renewal reminders](phases/phase-6-hazards-maintenance-ai/F6.5-bike-documents-wallet.md) — RG-46 · *new 2026-11-28*
- [ ] [F6.6 Official dues tracker](phases/phase-6-hazards-maintenance-ai/F6.6-official-dues-tracker.md) — RG-47 · *new 2026-11-28*

### Phase 7 — Social & Monetisation · [README](phases/phase-7-social-monetisation/README.md)
- [ ] [F7.1 Feed, follows, Revs & comments](phases/phase-7-social-monetisation/F7.1-feed-follows.md) — RG-31
- [ ] [F7.2 Clubs](phases/phase-7-social-monetisation/F7.2-clubs.md) — RG-32
- [ ] [F7.3 Subscriptions & paywall](phases/phase-7-social-monetisation/F7.3-subscriptions-paywall.md) — RG-33
- [ ] [F7.4 Paid ride ticketing](phases/phase-7-social-monetisation/F7.4-paid-ride-ticketing.md) — RG-34
- [ ] [F7.5 Pro ride analytics](phases/phase-7-social-monetisation/F7.5-pro-ride-analytics.md) — RG-35
- [ ] [F7.6 Route planner & offline packs](phases/phase-7-social-monetisation/F7.6-route-planner-offline-packs.md) — RG-36
- [ ] [F7.7 Family Beacon](phases/phase-7-social-monetisation/F7.7-family-beacon.md) — RG-37

### Phase 8 — Evaluation & Release · [README](phases/phase-8-evaluation-release/README.md)
- [ ] [F8.1 Study Mode](phases/phase-8-evaluation-release/F8.1-study-mode.md) — RG-38
- [ ] [F8.2 Accessibility audit & fixes](phases/phase-8-evaluation-release/F8.2-accessibility-audit.md) — RG-39
- [ ] [F8.3 D5 evaluation kit](phases/phase-8-evaluation-release/F8.3-d5-evaluation-kit.md) — (documentation)
- [ ] [F8.4 Store release hardening](phases/phase-8-evaluation-release/F8.4-store-release-hardening.md) — RG-40

---

## Course deliverable checkpoints

- [ ] **D4 prototype ready.** Phases 0–5 ✅, RG-01…RG-26 green, tag `d4-prototype`, 5-minute video recorded (user & task → requirement → core workflow → error & recovery → accessibility & limits → one focused question).
- [ ] **Study Mode + D5 kit ready.** F8.1 ✅, F8.3 templates copied to `docs/evaluation/`, protocol piloted twice.
- [ ] **D5 Part A done (team).** Independent inspections → combined register incl. accessibility → top 3–5 recommendations → limitations → AI-use note.
- [ ] **D5 Part B done (team).** Real participants → anonymised evidence → analysis → R1–R8 met/partial/not met → validity limitations → 3–5 five-part recommendations → AI-use note.
- [ ] **D6 iteration.** Every change traces to a named D5 finding (link the finding ID in the commit/PR).
- [ ] **v1.0.0 release.** All 51 features ✅, RG-01…RG-47 green, store approval.

## Requirements status (R1–R8, from [HCI_GUIDE §10](HCI_GUIDE.md#10-requirements-with-success-criteria-draft-for-d2-tested-in-d5))

| ID | Requirement | Built in | Pre-check (team) | D5 verdict |
|---|---|---|---|---|
| R1 | SOS with gloves ≤ 5 s, 0 accidental | F3.3, F2.3 | ⬜ | — |
| R2 | Cancel false crash ≤ 3 s | F3.2 | ⬜ | — |
| R3 | Understand "behind" from audio ≥ 90% | F4.5, F2.4 | ⬜ | — |
| R4 | Know sharing state ≥ 95% | F4.4, F3.5, F7.7 | ⬜ | — |
| R5 | Fuel in ≤ 2 gestures | F2.3, F5.2 | ⬜ | — |
| R6 | Create ride ≤ 90 s | F4.1 | ⬜ | — |
| R7 | Join from link ≤ 30 s | F4.2 | ⬜ | — |
| R8 | Report hazard ≤ 20 s | F6.1 | ⬜ | — |

---

## Change log

| Date | Change | By |
|---|---|---|
| 2026-11-24 | Planning complete; documentation set created (44 features across 9 phases, 40 regression flows) | Team + Claude (AI-assisted, disclosed) |
| 2026-11-24 | F0.1 → 🚧. Part A done: `tools/brand` pipeline, 23 brand assets in `assets/brand/`, BRAND_SHEET.md, 13/13 asset tests green. Brand orange measured as #FC6B05 and propagated to F0.2 and HCI_GUIDE. Part B (app wiring, AnimatedSplash, RG-01) waits for F1.1. | Claude (AI-assisted, disclosed) — **team to review previews** |
| 2026-11-24 | F0.2 → 🚧. Part A done: `packages/tokens` (`@dom/tokens`) with 45/45 tests; 47 colour pairs × 2 themes contrast-verified (generated `CONTRAST.md`); MapLibre styles in `assets/map/`; palette previews. Draft values fixed by the tests: Sun caution #8A6D00 → #806500 (was 4.48:1), Sun brand → #B34700; added `borderStrong` (draft border was 1.5:1). Found Barlow digits are proportional by default → `tabular-nums` encoded. Decision: pure-TS packages use `node:test` (TESTING.md updated). Part B waits for F1.1. | Claude (AI-assisted, disclosed) — **team to review palette previews** |
| 2026-11-25 | F1.1 → 🚧. Workspace + Expo SDK 58 app + Supabase local + CI built; 102 unit tests, 7 pgTAP, Android/web bundles green. Found and fixed an offline-queue bug (an empty flush blocked all later flushes) with a regression test. Decisions: routes in `src/app/`, expo-sqlite kv-store instead of MMKV, ESLint 9 (ESLint 10 breaks eslint-plugin-react). Remaining: hosted Supabase, EAS dev build, RG-01 on device. | Claude (AI-assisted, disclosed) |
| 2026-11-25 | F0.1 Part B: AnimatedSplash added (react-native-svg + Reanimated), seamless hand-off from the native splash. App tests 38 → 43. Reanimated 4 can't run under Jest, so the splash test uses a small hand mock and the geometry lives in `splashGeometry.ts`. | Claude (AI-assisted, disclosed) |
| 2026-11-27 | F0.1 splash reworked after phone testing. Fixed a blink (it now waits for the emblem image) and oversized rendering on web. Recreated the team's speed-emblem GIF motion in vector: spinning tyre, gradient speed streaks, sparks, rev shake, ride-off exit, ~1.6 s (team chose ~1.5 s over < 1 s). Verified with a real Chrome screencast. | Claude (AI-assisted, disclosed) |
| 2026-11-27 | F1.1: hosted Supabase project DOM linked; migrations applied with `--remote`. Verified with the app's publishable key: app_config is readable, and client insert, update and delete are all blocked by RLS. | Claude (AI-assisted, disclosed) |
| 2026-11-27 | F0.2 Part B + F0.3 built: ThemeProvider (dark/Sun/auto), real fonts, 25+ accessible components, haptic signatures, dev Component Gallery. 89/89 app tests; dark + Sun verified in Chrome (all 47 contrast pairs pass in both). Bugs fixed on the way: web switch thumb fell back to teal; kv storage could throw on web (now fails soft). | Claude (AI-assisted, disclosed) |
| 2026-11-27 | Team phone review of the gallery: Sun mode now uses the same colour fills as dark (separate ink shades only for coloured text on white); own switch with a pure black knob; moon/sun theme toggle with a circular reveal; icon-based text size; clearer custom tyre icon. 95/95 app tests, 54/54 contrast pairs in both themes. | Claude (AI-assisted, disclosed) |
| 2026-11-27 | F1.7 simulation harness: sensor hub + replay (1–20×), 7 synthetic fixtures + GPX tool, bot convoy, dev menu, dom://dev links, SIMULATION badge, sensor-import lint rule, production-strip check (prod bundle has none of the markers, dev has all). Silenced two investigated third-party warnings. App 108 tests, engine 18. | Claude (AI-assisted, disclosed) |
| 2026-11-27 | F1.2 auth: phone OTP (+92, libphonenumber-js, 6-box code with SMS autofill, resend timer, actionable errors), Google/Apple OAuth (PKCE), session in Secure Store (chunked), route guard (sign-in → onboarding → Home), sign out (works offline) and delete account (Edge Function + `delete_user_data`). `profiles` migration with RLS, column grants and `public_profiles`. Verified end to end in Chrome against the local Supabase stack with a test number. App 151 tests, DB 21 pgTAP, functions 4. Hosted-project setup pending. | Claude (AI-assisted, disclosed) |
| 2026-11-27 | F1.2 on the hosted project: profiles migration pushed, `delete-account` deployed; RLS and 401 checked from outside with the publishable key. Phone provider still off (dashboard). | Claude (AI-assisted, disclosed) |
| 2026-11-28 | Plan extended from the team's RideMate research (D1A, D3, D4, D5): 7 new features (F2.6 weather, F3.6 Help Circle, F3.7 roadside beacon, F3.8 rescue tag, F4.6 quick messages, F6.5 documents wallet, F6.6 official dues tracker) and additions to F1.5, F2.1, F3.3, F3.5, F5.2, F5.3 and F5.4 (Seen status and replies, confirmed-open check-ins, "used by a rider you know", automatic Last parked). New requirements R9, R10. Skipped by team decision: shared-bike passport, Bluetooth tether, nearby-rider rescue. 51 features, 47 regression flows. | Team decision + Claude (AI-assisted, disclosed) |
| 2026-11-28 | F1.6 Navigation shell & SOS pill built: 5-tab shell with custom blurred TabBar, global SosPill (→ /sos/manual, never dispatches), deep link resolver (dom:// + https://dom.app), push token registration with dedup, Android notification channels (default/ride_alerts/sos_critical MAX+bypassDnd), foreground notification handler + tap routing, deferred link queue, DevGesture (dev only). DB migration: push_tokens + owner-only RLS. Universal link stubs. i18n: tabs/shell/sos/notifications/event in en+ur. 172/172 tests (14 new). Fixed: ESM-only expo-router blocked Jest (lazy-require in openResolvedLink); AndroidImportance needed direct import; ListHeaderComponent null→undefined. PR open. | Claude (AI-assisted, disclosed) |
| 2026-11-28 | F1.3 Onboarding & permission primers built: 8-step flow (`welcome` → `profile` → `bike` → `contacts` → `permissions/[kind]` → `crash` → `tutorial` → `ready`) with kv resume persistence, unified `permissions.ts` (`realPermissions.ts` wrapper), Android-only auto-dial opt-in (default OFF), `user_safety_settings` migration + `0004_safety_settings_rls.sql`, Home "Finish setup" card, `en`+`ur` i18n, and E2E flows (`RG-04`). 180/180 tests (8 new). | Gemini (AI-assisted, disclosed) |
| 2026-11-28 | F1.4 Profile & garage built: bikes migration (`20261128000003_bikes.sql`) with Pro-gate trigger + RLS + `0005_bikes_rls.sql`; storage buckets `avatars/` + `bikes/`; 47-model PK catalogue; `useBikes`, `useActiveBike`, `BikeForm` (progressive disclosure, autocomplete, inline validation), `ProfileEdit` (avatar upload); screens `/you`, `/you/profile`, `/garage`, `/garage/new`, `/garage/[id]`; `en`+`ur` i18n (`garage.*`, `profile.*`); unit tests for validation, useActiveBike, BikeForm, ProfileEdit; E2E `RG-05`. | Gemini (AI-assisted, disclosed) |
| 2026-11-28 | F1.5 Emergency contacts built: `emergency_contacts` + `test_messages` migration (`20261128000004_emergency_contacts.sql`) + `0006_contacts_rls.sql`; `contact-test-sms` Edge Function (3/day limit, Twilio + callback, `handler.test.ts`); `normalize.ts`, encrypted `cache.ts`, `ContactsList`, `ContactForm`, `ContactPicker`, `SmsPreview`, `/settings/contacts/*` screens; `en`+`ur` i18n; unit tests + E2E `RG-06`. | Gemini (AI-assisted, disclosed) |
| 2026-11-28 | F2.1 Ride recording built: `@dom/engine` ride modules (`filter`, `autoPause`, `stats`, `polyline`), `rideStore` + SQLite/memory `rideStorage` + crash recovery, `locationTask` + `RideLocationBridge`, `PreRideSheet` + `/ride/pre-ride` + `/ride/recording` stub + `RIDE` tab recovery dialog, `activities` migration + privacy-trim trigger + `0007_activities_rls.sql`, `en`+`ur` i18n, engine + `rideStore` tests, E2E stub `RG-09`. | Gemini (AI-assisted, disclosed) |
| 2026-11-28 | F2.2 RideMode HUD built: `/ride/ridemode` HUD (`expo-keep-awake`), `HudStats` (140pt speed, 1 Hz throttle, single a11y summary), `StatusStrip` (REC, GPS colour+icon+label, battery, SIM badge, long-press Sun mode), `ConvoyBar` (solo + group view model), `AlertLayer` (priority queue + TTL), `HintChips` (5 s fade), `StopHold`, `lockout.tsx` (`useSpeedLockout` 10/5 km/h 3 s hysteresis + `LockoutGuard`), `rainLock`, `en`+`ur` i18n, 6 unit test suites (19 new tests, 252/252 total), E2E stub `RG-10`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F2.3 RideMode gestures built: `thresholds.ts` (40%/800 px/s standard, 35%/600 px/s gloves, 30° off-axis, 24 dp edge margin), `actions.ts` (registry + Pro remap + left-handed mirror), `QuickFind.ts` (2-step 5 s confirm + EV category), `Regroup.ts` + `UndoBar.tsx` (72 dp, 5 s undo, solo guard), `GestureLayer.tsx` (`Gesture.Exclusive` + `ButtonTwins`), `Tutorial.tsx` (upgraded onboarding step 6 + replayable), `/settings/gestures`, `en`+`ur` i18n, 6 unit test suites (25 new tests, 277/277 total), E2E stubs `RG-11` + `gesture-fuzz`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F2.4 Voice status & commands built: `tts.ts` (priority queue + critical interrupt + caption emitter into `AlertLayer`), `statusComposer.ts` (≤ 4 chunks / ≤ 18 words, `en`+`ur`), `grammar.ts` (en + Roman-Urdu synonyms, `clarify` path), `confirmations.ts` (5 s confirm for `sos`/`stop_ride`), `recognizer.ts` + `dom://dev/voice?say=` injector, `VoiceSheet.tsx` + 72 dp Mic chip on `RideModeHud`, `/settings/voice`, `en`+`ur` i18n, 5 unit test suites (64 new tests, 341/341 total), E2E stub `RG-12`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F2.5 Ride summary, history & share built: `/ride/summary/[localId]` (stat grid, auto-title via Photon reverse-geocode + offline fallback, notes, visibility picker, Save sync status, Discard confirm + 5 s undo), `ShareCard.tsx` (3 templates × 2 aspect ratios + 200 m `trimPolyline`), `/(tabs)/rides` history (month/week totals in `Asia/Karachi`), `/activity/[id]` detail (soft-delete + 5 s undo, Pro-gated GPX 1.1), `StopHold` wired to summary, `20261129000001_activities_v2.sql` + `0008_activities_visibility.sql`, `en`+`ur` i18n, 5 unit test suites (43 new tests, 384/384 total), E2E stub `RG-13`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F2.6 Weather check built: `weather` Edge Function (`handler.ts` + 5 `handler.test.ts` tests, 30-min ~1 km grid cache, 400/502 handling), `riskChips.ts` (rain ≥ 60%, gusts ≥ 40 km/h, heat ≥ 40 °C, visibility < 1 km), `weatherApi.ts` (`useWeather` + `kv` offline cache), `WeatherLine.tsx` in `PreRideSheet` (expandable 6-hr strip + rain-lock suggestion → `rideStore.rainLockPreferred`), `statusComposer.ts` weather alert, `en`+`ur` i18n, 2 mobile test suites (14 new tests, 398/398 total), E2E stub `RG-41`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F3.1 Crash detection engine built: `@dom/engine/crash` (`filters.ts` high-pass α=0.98 + 3-sample `PeakWindow` + `StillnessVarianceTracker`, `crashDetector.ts` pure state machine with Low/Med/High profiles, 2 s touch & >10 km/h motion suppression, 6 `node:test` suites = 47 total engine tests), `safety/crashService.ts` (adaptive 10/50 Hz sampling, `nearTriggerLog.ts`, `crashSettings.ts` with remote kill-switch), `DevCrashOverlay.tsx` (dev-only), `crashService.test.ts` (401/401 app tests). | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F3.2 Crash countdown & SOS dispatch built: `20261129000002_incidents.sql` (`incidents`, `incident_actions`, `live_tracks`, RLS, Realtime, `delete_user_data`) + `0009_incidents_rls.sql`; `sos-dispatch` Edge Function (idempotent dispatch, 2 h live token, Twilio SMS + callback, Expo push, `?action=resolve` follow-up, 3 `handler.test.ts` tests); `incidentStore.ts`, `dispatch.ts` (3 s retry + 10 s/offline `expo-sms` fallback), `alarm.ts`, `messages.ts`, `CountdownScreen.tsx` (`/sos/countdown`), `StatusScreen.tsx` (`/sos/status/[incidentId]`), `/settings/safety`, `en`+`ur` i18n, 5 mobile test suites (413/413 app tests, 16/16 function tests, prod bundle clean), E2E stubs `RG-14`/`RG-15`/`crash-offline`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F3.3 Manual SOS & help menu built: `incidentStore.dispatchNow` + `recordAssistIncident`, `ManualSos.tsx` (`/sos/manual`), `HelpMenu.tsx` (stationary < 5 km/h, emergency → full SOS, non-urgent → `/sos/help-circle?problem=...` per §14), `nonEmergency.ts`, `LocationPreview.tsx`, `/sos/help-circle`, RideMode inline SOS wired to `dispatchNow`, `en`+`ur` i18n, 4 new mobile test suites (419/419 app tests, prod bundle clean), E2E stubs `RG-16` + `help-flat-tyre`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F3.4 Emergency auto-dial & call fallback built: local `modules/auto-dial` (`AutoDialModule.kt`/`swift`, TS bindings + `bindings.test.ts`), `CALL_PHONE` in `app.config.ts`, `pk-motorways.geojson` + `motorway.ts` point-in-polygon, `emergencyNumber.ts` (non-prod TEST guard first), `emergencyCall.ts` wired to `dispatch.ts` + `StatusScreen.tsx` motorway notice, `/settings/safety` emergency number controls, `en`+`ur` i18n, 4 new test suites (426/426 app tests, prod bundle clean), E2E stub `emergency-number-settings`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F3.5 Live-tracking link & rider-down alerts built: `20261129000003_live_tracks_v2.sql` + `0010_live_tracks_rls.sql`; `live-track` Edge Function (scoped JWT, 410/404, once-only `seen_at`, replies, 3 tests); `apps/live` (`index.html`, `staleness.ts`, 2 test suites); `livePublisher.ts`, `SharingPill.tsx`, `RiderDownScreen.tsx` + `/sos/rider-down/[incidentId]`, `sos-dispatch` payload update, `en`+`ur` i18n, 2 new mobile test suites (428/428 app tests, 19/19 function tests, prod bundle clean), E2E stubs `RG-17`/`RG-18`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | F3.8 Rescue tag (QR) built: `20261129000005_rescue_tags.sql` (`rescue_tags`, `rescue_tag_scans`, RLS, `get_rescue_tag_by_token` RPC, `delete_user_data()` update) + `0012_rescue_tags.sql`; `rescue-notify` Edge Function (3/hr rate limit, SMS template, 5 tests); `apps/live/rescue.html` + `src/rescue.ts` (EN+UR public page, `tel:` buttons, geolocation SMS, revoked message); `RescueTagSettings.tsx` + `/settings/rescue-tag` (off by default, per-contact toggles, 200-char medical note, live preview, QR sticker PDF + lock-screen PNG, revoke & rotate, scan log); `en`+`ur` i18n; `RescueTagSettings.test.tsx` + E2E stub `RG-44`. | Gemini (AI-assisted, disclosed) |
| 2026-11-29 | Code review of PRs #1–#12 ([REVIEW_2026-11-29.md](REVIEW_2026-11-29.md)): 8 critical, 11 security and 14 honesty/safety bugs fixed, plus contrast, target-size and i18n fixes. New: `_shared` SMS/push/Twilio-signature helpers, `claim_incident()`, live page code + build, `liveSharing`, `incidentContext`, secure random, migration `20261129120000_review_fixes.sql`, [DEPLOY_LIVE.md](DEPLOY_LIVE.md). Tests: app 484, DB 121, functions 42, live 7; production strip check green. Tracker counts corrected (24 in progress, 27 to do). | Claude (AI-assisted, disclosed) |
| 2026-11-29 | Review fixes deployed to the hosted project: migration `20261129120000` + 6 Edge Functions (JWT settings from `config.jsonc`); verified from outside. | Claude (AI-assisted, disclosed) |
| 2026-11-29 | Live page deployed on Cloudflare Workers (https://dom.activelang72.workers.dev): invalid-link and rescue pages checked from outside, security headers confirmed, `LIVE_BASE_URL` secret set on Supabase, preview URLs switched off. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.1 Create & manage rides built on `main` from the spec (the owner chose not to use `humna-dev`'s version): wizard, map/search/routing, covers, manage + updates + automatic change notices, `events` migration with RLS/host limit, `push-fanout`. Tests: unit 14, pgTAP 19, functions 2. Fixed on the way: Dialog gained a content slot, `blockedBy()` helper for disabled-with-reason buttons, minus/calendar/clock icons, unique cover gradient ids, and a pre-existing bug where the **web build crashed at start-up** (notification listeners on web, F1.6). Verified in Chrome: wizard → search → 55 km route → review. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.1 deployed to the hosted project: events migration + `push-fanout`; access rules checked from outside. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.2 Discover, RSVP & share built on `main`: Discover + My rides, ride page with sticky RSVP bar, waitlist/approval rules in the database, host approvals, calendar + reminders, offline RSVP, `/r/CODE` share page on the Cloudflare Worker. Tests: unit 22, pgTAP 24 (DB total 164), functions 3, live 2. Verified host → rider flow in Chrome against the local database. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.2 deployed: migration `20261130000002` on the hosted project, `push-fanout` redeployed, `/r/CODE` share page live on Cloudflare; access rules checked from outside. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.3 Check-in & ride roles built on `main`: ride-day lobby, auto/QR/manual check-in, Lead/Sweep, Start ride with missing-rider names, `ride_started` notification. Tests: unit 9, pgTAP 24 (DB total 188), functions 1. Fixed on the way: lobby said “Turn on location” while GPS was still starting, and offered the host their own QR scanner. Verified rider and host flows in Chrome against the local database. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.3 deployed: migration `20261130000003` on the hosted project and `push-fanout` redeployed; access rules checked from outside. | Claude (AI-assisted, disclosed) |
| 2026-11-30 | F4.4 Live convoy sharing built on `main`: consent, LIVE pill, convoy screen, private never-stored position channel, caps and automatic ends. Tests: unit 22, pgTAP 28 (DB total 216), plus two-client checks against local Realtime. Fixed before release: removed riders kept receiving on an open channel; first position could be delayed 10 s; sign-out/restart timing races. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F4.4 deployed: migration `20261130000004` on the hosted project; access rules checked from outside. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F4.4 convoy migration deployed (see above). F4.5 convoy engine written and tested in `@dom/engine/convoy` (25 tests with bot scenarios); app side not started. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F4.5 app side built: engine loop, spoken/captioned alerts in en/ur, convoy bar states, Regroup/pulling-over pings, Lead-phone push (`convoy_alert`), own-incident override. Tests: engine 65, functions 47, app +12. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F4.5 `push-fanout` redeployed. Fixed a crash reported on a phone: the RideMode status strip picked three store values with one selector that built a new object every time, so zustand 5 re-rendered forever (“Maximum update depth exceeded”); regression test added. Known: Google sign-in on the hosted project needs the Google client secret pasted into the Supabase Google provider. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F1.2: email + password added as a backup to Google/phone (owner's decision): sign up, log in, emailed confirmation code, forgot password ([DEPLOY_EMAIL.md](DEPLOY_EMAIL.md)). Verified in Chrome against local Supabase with its test mailbox. Google sign-in now returns to Expo Go's `exp://` address (phone check pending). SOS texts no longer show a blank number for riders without a phone (`sos-dispatch` redeploy pending). | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F1.2: riders who sign in with email or Google can add their own mobile number (optional, skippable): onboarding profile step, Edit profile, and a Home reminder while it is missing. Stored in `profiles.contact_phone` (private, E.164, unverified; migration `20261201000001_contact_phone.sql`, pgTAP 8). Used only in emergency texts and the rider-down Call button; **never** used to match accounts for in-app alerts (that needs a phone-verified number). `sos-dispatch` reads it. Hosted ✅ 2026-12-01: migration applied and `sos-dispatch` redeployed; signed-out visitors are refused. Tests: app 570, DB 224, functions 48. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | Optional own-number feature deployed: migration `20261201000001` and `sos-dispatch` on the hosted project; access checked from outside. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F4.6 Quick messages built on `main`: 8 phrases, chips only when stopped, voice commands, Undo, spoken/bannered receiving with throttle, push for backgrounded riders. Tests: app 593, functions 49; two-client check on local Realtime. All of Phase 4 (F4.1–F4.6) is now built; none is ✅ until the device flows pass. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | **Simulated convoy** (dev builds only): the F1.7 bots now act as a live group on one phone. They appear in the convoy bar and engine (gap alerts, signal lost), can send quick messages and Regroup / pulling-over pings, and receive what the phone sends (logged in the Simulation menu). “Ride as bot N” makes the phone play that bot (its position and speed feed the ride screens, so “fall behind” / “crash” happen to you). Links: `dom://dev/bots?n=4&me=4`, `…/bot/2/say?phrase=fuel_stop`, `…/bot/2/ping?kind=regroup`. Bots now start 2.5 km into the route so “fall behind 1.5 km” always has room. Tests: app 623 (+18). **Found by running it:** spoken alerts read “You're convoy.dist.km behind the group” (a plural key looked up without a count; the old test used a stand-in translator, a new one uses the real translations in en and ur); RideMode crashed in the web build (battery listener, now guarded). Production bundle check: none of 9 markers. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | **Phase 5 started: F5.1 + F5.2 built.** Places database (`pois`, migrations `20261201000002/3`: `pois_nearby`, `next_poi_along_route`, `pois_bbox`, `poi_get`; pgTAP 0026, 14 tests; riders can read, nobody but the import job can write). `tools/poi-import` loads OpenStreetMap places for an area (real run: 293 places in central Islamabad/Rawalpindi; local DB only, hosted not loaded). Nearby tab (5 chips, radius, hide closed, list/map, empty/offline/no-location states), place detail, Call/Navigate with fallbacks, per-cell offline cache, RideMode quick-find now uses real places instead of a fixed sample. Opening hours are read from OSM `opening_hours` (unreadable ones say “Hours unknown”). Also fixed: 339 Urdu strings were double-encoded (mojibake) and now read correctly. Tests: app 667, functions 72, DB 238. Not yet: hosted migration + data load, Foursquare source, partner/community merge (F5.3), device check (RG-24). | Claude (AI-assisted, disclosed) |
| 2026-12-01 | F5.1 hosted ✅: migrations `20261201000002/3` applied and 488 OpenStreetMap places loaded (Islamabad, Rawalpindi, Murree road: 224 fuel, 191 hospital/clinic, 50 police, 16 tyre, 7 mechanic, 0 EV); signed-out visitors refused. `import.mjs --sql=FILE` writes a load script run with `supabase db query --remote -f`. Mechanic/tyre/EV coverage is thin, as expected: F5.3 community spots is the answer. | Claude (AI-assisted, disclosed) |
| 2026-12-01 | **F5.3 community spots built** (migration `20261201000004`, pgTAP 0027, 21 tests): riders add tyre/mechanic/fuel/EV spots (name, optional phone + note, GPS position; locked while moving; duplicates within 40 m offered first), others confirm (“unverified” until 3 different riders confirm) or report closed (3 distinct → hidden); you cannot confirm your own; 5 spots/day; basic abuse filter. Also the §14 addition: “Open now ✓ / Closed” check-ins within 150 m for ANY place (1/hour), shown for 3 h and beating the listed hours. Deleting an account keeps spots but forgets the author. Not done: photo upload (needs Storage + EXIF strip), offline queue for adding, wrong-location report button, profile contributions count (`my_spot_count()` exists), hosted migration. Moderation query: `select * from pois where source='community' order by created_at desc` in the Supabase SQL editor. | Claude (AI-assisted, disclosed) |
