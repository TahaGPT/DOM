<!-- Copy this file to docs/phases/<phase-folder>/F<phase>.<n>-<slug>.md. The relative links below (../../HCI_GUIDE.md etc.) resolve from that location. Then add the feature to PROGRESS.md and its RG flow to TESTING.md. -->
# F<phase>.<n> — <Feature name>

| Field | Value |
|---|---|
| **Status** | ⬜ To do  <!-- ⬜ To do · 🚧 In progress · ✅ Done (YYYY-MM-DD) · ⛔ Blocked (reason) --> |
| **Phase** | <n> — <phase name> |
| **Priority** | Must / Should / Could |
| **Tier** | Free / Pro / Crew / Internal |
| **Depends on** | F… |
| **Serves** | Requirements R…, journeys J…, course deliverables D… |
| **Regression flow** | RG-xx |

## 1. What & why
Explain in plain language what the rider or organiser gets and which problem it solves. Someone new to the project should understand it without opening any other file.

## 2. User stories
- As a **<user>**, I want **<goal>** so that **<benefit>**.

## 3. HCI principles applied
| Decision | Principle (source) |
|---|---|
| … | … (see [HCI_GUIDE](../../HCI_GUIDE.md)) |

## 4. Scope
**In:** …
**Out (and where it goes instead):** …

## 5. UX specification
### Screens
### States
| State | What the user sees |
|---|---|
| Default | |
| Loading | |
| Empty | |
| Error | |
| Offline | |
| Success | |
### Copy (English; Urdu goes in i18n)
### Accessibility notes

## 6. Technical design
### Files / modules
### Data model
### APIs / Edge Functions / Realtime
### Algorithm / logic
### Libraries

## 7. Acceptance criteria
- [ ] Given … when … then …

## 8. Implementation checklist
- [ ] …

## 9. Unit tests
- [ ] `path/to/file.test.ts` — <case>

## 10. Integration / E2E tests
- [ ] `apps/mobile/e2e/flows/<area>/<flow>.yaml` (tags: regression, RG-xx) — <journey>

## 11. Whole-app regression (after merge)
- [ ] `pnpm verify` green (lint, typecheck, unit, db, functions, e2e:regression)
- [ ] RG-xx added to the suite and marked ✅ in [TESTING.md](../../TESTING.md#4-whole-app-regression-suite)
- [ ] No earlier RG flow regressed (list any that were touched and re-verified)

## 12. Definition of Done
- [ ] All checklists above ticked · HCI review checklist ticked for new screens · i18n en+ur · PROGRESS.md updated

## 13. Risks & open questions
- …
