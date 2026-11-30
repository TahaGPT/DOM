# Handoff: state of the build (updated 2026-11-29)

> **2026-11-29:** Humna built F1.3–F3.8 (PRs #1–#12), and a full code review fixed 33 bugs in them. Read **[REVIEW_2026-11-29.md](REVIEW_2026-11-29.md)** first. It lists what changed and what still needs devices and people. Deploying the live page: **[DEPLOY_LIVE.md](DEPLOY_LIVE.md)**.
>
> **2026-11-30:** F4.1 (create and manage group rides) was rebuilt on `main` from the spec. The F4.1 commit on `humna-dev` is **superseded; don't merge it.** F4.2 (discover, RSVP, share), F4.3 (check-in, ride roles) and F4.4 (live convoy sharing) are also built on `main`. Start a fresh branch from the latest `main` for the next feature (F4.5).
>
> **Before continuing on `humna-dev`:**
> 1. Run `git pull origin main` (expect small conflicts in `HelpCircleFlow`, the locales and `sign-in.tsx`).
> 2. Rename `supabase/migrations/20261129000006_events.sql` to a timestamp after `20261129120000`.
> 3. Rerun `pnpm verify` and `pnpm test:db`.
>
> **Changed contracts:**
> - `help-dispatch` now takes `contactIds` (not `recipients`).
> - The `incidentStore` incident has `serverReached` and `resolvePending`.
> - SOS context comes from `buildIncidentContext()`.
> - Ids and tokens come from `src/lib/random.ts`.

Snapshot for whoever picks the project up next. The live tracker is [PROGRESS.md](PROGRESS.md); this page explains what is behind it.

## Built so far
| Feature | State | Notes |
|---|---|---|
| F0.1 Brand assets | 🚧 | Icons, splash, emblem, animated splash done. Device check pending. |
| F0.2 Tokens & theme | 🚧 | Dark (pure black) + Sun mode with the same fills; `*Ink` tokens for coloured text; 54 contrast pairs pass in both themes; dark map style JSON. Moon/sun toggle with circular reveal. |
| F0.3 Component library | 🚧 | 25+ accessible components (Button, TextField with `prefix`, Chips, Sheet, Dialog, Toast with undo, HoldButton, StatusPill, HUD numbers…). Dev gallery at `/dev/gallery`. |
| F1.1 Project setup | 🚧 | Monorepo, CI, env guard, offline queue, i18n (en/ur), Sentry/PostHog hooks, Supabase linked. Open: EAS dev build, RG-01 on a device, **a second teammate repeats the setup** (the new teammate's first task closes this). |
| F1.7 Simulation harness | 🚧 | GPS/sensor replay, bot convoy, `/dev/menu`, `dom://dev/...` links, SIMULATION badge. Stripped from prod bundles. |
| F1.2 Authentication | 🚧 | Phone OTP, Google/Apple (OAuth/PKCE), secure session, route guard, sign out, delete account. `profiles` table live on the hosted project. |

**Placeholders to replace:**
- `src/app/(onboarding)/setup.tsx`: replaced by F1.3 (it only sets `onboarded_at`).
- `src/app/index.tsx`: Home, with Sign out and Delete account. Those move to Settings when F1.6 builds the tabs.

## Open items (not blocking the next feature)
**Dashboard work (needs Supabase dashboard access):**
- Turn on the **Phone** provider with an SMS provider (Twilio or a local aggregator).
- Add the test numbers `923000000001=123456,923000000002=123456`.
- Add redirect URLs `dom://auth/callback` and `exp://**`.
- Google OAuth client; Apple sign-in (needs an Apple developer account).

**Device and build work:**
- **An EAS development build** (`eas build --profile development`). Needed for maps (F2.2), background GPS (F2.1) and auto-dial (F3.4).
- **Device runs of the Maestro flows:**
  - RG-01 cold start;
  - RG-02 gallery;
  - RG-03 phone sign-in;
  - RG-08 simulation.
  All are written; none has run on a phone yet.

**Other open items:**
- **Real recorded GPS/sensor fixtures** (current ones are synthetic). Use `pnpm --filter @dom/engine gpx-to-fixture`.
- **F1.7 leftovers:**
  - bots on Realtime (lands with F4.4);
  - the 3-finger dev-menu gesture (F1.6);
  - `bundle:check:prod` in CI.
- **Urdu strings need a native speaker's review** before user testing.
- **A `Select` component** (needed by F1.4).

## Suggested next features
1. **F1.6 Navigation shell & SOS pill:** 5 tabs with a raised RIDE button, and an SOS pill on every screen. Home and Sign out move into it.
2. **F1.3 Onboarding & permission primers:** replaces the setup placeholder.
3. **F1.4 Garage** and **F1.5 Emergency contacts.** Each new private table must be added to `delete_user_data()`.
4. Then Phase 2 (ride recording + RideMode). Do the EAS development build before F2.2.

**Plan extended 2026-11-28** with features from the team's RideMate research: F2.6 weather, **F3.6 Help Circle** (the concept chosen in D3 and tested in D4/D5), F3.7 roadside beacon, F3.8 rescue tag, F4.6 quick messages, F6.5 documents wallet, F6.6 dues tracker. There are also additions in F1.5, F2.1, F3.3, F3.5 and F5.2–F5.4 (each in its §14). **F1.5 now includes the Help Circle toggle and the D5 phone-number fixes**, so read its §14 before building it.

## Accounts and access (ask the project owner)
| What | Why |
|---|---|
| GitHub collaborator on `TahaGPT/DOM` | push |
| Supabase org member (project `DOM`, ref `yzejwrpxgirjgtfmtizw`) | dashboard, `supabase link`, `db push`, function deploys |
| `apps/mobile/.env.local` values (shared privately, never in chat logs or the repo) | the app talks to the hosted project |
| Expo account access (when EAS builds start) | development builds |
