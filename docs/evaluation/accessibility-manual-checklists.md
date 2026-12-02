# Accessibility: manual passes (for team members)

The automated scan (`pnpm a11y:web`, results in [accessibility-findings.md](accessibility-findings.md)) found **0 critical or serious violations** on 20 routes at 390 px and 320 px wide. That does **not** mean the app is accessible: axe cannot judge reading order, focus order, whether a label makes sense, or how TalkBack / VoiceOver actually speak a screen.

**D5 integrity rule:** these passes, and what they find, must be done **by team members themselves**. Do not fill them in on someone's behalf, and do not tick "pass" for anything that was not tried. If something cannot be tested at this fidelity, write "not testable" (not "pass").

Record for every item: evaluator initials, date, device and OS, and for any problem the **location, method, effect, WCAG criterion, severity 0–4**. Findings go into the same D5 issue register as the heuristic findings.

## 1. Keyboard pass (web build: `npx expo export -p web`, serve, use Chrome with no mouse)
For each route below, tick only what you tried.

| Route | Every control reachable with Tab / Shift+Tab | Focus always visible | Focus order follows the task | Enter / Space activate; Esc closes sheets and focus returns | No keyboard trap | Evaluator · date |
|---|---|---|---|---|---|---|
| `/` Home | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/rides` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/nearby` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/you` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/garage` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/settings/contacts` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/sos/manual` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/papers` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/planner` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/family` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| `/people` | ☐ | ☐ | ☐ | ☐ | ☐ | |
| Create a ride (4 steps) | ☐ | ☐ | ☐ | ☐ | ☐ | |

Note: the maps are WebViews on a phone and a short note on the web build, so the map itself is not part of the web keyboard pass.

## 2. Screen reader pass (TalkBack on Android, VoiceOver on iOS), on a real phone
Per flow, tick only what you tried.

| Flow | Each control says name + role + state ("Going, selected, radio button") | Reading order matches the screen | Status changes are announced (toast, countdown, sync) | Gestures have a button alternative | Evaluator · device · date |
|---|---|---|---|---|---|
| Sign in and onboarding | ☐ | ☐ | ☐ | ☐ | |
| Start, pause and stop a ride | ☐ | ☐ | ☐ | ☐ | |
| RideMode (gestures, SOS hold: is there an accessibility action "Send SOS" with a confirmation?) | ☐ | ☐ | ☐ | ☐ | |
| Crash countdown and "I'M OK" | ☐ | ☐ | ☐ | ☐ | |
| Manual SOS and the status screen | ☐ | ☐ | ☐ | ☐ | |
| Create a group ride; join and RSVP | ☐ | ☐ | ☐ | ☐ | |
| Convoy and gap alerts | ☐ | ☐ | ☐ | ☐ | |
| Nearby, place detail, add a spot | ☐ | ☐ | ☐ | ☐ | |
| Papers and "Show to officer" | ☐ | ☐ | ☐ | ☐ | |
| Route planner (stops, gap warnings, offline pack) | ☐ | ☐ | ☐ | ☐ | |
| Family beacon (start, pill, WhatsApp buttons) | ☐ | ☐ | ☐ | ☐ | |
| People, follow, Rev | ☐ | ☐ | ☐ | ☐ | |
| Ride summary and analytics | ☐ | ☐ | ☐ | ☐ | |
| AI assistant | ☐ | ☐ | ☐ | ☐ | |

Things the automated scan cannot see and people must check: images with a meaningful description vs decorative ones hidden; the route and chart descriptions make sense when read aloud; the spoken order of cards; whether the `≈` in analytics is read as "approximately".

## 3. Stress checks (tick only what you tried)
| Check | Result | Evaluator · date |
|---|---|---|
| 200% system font on the key screens: nothing clipped or overlapping | ☐ | |
| Urdu (RTL): layout mirrored, direction icons mirrored, Nastaliq not clipped | ☐ | |
| 320 dp width: no horizontal scroll (the automated scan checked the rules at 320 px, **not** visual overflow) | ☐ | |
| Long names (40 characters) wrap and do not push actions off the card | ☐ | |
| Reduce Motion respected (the automated scan ran with it on; check the app's own animations by eye) | ☐ | |
| Sun mode contrast | ☐ | |
| Gloves / tremor: no precision-only gesture; targets ≥ 48 dp (72 dp in RideMode) | ☐ | |

## 4. Findings log (copy a row per finding into the D5 register)
| ID | Location | Method (keyboard / TalkBack / VoiceOver / stress) | What happens (effect on the user) | WCAG criterion | Severity 0–4 | Evaluator · date | Status |
|---|---|---|---|---|---|---|---|
| A-01 | | | | | | | open |
