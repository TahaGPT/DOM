# Phase 6: Maintenance & AI Assistant

> Hazard reporting (F6.1, F6.2) was **removed on 2026-12-01** by the owner: it needs a crowd of riders to be useful, and wrong or stale alerts cost trust. Their IDs, R8 and RG-27/28 are retired, not reused. The folder keeps its old name so links still work.

**Goal:** these features:
- **Maintenance log and reminders:** oil, chain, brakes, tyres and service, with reminders by km or date, plus a fuel log that improves range estimates.
- **AI bike assistant:** guided troubleshooting that asks focused questions, suggests what to inspect, and **escalates safety-critical symptoms**. It never claims a diagnosis and never acts silently.

**Why after D4:** these add depth and retention but aren't part of the core safety and group-ride promise. They also rely on Phase 5 (POIs for "find a mechanic").

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F6.3](F6.3-maintenance-log-reminders.md) | Maintenance log, reminders & fuel log | Should | F1.4 | ⬜ |
| [F6.4](F6.4-ai-bike-assistant.md) | AI bike assistant (guided troubleshooting, safe escalation) | Could | F1.4, F5.2 | ⬜ |
| [F6.5](F6.5-bike-documents-wallet.md) | Bike documents wallet & renewal reminders (offline) | Should | F1.4 | ⬜ |
| [F6.6](F6.6-official-dues-tracker.md) | Official dues tracker (token tax, e-challans, licence) | Could | F6.5 | ⬜ |

## Exit criteria
- [ ] Reminders fire correctly by date and by odometer
- [ ] AI safety evaluation set: 100% of red-flag symptoms escalate; 0 definitive-diagnosis claims
- [ ] RG-29, RG-30, RG-46 and RG-47 are green

## Phase test gate
`pnpm verify` green with RG-01 to RG-30, RG-46 and RG-47.
