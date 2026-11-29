# Agent brief: DOM

Coding agents read this file automatically (`CLAUDE.md` imports it). Humans should start with [README.md](README.md).

## What this is
DOM is a black/white/orange motorcycle companion app: ride tracking, group rides with live convoy, and safety (crash detection, SOS). It is also a CS3014 Applied HCI course project, so **every UI decision must trace to an HCI principle** ([docs/HCI_GUIDE.md](docs/HCI_GUIDE.md)).

## Before you write code
1. Read [docs/HANDOFF.md](docs/HANDOFF.md): current state, open items, what to do next.
2. Read [docs/PROGRESS.md](docs/PROGRESS.md) and pick the next feature (its dependencies must be ✅ or 🚧 with the needed parts built).
3. Read that feature's whole file in `docs/phases/…`. It is the spec: UX states, copy, technical design and checklists.
4. Follow the workflow in [CONTRIBUTING.md](CONTRIBUTING.md). Tick checklist items as they land and add a change-log line to PROGRESS.md.

## Stack (versions matter)
- Expo SDK 58, React Native 0.88, React 19.3, TypeScript 6, Expo Router (`apps/mobile/src/app`), NativeWind 4, Reanimated 4.
- pnpm 10 workspace + Turborepo; Node ≥ 22.18.
- Supabase: Postgres + PostGIS, Auth, Realtime, Edge Functions.
- Read `apps/mobile/AGENTS.md` before touching Expo APIs. Your training data is likely out of date for SDK 58; use `npx expo install` for native packages.

## Hard rules
- **Never commit secrets.**
  - `.env.local` is git-ignored.
  - Never put the DB password, `DATABASE_URL`/`DIRECT_URL`, or the secret/service-role key in the app or repo.
  - Only `EXPO_PUBLIC_*` values (URL + publishable key) belong in the app.
  - Never print secret values in logs or output.
- **Emergency numbers come only from `emergencyNumber()`** (`apps/mobile/src/lib/env.ts`). Non-prod builds must never dial 1122/130.
- **Safety features are never paywalled.** Never claim help is coming when it isn't (see HCI_GUIDE).
- **Use design tokens, never raw hex** (`@dom/tokens`; ESLint enforces it).
  - Text on orange is black.
  - Coloured text on plain backgrounds uses the `*Ink` tokens.
  - Status is always colour + icon + label.
- **Strings go in `src/locales/en` and `ur`**, with the same keys in both (a test checks this). Dev-only screens use `src/sim/devText.ts`.
- **Sensors (expo-location/expo-sensors) are read only through `src/sim/sensors.ts`** hubs (lint rule), so the simulator can replace them.
- **Dev-only code is stripped from production.** Require it behind an inline `process.env.EXPO_PUBLIC_APP_ENV !== 'prod'` check (see `src/app/_layout.tsx`). `pnpm bundle:check:prod` must pass.
- **New tables get RLS plus a pgTAP test** in `supabase/tests/`.
  - Private per-user data must be added to `public.delete_user_data()` so Delete account stays complete.
- **Edge Functions:** a pure `handler.ts` with injected dependencies, plus `handler.test.ts` (node:test). `index.ts` wires Supabase.
- **Hosted Supabase changes** (`db push`, function deploy, anything with `--remote`) affect the shared project. Ask the human first.
- **Keep the AI-use disclosure.** Every PROGRESS.md change-log line written with AI help ends with "(AI-assisted, disclosed)". This is a course integrity requirement. AI must not do the team's heuristic evaluations or pose as test participants.

## Git workflow (required)
- **Never commit or push to `main`.** `main` is the project owner's branch and only changes through reviewed pull requests.
- **Work on your human's own branch.**
  - Check what exists first: `git branch -a`.
  - If it doesn't exist yet, create it from the latest `main`: `git switch main && git pull && git switch -c <name>-dev`, for example `ayesha-dev`. Ask the human for the name if unsure.
  - Commit and push only to that branch: `git push -u origin <name>-dev`.
- **Commit as the human** (their own git name and email), never as the project owner.
- **When a feature is done**, open a pull request from that branch into `main` (`gh pr create --base main`) and let the owner review and merge. Before starting the next feature, sync your branch with the latest `main` (`git pull origin main`).

## Lessons from the 2026-11-29 review (read [docs/REVIEW_2026-11-29.md](docs/REVIEW_2026-11-29.md))
Unit tests that fake the database or the phone hid 8 bugs that made whole features fail. So:
- **Database writes need a real test.** Every new table or column the app writes needs a pgTAP test that runs the real migration (`pnpm test:db`). Never assume a column exists because a mock accepted it.
- **No `crypto.randomUUID()` in app code.** Hermes (the phone's JS engine) has no global `crypto`. Use `src/lib/random.ts`.
- **Check Expo APIs against the installed SDK's `.d.ts` files.** SDK 58 removed `expo-file-system`'s `readAsStringAsync`, and similar APIs only fail on a device.
- **Edge Functions never trust phone numbers, tokens or ids from the client.** Load them server-side for the signed-in user. Provider callbacks must be signature-checked (`_shared/twilioSignature.ts`).
- **Never report "sent" or "delivered" unless it is true.** Use `_shared/sms.ts`.
- **The SMS and live-page address comes from `LIVE_BASE_URL` / `EXPO_PUBLIC_LIVE_BASE_URL`.** Never hard-code a domain.
- **Import from `@dom/engine/<subpath>` in app code**, not the root: the root exports the dev-only simulator. `pnpm bundle:check:prod` catches this.
- **Text on a red (SOS) fill is white (`onSos`)**, never black.

## Definition of done for each change
`pnpm verify` green (lint + typecheck + all unit tests), plus whichever of these the change touches:
- database: `pnpm test:db`;
- Edge Functions: `pnpm test:functions`;
- dev-only code: `pnpm bundle:check:prod`.

Then commit (`feat(F1.6): …`) and push **to your own branch** (see Git workflow). The feature's docs and PROGRESS.md must be updated in the same push.

## Gotchas already solved (don't rediscover them)
- **Slow or IPv6-flaky network:**
  - export `NODE_OPTIONS="--network-family-autoselection-attempt-timeout=2000 --dns-result-order=ipv4first"`;
  - give pnpm `--config.fetch-timeout=120000 --config.fetch-retries=5`.
- **`supabase start` hangs or fails on missing images.** The CLI pins image versions from the linked project in `supabase/.temp/*-version` (git-ignored). Set them to images you already have, e.g. `rest-version` → `v16.6`. Start with `-x imgproxy,edge-runtime,supavisor` to skip what isn't needed.
- **Jest is Jest 30 with RNTL 14.**
  - `render`/`fireEvent` are async: always `await` them.
  - Use `toBeDisabled()` (not `toHaveAccessibilityState`).
  - Elements hidden from accessibility need `{ includeHiddenElements: true }`.
  - Reanimated is mocked in `jest.setup.js`.
  - `jest.mock` factories may only reference variables prefixed `mock…`.
- **Expo Router typed routes are on.** New routes are typed after Metro has run once.
- **Map (MapLibre), background location and auto-dial don't run in Expo Go.** They need an EAS development build (`eas build --profile development`).
- **The web build is the quickest end-to-end check without a phone:**
  1. `npx expo export -p web`;
  2. serve it as a SPA;
  3. drive it in headless Chrome over CDP (testIDs become `data-testid`).
  This is how F0.3, F1.7 and F1.2 were verified.
- **Local test riders** (no SMS sent): +92 300 0000001 and +92 300 0000002, code `123456` (TESTING.md).
