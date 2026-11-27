# DOM — Ride together. Ride safe.

DOM is a premium mobile companion app for motorcyclists. It brings together:
- **Ride tracking**, like Strava.
- **Group-ride events**, like Luma.
- **A safety layer**: crash detection with SOS, alerts when a rider falls behind or races ahead in a group ride, and nearest petrol pump, mechanic, tyre shop, EV charger or hospital.
- **RideMode**: a gesture- and audio-first screen for use while riding.

DOM is also our **CS3014 Applied HCI** semester project. Every screen has to follow the course's HCI principles and survive the D4 prototype review and the D5 expert and user evaluation.

> **Status:** foundation in progress. Brand assets, design tokens and the app/backend scaffold are built (see PROGRESS.md).
> The live state of the build is in **[docs/PROGRESS.md](docs/PROGRESS.md)**. New to the project? Read **[docs/HANDOFF.md](docs/HANDOFF.md)** first. Coding agents: **[AGENTS.md](AGENTS.md)**.

---

## Getting started (code)

See **[CONTRIBUTING.md](CONTRIBUTING.md)**: `corepack enable pnpm && pnpm install && pnpm verify`.

## Start here (reading order)

| # | Document | What it tells you |
|---|---|---|
| 1 | [docs/PRODUCT_OVERVIEW.md](docs/PRODUCT_OVERVIEW.md) | What DOM is, who it's for, every feature, decisions already made |
| 2 | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Tech stack, repo layout, data model, backend services, conventions |
| 3 | [docs/HCI_GUIDE.md](docs/HCI_GUIDE.md) | Design rules every screen must follow (from the course slides) and requirements R1–R8 |
| 4 | [docs/TESTING.md](docs/TESTING.md) | How we test: unit, end-to-end, the **app-wide regression suite**, devices, accessibility |
| 5 | [docs/BUSINESS_MODEL.md](docs/BUSINESS_MODEL.md) | Free / DOM Pro / DOM Crew tiers and other revenue streams |
| 6 | [docs/PROGRESS.md](docs/PROGRESS.md) | **Master checklist**: Done / In progress / To do |
| 7 | [docs/phases/](docs/phases/) | The build, phase by phase, with one self-contained file per feature |
| 8 | [docs/templates/FEATURE_TEMPLATE.md](docs/templates/FEATURE_TEMPLATE.md) | Template for adding a new feature file |

---

## Phase map

| Phase | Theme | Folder | D4 prototype? |
|---|---|---|---|
| 0 | Brand & design system | [phase-0-brand-design-system](docs/phases/phase-0-brand-design-system/README.md) | ✔ |
| 1 | Foundation (setup, auth, onboarding, garage, contacts, nav, simulator) | [phase-1-foundation](docs/phases/phase-1-foundation/README.md) | ✔ |
| 2 | Ride recording & RideMode | [phase-2-ride-ridemode](docs/phases/phase-2-ride-ridemode/README.md) | ✔ |
| 3 | Safety: crash detection, SOS, auto-dial | [phase-3-safety](docs/phases/phase-3-safety/README.md) | ✔ |
| 4 | Group rides & live convoy | [phase-4-group-rides-convoy](docs/phases/phase-4-group-rides-convoy/README.md) | ✔ |
| 5 | Nearby services & parking | [phase-5-nearby-parking](docs/phases/phase-5-nearby-parking/README.md) | ✔ (D4 cut line) |
| 6 | Hazards, maintenance, AI assistant | [phase-6-hazards-maintenance-ai](docs/phases/phase-6-hazards-maintenance-ai/README.md) | |
| 7 | Social & monetisation (Pro / Crew) | [phase-7-social-monetisation](docs/phases/phase-7-social-monetisation/README.md) | |
| 8 | Evaluation readiness & store release | [phase-8-evaluation-release](docs/phases/phase-8-evaluation-release/README.md) | Study Mode is needed before D5 |

---

## How to implement a feature (follow this every time)

1. **Pick.** In [PROGRESS.md](docs/PROGRESS.md), take the next ⬜ feature whose dependencies are all ✅.
2. **Claim it.** Change its status to 🚧 in PROGRESS.md *and* in the feature file's header.
3. **Read the whole feature file**: what & why, HCI principles, UX spec, technical design, acceptance criteria.
4. **Build.** Work down the *Implementation checklist* and tick `- [x]` as each item lands.
5. **Unit test.** Write every test in the *Unit tests* checklist and tick each one when it passes.
6. **E2E test.** Write the Maestro flow(s) in the *Integration / E2E* checklist and tag them `regression`.
7. **Whole-app regression.** Run the full suite in [TESTING.md](docs/TESTING.md#4-whole-app-regression-suite) and tick the feature's *Whole-app regression* checklist. A feature that breaks an older flow is not done.
8. **Close.** When the *Definition of Done* holds, set ✅ in both places and add a line to the PROGRESS.md change log.

**Status legend:** ⬜ To do · 🚧 In progress · ✅ Done · ⛔ Blocked (write the reason next to it)

---

## Non-negotiable ground rules

1. **Safety is never paywalled.** Crash detection, SOS, auto-dial, emergency-contact SMS, gap alerts and hazard alerts are free.
2. **Be honest in emergencies.** The UI never says an ambulance or hospital was notified unless a real integration confirmed it. It shows exactly what happened, with timestamps.
3. **Development, test and study builds never dial real emergency numbers.** 1122 and 130 are swapped for a test number in those builds.
4. **No typing or browsing while moving.** Above 10 km/h, RideMode only allows glanceable info, gestures and voice.
5. **Never show status by colour alone.** Always pair colour with an icon and a text label. Text on orange is **black**, never white (white on orange fails contrast).
6. **Location sharing is opt-in, always visible, stoppable with one tap, and expires automatically.**
7. **D5 academic integrity:**
   - AI may help build the app and draft templates, as long as that is disclosed.
   - AI may **not** perform the team's independent heuristic inspections.
   - AI may **not** replace real test participants.

---

## Brand

- **Name:** DOM
- **Logo source file:** `../Futuristic White and Orange Motorcycle Emblem (2).png`. The emblem is off-centre on a 1536×1024 black canvas. See [F0.1](docs/phases/phase-0-brand-design-system/F0.1-brand-assets.md) for cleanup.
- **Theme:** black, white and orange. See [F0.2](docs/phases/phase-0-brand-design-system/F0.2-design-tokens-theme.md).

## Course source material (in the parent folder)

| File | Used for |
|---|---|
| `RideMate_System_Design.md` | Original system concept and safety rules (renamed and re-scoped as DOM) |
| `CS3014_Week1_LectureSlides_Lecture2.pdf` | Four lenses, Task → Evidence → Cause → Alternative, Norman's vocabulary |
| `CS3014_Week2_Lecture3.pdf` | Perception, attention, memory, mental models |
| `CS3014_Week3_Lecture2 (1).pdf` / `CS3014_Week3_Lecture2.pdf` | Interaction styles; touch, gesture, voice, multimodal |
| `lecture 04.pdf` | Norman's five words, slips vs mistakes, Fitts's law, Hick's law, error-tolerant design |
| `CS3014_Week6_Lecture1.pdf` | Affinity mapping, theme → insight → need |
| `CS3014-Lecture-Prototype.pdf` | Information architecture, visual structure, Gestalt, accessibility (POUR), states and recovery, D4 review |
| `07-heuristic-evaluation.pptx`, `UX503-4.1-Heuristic_Evaluation.pdf` | Nielsen's 10 heuristics, severity ratings, report templates |
| `User Testing - Supplement.pdf`, `User Testing and Evaluation - Supplement 2.pdf` | Task design, think-aloud, moderation, SUS, clean state, analysis |
| `CS3014_D5_Deliverable_Brief.docx (1).pdf` | D5 requirements: Part A expert evaluation, Part B user testing |
| `journey_maps_university_system.xlsx` | Journey-map format |
