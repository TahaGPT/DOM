# Contributing to DOM

## Setup
```bash
corepack enable pnpm          # pnpm version is pinned in package.json ("packageManager")
pnpm install
cp apps/mobile/.env.example apps/mobile/.env.local   # fill in values; never commit .env files
pnpm exec supabase start      # local backend (Docker). Copy the API URL + publishable key into .env.local
```
Node ≥ 22.18 is required: the pure-TS packages run their `.ts` sources directly.

## Daily commands
| Command | What it does |
|---|---|
| `pnpm verify` | lint + typecheck + every unit test (run before every push) |
| `pnpm test:db` | pgTAP database tests (needs `supabase start`) |
| `pnpm db:push` / `pnpm db:status` | Apply / list migrations on the **hosted** project (needs `supabase login` + `supabase link --project-ref yzejwrpxgirjgtfmtizw` once). Supabase CLI 3.x targets the **local** database unless `--remote` is given, so a plain `supabase db push` never reaches the cloud. |
| `pnpm bundle:check` | Metro bundle for Android + web: catches resolution/config breakage without a device |
| `pnpm start` (or `pnpm start:clear`, `pnpm start:tunnel`) | Expo dev server for the app, runnable from the repo root. Never run `npx expo start` in the repo root itself: it serves an empty default project and the phone gets `UnexpectedServerError`. Inside `apps/mobile`, `npx expo start` is fine. |
| `pnpm start:offline` | Same, but without calling Expo's account API. Use it when the phone shows `UnexpectedServerError` / HTTP 500 and `npx expo whoami` fails: a broken Expo login session (or an Expo API outage) makes every manifest request fail while you are logged in. |
| `pnpm e2e:regression` | Maestro regression flows (device/emulator + dev build) |

## Workflow (one feature at a time)
1. Pick the next ⬜ feature in `docs/PROGRESS.md` whose dependencies are ✅. Set it to 🚧 there and in the feature file.
2. Branch: each teammate works on their **own branch** (`<name>-dev`, created from the latest `main`) and never pushes to `main`. Finished features reach `main` through a pull request that the owner reviews and merges.
3. Work through the feature file's checklists, ticking `- [ ]` → `- [x]` as items land.
4. Commits: `feat(F2.3): swipe-down regroup gesture`, `fix(F1.1): …`, `docs: …`, `test(F2.3): …`.
5. Before merging: `pnpm verify` green, the feature's E2E flow tagged `regression`, the HCI review checklist (docs/HCI_GUIDE.md §9) ticked for new screens.
6. Mark ✅ in the feature file and PROGRESS.md, with a change-log line.

## Rules the tooling enforces
- **No raw hex colours** outside `packages/tokens` (ESLint) → use tokens / token classes.
- **No hard-coded UI text** in JSX (ESLint) → `src/locales/{en,ur}` + `t()`; English and Urdu must have the same keys (unit test).
- **Emergency numbers** come only from `emergencyNumber()` in `apps/mobile/src/lib/env.ts`; non-prod builds always get the test number (unit test).
- **Telemetry** never contains location, phone numbers or emails (`src/lib/privacy.ts`, unit-tested).
- Mutations that must survive bad signal go through the **offline queue**. SOS never does (F3.2).
