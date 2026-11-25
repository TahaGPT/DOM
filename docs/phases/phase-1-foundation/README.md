# Phase 1: Foundation

**Goal:** a running Expo app connected to Supabase, where a rider can:
- sign up,
- go through onboarding (profile, bike, emergency contacts, permissions explained before they're requested),
- move around the 5-tab shell with an SOS pill visible on every screen.

It also includes the **developer simulation harness**. You can't test GPS rides, convoys or crashes from a desk without it.

**Why now:** every later feature needs auth, the bike profile, emergency contacts (for SOS), permissions and navigation. Emergency contacts and safety settings are collected here so the safety features in Phase 3 have what they need.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F1.1](F1.1-project-setup-tooling.md) | Project setup & tooling (monorepo, Expo, Supabase, CI, tests, i18n, offline queue) | Must | — | 🚧 built; device/accounts pending |
| [F1.2](F1.2-authentication.md) | Authentication (phone OTP, Google, Apple) | Must | F1.1 | ⬜ |
| [F1.3](F1.3-onboarding-permissions.md) | Onboarding & permission primers | Must | F1.2, F1.4, F1.5, F0.3 | ⬜ |
| [F1.4](F1.4-profile-garage.md) | Profile & garage (bikes) | Must | F1.2, F0.3 | ⬜ |
| [F1.5](F1.5-emergency-contacts.md) | Emergency contacts | Must | F1.2, F0.3 | ⬜ |
| [F1.6](F1.6-navigation-shell-sos-pill.md) | Navigation shell, global SOS pill, deep links, push tokens | Must | F1.2, F0.3 | ⬜ |
| [F1.7](F1.7-dev-simulation-harness.md) | Developer simulation harness (mock GPS, sensor playback, test emergency number) | Must | F1.1 | ⬜ |

Suggested order: F1.1 → F1.7 → F1.2 → F1.6 → F1.4 → F1.5 → F1.3. Onboarding comes last because it assembles the others.

## Exit criteria
- [ ] A new user can complete J1 (sign up → bike → contact → onboarding done) in ≤ 3 min on a real device
- [ ] RLS tests prove users can't read each other's bikes or contacts
- [ ] The simulation harness can play a GPS trace on a dev build
- [ ] RG-03 … RG-08 are green

## Phase test gate
`pnpm verify` green with RG-01 to RG-08.
