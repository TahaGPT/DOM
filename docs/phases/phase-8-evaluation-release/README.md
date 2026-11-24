# Phase 8: Evaluation Readiness & Store Release

**Goal:**
- Make the app ready to be **evaluated honestly (D5)** and **released (stores)**.
- **Study Mode** gives usability sessions a clean, identical, simulated starting point with timing logs.
- A full **accessibility audit** feeds the D5 issue register.
- The **D5 evaluation kit** provides templates and protocol for the team's own expert inspection and user tests.
- **Release hardening** covers privacy policy, store declarations, performance and battery.

**Timing note:** F8.1 Study Mode and F8.3 kit should be ready **before D5 sessions start**. They can be built right after the D4 cut (Phase 5), in parallel with Phase 6.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F8.1](F8.1-study-mode.md) | Study Mode (seeded clean state, simulations, task logging, CSV export) | Must | F1.7, Phase 5 | ⬜ |
| [F8.2](F8.2-accessibility-audit.md) | Accessibility audit (automated + keyboard + screen reader) and fixes | Must | Phase 5 | ⬜ |
| [F8.3](F8.3-d5-evaluation-kit.md) | D5 evaluation kit (templates; the team performs the evaluation) | Must | F8.1 | ⬜ |
| [F8.4](F8.4-store-release-hardening.md) | Store release hardening | Must | Phases 0–7 | ⬜ |

## Exit criteria
- [ ] Study build installed on test devices; reset → identical state verified twice
- [ ] Accessibility findings merged into the **same** issue register as the heuristic findings
- [ ] D5 Part A and Part B completed **by the team** with real participants; the AI-use note filled in
- [ ] D6 fixes trace to D5 findings
- [ ] Store builds pass review; RG-38 … RG-40 green

## Phase test gate
`pnpm verify` green with **all RG-01 to RG-40** → tag `v1.0.0`.
