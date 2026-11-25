# DOM: Architecture

This document is the technical reference for every feature file. When a feature file says "see ARCHITECTURE §x", this is where to look.

---

## 1. System diagram

```
 ┌──────────────────────────── Mobile app (Expo / React Native, TypeScript) ────────────────────────────┐
 │  Expo Router screens ── features/* ── design system ── i18n (en, ur)                                   │
 │  Sensors: expo-location (+ background task), expo-sensors (DeviceMotion 50 Hz), haptics, speech        │
 │  packages/engine (pure TS): crashDetector · convoyEngine · rideStats · leanAngle · hazardConfidence    │
 │  Local data: expo-sqlite (offline queue, rides, parking, cached POIs) + its kv-store (prefs)            │
 │  Native module: auto-dial (Android ACTION_CALL)                                                         │
 └───────────────┬───────────────────────────────┬───────────────────────────────┬──────────────────────┘
                 │ HTTPS (supabase-js)            │ WebSocket (Realtime)          │ Tiles / routing
 ┌───────────────▼───────────────────────────────▼──────────────┐   ┌────────────▼─────────────────────┐
 │ Supabase                                                      │   │ MapTiler → self-hosted PMTiles   │
 │  Auth (phone OTP, Google, Apple)                              │   │ Valhalla (motorcycle routing,    │
 │  Postgres + PostGIS + pgvector + pg_cron, Row Level Security  │   │   map-matching)                  │
 │  Realtime: ride:{eventId} broadcast + presence                │   └──────────────────────────────────┘
 │  Storage: avatars, covers, ride images, hazard photos         │
 │  Edge Functions (Deno): sos-dispatch · push-fanout ·          │──► Expo Push (FCM/APNs)
 │    places-nearby · ai-assistant · revenuecat-webhook ·        │──► Twilio SMS (→ local PK aggregator)
 │    poi-import · tickets-checkout · live-track                 │──► Claude API (AI assistant)
 └───────────────────────────────────────────────────────────────┘──► RevenueCat · Payment provider (Safepay/PayFast)
                 │
 ┌───────────────▼──────────────┐
 │ apps/live (static web page)  │  ← SMS recipients open the live-tracking link (no app needed)
 └──────────────────────────────┘
```

## 2. Stack

| Layer | Choice | Notes |
|---|---|---|
| Language | TypeScript (strict) everywhere; Kotlin only for the auto-dial module | |
| App framework | **Expo SDK 58** (RN 0.88, React 19.3), **Expo Router** (routes in `src/app/`), EAS Build (development builds; Expo Go cannot run the native modules) | |
| Styling | NativeWind (Tailwind classes mapped to DOM tokens via CSS variables) | Tokens live in the shared package `packages/tokens` (`@dom/tokens`), see [F0.2](phases/phase-0-brand-design-system/F0.2-design-tokens-theme.md) |
| Motion and gestures | react-native-reanimated, **react-native-gesture-handler**, @shopify/react-native-skia | |
| Device APIs | expo-location, expo-task-manager, expo-sensors, expo-haptics, expo-keep-awake, expo-speech, expo-speech-recognition, expo-notifications, expo-contacts, expo-image-picker, expo-av (alarm sound), expo-linking | |
| Maps | @maplibre/maplibre-react-native, MapTiler vector tiles to start, self-hosted Protomaps PMTiles later | Custom style JSON `assets/map/dom-dark.json` |
| Routing | Valhalla (`motorcycle` costing; `trace_attributes` for snapping GPS to roads) | Hosted to start, self-hosted later |
| Server state | @tanstack/react-query + supabase-js | |
| Client state | Zustand | |
| Storage | expo-sqlite (queue, local data) + `expo-sqlite/kv-store` (preferences); expo-secure-store (tokens, contacts cache) | One storage engine; secrets encrypted |
| Backend | Supabase (Postgres 15+, PostGIS, pgvector, pg_cron) | |
| Push | expo-notifications + Expo Push service | Android channels; iOS Critical Alerts entitlement |
| SMS | Twilio via the `sos-dispatch` Edge Function | Swap for a local PK aggregator later |
| AI | Claude via the `ai-assistant` Edge Function (`claude-sonnet-5-5` for chat, `claude-haiku-5-5` for drafting) | Read the `claude-api` skill before implementing |
| Billing | RevenueCat (subscriptions); Safepay or PayFast (event tickets) | |
| Quality | Jest + React Native Testing Library, Maestro (E2E), pgTAP (database/RLS), `deno test` (functions), ESLint, Prettier, Sentry, PostHog | |
| Localisation | i18next + expo-localization: English and Urdu (right-to-left) | |
| Monorepo | pnpm workspaces + Turborepo | |

## 3. Repository layout

```
dom/
  apps/
    mobile/
      src/app/                  Expo Router routes (SDK 58 convention)
        (onboarding)/           welcome, sign-in, profile, bike, contacts, permissions, tutorial
        (tabs)/                 home, rides, ride (centre), nearby, you
        ride/                   pre-ride, ridemode, summary/[id]
        event/                  [id], create/*, manage/[id], lobby/[id]
        place/[id].tsx
        sos/                    countdown, status/[incidentId], manual
        settings/*
      src/
        design/                 theme.ts (ThemeProvider/useTheme over @dom/tokens), components/*, icons/*
        features/<feature>/     screens, hooks, components, api.ts, store.ts, __tests__/
        lib/                    supabase.ts, queryClient.ts, i18n.ts, analytics.ts, offlineQueue.ts, permissions.ts
        sim/                    simulation harness (F1.7) and Study Mode (F8.1)
      modules/auto-dial/        local Expo module (Kotlin + TS bindings)
      e2e/flows/<area>/*.yaml   Maestro flows (tagged `regression`, `RG-xx`)
      assets/                   fonts, brand, sounds, map styles
    live/                       static live-tracking page (Vite + MapLibre GL JS)
  packages/
    tokens/                     @dom/tokens (F0.2): colours (dark + Sun), type, spacing, targets, radius, glow, motion,
                                contrast utils + allowed pairs, Tailwind/NativeWind preset, MapLibre style generator.
                                Pure TS (no React), shared by apps/mobile, apps/live and tooling. CONTRAST.md is generated here.
    engine/                     pure TS logic, no React Native imports, 100% unit-tested
      src/crash/  src/convoy/  src/ride/  src/lean/  src/hazard/  src/geo/
      fixtures/                 recorded GPS and sensor traces (JSON)
    shared/                     shared types (DB types generated by `supabase gen types`), zod schemas
  supabase/
    migrations/                 numbered SQL migrations
    functions/<name>/           Edge Functions (Deno) + *.test.ts
    tests/                      pgTAP tests (RLS, PostGIS queries)
    seed.sql                    dev seed; seed_study.sql (Study Mode)
  assets/brand/                 GENERATED brand assets + brand.json + BRAND_SHEET.md (F0.1) — never hand-edit
  assets/fonts/                 font files with their licences (Michroma for the wordmark)
  assets/map/                   GENERATED MapLibre styles dom-dark.json / dom-sun.json (from @dom/tokens; `{MAPTILER_KEY}` placeholder)
  tools/brand/                  brand asset pipeline (build.mjs) + asset tests (F0.1)
  docs/                         you are here
```

## 4. Data model (Postgres / PostGIS)

All tables use `id uuid primary key default gen_random_uuid()` and `created_at timestamptz default now()`. Locations are `geography(Point,4326)` and routes are `geography(LineString,4326)`. Every table has **row-level security (RLS) enabled**.

| Table | Key columns | Feature |
|---|---|---|
| `profiles` | user_id (=auth.uid), display_name, avatar_url, home_city, units, language, is_public | F1.2/F1.4 |
| `bikes` | owner_id, make, model, year, cc, fuel_type (petrol/ev), tank_l / battery_kwh, range_km, odometer_km, is_primary | F1.4 |
| `emergency_contacts` | user_id, name, phone_e164, relationship, sms_enabled, sort | F1.5 |
| `user_safety_settings` | user_id, crash_detection_enabled, sensitivity (low/med/high), auto_dial_enabled, emergency_number_override, region | F1.3/F3.x |
| `activities` | user_id, bike_id, started_at, ended_at, distance_m, moving_s, avg_kmh, max_kmh, elev_gain_m, polyline (encoded), path geography, visibility, privacy_trim_m, event_id? | F2.1/F2.5 |
| `follows`, `revs`, `comments` | follower/followee; activity_id + user_id | F7.1 |
| `clubs`, `club_members` | slug, name, cover, owner_id, plan; role (owner/admin/member) | F7.2 |
| `events` | host_id, club_id?, title, description, cover_url, starts_at, meet_point geography, meet_label, destination, route geography, distance_m, pace (chill/steady/spirited), bike_class, capacity, visibility (public/unlisted/private), approval_required, status (draft/published/live/ended/cancelled), share_code, price_pkr? | F4.1 |
| `event_attendees` | event_id, user_id, status (going/maybe/waitlist/pending/declined/left), role (rider/lead/sweep/marshal), checked_in_at | F4.2/F4.3 |
| `event_updates` | event_id, author_id, body | F4.1 |
| `convoy_sessions` | event_id, user_id, sharing_started_at, expires_at, stopped_at | F4.4 |
| `incidents` | user_id, type (crash/manual), status (countdown/dispatched/cancelled/resolved), location, started_at, resolved_at, event_id? | F3.2 |
| `incident_actions` | incident_id, kind (push/sms/call/live_link/false_alarm_notice), target, status (queued/sent/delivered/failed), meta jsonb, at | F3.2/F3.4 |
| `live_tracks` | incident_id or beacon_id, token (random), expires_at | F3.5/F7.7 |
| `pois` | source (osm/fsq/community/partner), source_id, category (fuel/mechanic/tyre/ev/hospital/police), name, phone, location, address, opening_hours, verified_at, partner_tier | F5.1 |
| `community_spot_reports` | poi_id, user_id, kind (confirm/closed/wrong_location) | F5.3 |
| `parking_spots` | user_id, location, note, photo_url, saved_at (also kept locally) | F5.4 |
| `hazards`, `hazard_confirmations` | category, severity, location, heading, photo_url, status, confidence, expires_at; hazard_id, user_id, kind (present/cleared) | F6.1/F6.2 |
| `maintenance_records`, `maintenance_reminders`, `fuel_logs` | bike_id, type, odometer_km, cost_pkr, performed_at; interval_km/days, next_due_*; litres, cost, odometer | F6.3 |
| `ai_threads`, `ai_messages`, `kb_chunks` | user_id, bike_id; role, content, safety_flag; embedding vector(1024), source_url | F6.4 |
| `subscriptions` | user_id or club_id, entitlement (pro/crew), status, expires_at (mirrors RevenueCat) | F7.3 |
| `tickets`, `payouts` | event_id, user_id, amount_pkr, status, provider_ref | F7.4 |
| `push_tokens` | user_id, token, platform | F1.6 |

**Spatial indexes:** `create index on pois using gist(location)`. The same applies to `hazards`, `events.meet_point` and `parking_spots`.
**Nearest-N queries:** `order by location <-> ST_MakePoint(lng, lat)::geography limit n` (longitude comes first).

## 5. Realtime

| Channel | Payload | Notes |
|---|---|---|
| `ride:{eventId}` broadcast `pos` | `{uid, lat, lng, speed, heading, acc, ts}` every 3 s while moving (10 s while stopped) | **Never stored.** Only checked-in attendees with an active `convoy_session` may join; enforced by Realtime authorisation (RLS on `realtime.messages`). |
| `ride:{eventId}` broadcast `ping` | `{uid, kind: regroup/pulling_over/ok/sos, ts}` | F4.5 / F3 |
| `ride:{eventId}` presence | `{uid, role, battery}` | Online/offline indicator |
| `live:{token}` broadcast | position updates for the live-tracking web page | F3.5 / F7.7 |

## 6. Edge Functions

| Function | Trigger | Does |
|---|---|---|
| `sos-dispatch` | App calls it when an incident is dispatched | Inserts `incident_actions`; sends pushes to convoy members and SMS to contacts (Twilio); creates the `live_tracks` token; **idempotent per incident** |
| `push-fanout` | App (Lead device) or database trigger | De-duplicated push send (key = ride + rider + state) |
| `places-nearby` | App | PostGIS nearest-N by category, merged with community/partner listings, cached response |
| `poi-import` | pg_cron weekly / manual | Imports the OSM (Geofabrik Pakistan) and Foursquare OS Places extracts, filters categories, upserts `pois` |
| `ai-assistant` | App | Claude call with a structured output schema, RAG over `kb_chunks`, safety post-check, rate limit per tier |
| `revenuecat-webhook` | RevenueCat | Mirrors entitlements into `subscriptions` |
| `tickets-checkout` / `tickets-webhook` | App / payment provider | Creates a payment session and confirms the ticket |
| `live-track` | Web page | Exchanges a token for read access to `live:{token}`; checks expiry |

## 7. Environments and secrets

| Env | Backend | Emergency number | Notes |
|---|---|---|---|
| `local` | `supabase start` (Docker) | **Test number** | Seeded with `seed.sql` |
| `dev` | Supabase project `dom-dev` | **Test number** | EAS development build |
| `study` | Supabase project `dom-study` | **Test number** | Study Mode build for D5 sessions (F8.1) |
| `prod` | Supabase project `dom-prod` | 1122 / 130 (region rule) | Store builds only |

Secrets live in `.env.*` files (never committed) and in Supabase function secrets:

| Variable | Notes |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Safe in the app (RLS enforces access). `DATABASE_URL` / `DIRECT_URL` and the secret key are server-side only: CLI, migrations, Edge Functions. Never in `apps/mobile`. |
| `EXPO_PUBLIC_MAPTILER_KEY`, `EXPO_PUBLIC_VALHALLA_URL` | |
| `EXPO_PUBLIC_APP_ENV` | Drives the emergency-number guard |
| `TWILIO_*`, `ANTHROPIC_API_KEY`, `REVENUECAT_*`, `PAYMENTS_*` | Server-side only |

## 8. Conventions

- **One folder per feature** under `src/features/`. Screens stay thin; logic goes in hooks and in `packages/engine`.
- **Every interactive element must have** `accessibilityRole`, `accessibilityLabel`, a hit target of at least 48 dp, and a visible focus style on web.
- **No hard-coded strings.** All copy goes through i18n keys (`t('ride.summary.saved')`).
- **No raw colours.** Use tokens only. A lint rule bans hex literals outside `packages/tokens/`. A colour combination not listed in `packages/tokens/src/pairs.ts` must be added there first, and the contrast test decides whether it is allowed.
- **Every network mutation goes through the offline queue.** Each one carries a client-generated UUID so the server can safely ignore duplicates.
- **Every screen implements these states:** default · loading (skeleton) · empty · error (plain language + a way to recover) · offline · success. This comes from the prototype lecture.
- **Commits** follow `feat(F2.3): swipe-down regroup gesture` so they trace back to feature IDs.
- **Branches** are named `feature/F2.3-ridemode-gestures`.

## 9. Offline and sync

1. Eligible actions (save ride, report hazard, save parking, RSVP, maintenance record) are written locally first with a `client_id` UUID and status `pending`.
2. The queue retries with bounded exponential backoff once connectivity returns. Server inserts use `on conflict (client_id) do nothing`.
3. The UI always tells the user which state the action is in:
   - "Saved on phone · will send when online"
   - "Sending…"
   - "Sent ✓"
   It never says "submitted" while the action is only stored locally.
4. **The SOS path never waits on the queue:**
   - It tries the network immediately.
   - If there is no data connection, it falls back to the native SMS composer (pre-filled message, user taps Send) and the dialer.
   - It logs what happened in `incident_actions`.

## 10. Security and privacy

- **Row-level security on every table.** Users only read and write their own rows. Event data is visible to attendees. Public events are discoverable.
- **Live positions are never persisted.**
- **Retention:**

  | Data | Kept for |
  |---|---|
  | Incident locations | 30 days |
  | Hazards | Until their expiry |
  | `live_tracks` | Expire after 2 hours (SOS) or when the ride ends (Beacon) |

- **Privacy zones** trim the first and last N metres of a shared activity's polyline. This is done on the server.
- **Notifications** never show precise coordinates on the lock screen unless the user opts in.
- **Rate limits** on the AI, SOS and report endpoints. All input is validated with zod in the app and in Edge Functions.
- **Phone numbers and bike registration numbers are private by default.**

## 11. Performance and battery budgets

| Item | Budget |
|---|---|
| GPS while recording | `Accuracy.BestForNavigation` while moving. After 60 s stationary, drop to balanced accuracy with a 10 s interval. |
| Motion sensors | 50 Hz **only while a ride is active and crash detection is on** |
| Battery target | ≤ 8% per hour on a mid-range Android phone during RideMode with convoy sharing on (measure in F8.4) |
| Cold start | ≤ 2.5 s to an interactive Home on a mid-range Android phone |
| RideMode frame rate | 60 fps; no layout jank when convoy updates arrive |

## 12. Error handling

- Messages are written in plain language, say where the problem is, give the next step, and keep the user's input (Nielsen #9, prototype lecture).
- Sentry captures exceptions. **Personal data (PII) and precise location are scrubbed in `beforeSend`.**
- Feature flags (a remote `app_config` table) allow risky features to be switched off remotely, e.g. lowering crash sensitivity across all devices.
