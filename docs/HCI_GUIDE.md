# DOM: HCI Guide

This guide sets the design rules for every DOM screen. Each rule comes from the CS3014 course material in the parent folder. Every feature file has an **"HCI principles applied"** section that points back here.

When this guide is used for D4/D5 reports, cite the original slides, not this file.

---

## 1. How the team reasons about design (Week 1, Lecture 2)

**The four lenses.** Check every feature against all four:

| Lens | Question it asks |
|---|---|
| **Utility** | Does it support the task at all? |
| **Usability** | Can the task be completed effectively and efficiently? |
| **UX** | How does the experience feel before, during and after? |
| **Accessibility** | Can people with different abilities and constraints use it? |

**Every design finding follows one sentence pattern.** It is used in code reviews, PR descriptions and D5:

> During **[task]**, **[evidence]** showed **[problem]**, likely because **[HCI cause]**. A testable improvement is **[alternative]**, measured by **[metric]**.

**Reasoning traps to avoid:**

| Trap | Description |
|---|---|
| Preference trap | "I like it" is not a finding |
| Designer-as-user fallacy | Assuming the team's own riding skill, eyesight or phone represents all riders |
| Anecdote trap | Drawing a conclusion from one observation |

## 2. Norman's vocabulary: use these five words to name causes

| Term | DOM example |
|---|---|
| **Affordance**: what action seems possible | The SOS button is a raised, filled octagon, so it looks pressable |
| **Signifier**: what tells the user where and how to act | Gesture hint chips at the RideMode screen edges ("↓ Regroup") |
| **Mapping**: controls correspond to effects | The convoy bar is a vertical column: leader at the top, sweep at the bottom, just like the real convoy |
| **Feedback**: the system confirms what happened | Spoken confirmation + a haptic pattern + a visual toast after every gesture |
| **Constraint**: prevents wrong or unsafe actions | SOS must be held for 3 s. Typing is disabled above 10 km/h. "Publish ride" stays disabled until the required fields are valid, with the reason shown. |

## 3. Human factors (Week 2): perception → attention → memory → cognition → action

| Stage | What riders face | DOM rules |
|---|---|---|
| **Perception** | Sunlight glare, vibration, rain on the screen, colour-blindness (about 8% of men) | Huge numerals (HUD speed ≈140 pt) · Sun mode (high-contrast white) · **no colour-only status**: always colour + icon + label · contrast measured, not eyeballed |
| **Attention** | Divided: the road comes first | At most 3 zones on the HUD · non-critical notifications are silenced in RideMode · alerts are salient *when they matter* (audio + haptic) · only Lead/Sweep hear other riders' gap alerts (avoids notification overload) |
| **Memory** | Working memory holds about 4±1 chunks, for about 20 s | The system remembers, not the user: persistent summary in the create-ride wizard · no codes · recognition over recall (labelled icons, gesture hint chips, tutorial) |
| **Cognition / mental models** | "Did my SOS actually go out?" "Am I sharing my location?" | Expose the real model: the SOS status screen lists each action and its delivery status · a sharing pill is always visible · "Saved on phone" vs "Sent ✓" |
| **Action** | Gloves, one hand, a moving bike | Large targets (RideMode ≥72 dp, SOS ≥96 dp) · whole-screen swipes, no precision gestures · bottom thumb-zone placement |

**Mental-model mismatches to design against** (Week 2):
- **Mode mismatch:** RideMode and normal mode look clearly different.
- **Sync mismatch:** offline state is labelled.
- **Permission mismatch:** permission primers say exactly what each permission is used for.
- **Automation mismatch:** crash detection says what it will do *and* what it will not do ("DOM does not contact hospitals directly").

## 4. Interaction styles and modalities (Week 3)

There is no universally best modality. Choose by **user + task + frequency + platform + context**.

| Context | Primary modality in DOM | Why |
|---|---|---|
| Stationary: planning, creating events, reading the feed | Touch, menus, forms | Visible state, recognition over recall, precise input |
| Moving: RideMode | **Audio output + big gestures + short voice commands** | Eyes and hands are busy; the course says "Driving → voice + simple audio; avoid dense visual menus" |
| Noisy (wind in the helmet) | Haptics + visual as backup for voice | Voice can fail in noise, so another modality covers for it |
| Fine-motor limitation (gloves, tremor) | Button twins for every gesture, voice | "Critical functionality should not rely only on a difficult gesture" |

**Gesture checklist.** Every RideMode gesture must pass all six questions from the Week 3 slides:
1. Is there a visible clue? → hint chips.
2. Is it a learned convention? → swipe and double-tap are.
3. Is there another way to do it? → a button twin plus voice.
4. Can the user recover from an accidental gesture? → undo or a two-step confirm.
5. Does it need fine motor control? → no; whole-screen swipes.
6. Is the gesture essential or optional? → optional; buttons always work.

**Voice rules:**
- Spoken menus are concise, can be interrupted, can be repeated, and are easy to recover from.
- The system shows its state: listening → processing → responding → clarifying.
- On failure it says what wasn't understood, keeps what was understood, and offers alternatives.

## 5. Laws and error-tolerant design (Lecture 04)

- **Fitts's law:** frequent and critical targets are large, close and in the thumb zone. Destructive actions are separated from common ones (e.g. "Discard ride" is never next to "Save").
- **Hick–Hyman law:** cut the number of choices when response time matters. RideMode has 5 gestures, the help sheet 6 options, nearby services 5 categories. Group by goal; reveal advanced options progressively.

**Slips vs mistakes:**

| Error type | What it is | Fix |
|---|---|---|
| **Slip** (right goal, wrong execution) | e.g. an accidental swipe | Spacing, size, constraints, undo |
| **Mistake** (wrong goal or plan) | e.g. thinking SOS calls a hospital | Better conceptual model, labels, examples, feedback |

**Error-tolerant design:** make errors (1) hard to commit, (2) easy to detect, (3) cheap to reverse. Prefer a constraint over a warning. Don't over-confirm trivial actions, because users learn to click through confirmations.

## 6. Nielsen's 10 heuristics in DOM

| # | Heuristic | How DOM applies it |
|---|---|---|
| N1 | Visibility of system status | Recording indicator, sharing pill, sync state, SOS action checklist. Feedback timing: <1 s show the result, 1–2 s show it's working, >2–3 s show progress. |
| N2 | Match with the real world | "Petrol pump", "Puncture / Tyre shop", PKR, km, Urdu option, rider slang tested in the research |
| N3 | User control and freedom | Undo bar after Regroup, "I'M OK" cancel, "I'm safe" ends sharing, Back always available, discard ride with undo |
| N4 | Consistency and standards | One component library; semantic colours used the same way everywhere; platform back gestures respected |
| N5 | Error prevention | Hold-to-SOS, two-step quick-find, typing disabled while moving, inline validation, required fields marked |
| N6 | Recognition rather than recall | Labelled icons, gesture hint chips, persistent wizard summary, recent places |
| N7 | Flexibility and efficiency | Gestures, voice and wake word for experts; buttons for novices; customisable gesture mapping (Pro) |
| N8 | Aesthetic and minimalist design | Glanceable HUD; one primary action per screen; status before promos |
| N9 | Recognise, diagnose, recover from errors | Plain-language errors that say where, why and the next step, and keep the user's input |
| N10 | Help and documentation | Gesture tutorial, Help cards, permission primers, "How crash detection works" page |

## 7. Shneiderman's 8 Golden Rules in DOM

| # | Rule | How DOM applies it |
|---|---|---|
| S1 | Strive for consistency | Design tokens, components, copy style guide |
| S2 | Seek universal usability | Novice/expert paths, Dynamic Type, screen-reader labels, Urdu, gloves |
| S3 | Offer informative feedback | Haptic signatures, spoken confirmations, state chips |
| S4 | Design dialogs to yield closure | "Ride saved ✓" screen; "Ride published — share it" step; SOS "You're marked safe" |
| S5 | Prevent errors | Constraints (see N5) |
| S6 | Permit easy reversal of actions | Undo everywhere it's safe |
| S7 | Keep users in control | Nothing is auto-sent without a countdown the rider can cancel; the AI never acts silently |
| S8 | Reduce short-term memory load | Persistent summaries, no codes, no repeated typing |

## 8. Prototype lecture: structure, accessibility, behaviour

- **Information architecture** comes from card sorting with real riders (team task for D4A). Navigation is hub-and-spoke from the 5 tabs; flows are sequences with a recovery path, never a dead end.
- **Visual hierarchy follows the task.** Ask: "If the rider looks for 3 seconds, what should they notice first?" Status goes first, the next action second, promos last.
- **Gestalt:** proximity (a label sits closer to its own field than to the next one), similarity (same role = same look), common region (cards), figure–ground (dimmed scrim behind dialogs).

**Accessibility (POUR):**

| Principle | DOM requirements |
|---|---|
| **Perceivable** | Text contrast ≥ 4.5:1 (large text ≥ 3:1); non-text contrast ≥ 3:1; captions for audio alerts shown on screen |
| **Operable** | Every control reachable by keyboard (web build) and screen reader; visible focus; focus order follows the task; dialogs close with Escape and return focus; targets ≥ 24×24 CSS px minimum (DOM uses 48 dp); no precision-only gestures |
| **Understandable** | Persistent labels (no placeholder-only fields); errors announced; plain language |
| **Robust** | Correct roles, names and values for assistive technology |

- **States:** every control and screen defines default, focus, pressed, disabled (with the reason), loading, empty, error, success and offline. Duplicate submissions are blocked while sending.
- **Disclose what is simulated** (fixed data, simulated services, Wizard-of-Oz) on screen and in notes. Study Mode shows a "SIMULATION" badge.
- **Stress checks:** long names, 200% text size, narrow screens, Urdu right-to-left layout, long error messages.

**DOM contrast reference** (measured by `@dom/tokens`, dark theme). The full table of 47 allowed pairs × both themes is in [packages/tokens/CONTRAST.md](../packages/tokens/CONTRAST.md), which is regenerated from the tokens and enforced by tests.

| Pair | Ratio | Use |
|---|---|---|
| `text1 #FFFFFF` on `bg #000000` | 21.00:1 | Body text |
| `text2 #B3B3BA` on `bg` | 10.07:1 | Secondary text |
| `text3 #8A8A93` on `surface3 #222226` | 4.63:1 (tight) | Lowest-contrast allowed text; don't go lighter |
| `onBrand #000000` on `brand #FC6B05` (DOM Orange) | 7.24:1 | **Primary button label** |
| `#FFFFFF` on `#FC6B05` | 2.90:1 | **FORBIDDEN** (test-enforced) |
| `onSos #FFFFFF` on `sos #D70015` | 5.41:1 | SOS label |
| `borderStrong #6E6E77` on `surface3` | 3.14:1 | Input/chip outlines (non-text ≥ 3:1). Decorative `border` is for dividers only. |

## 9. Per-screen HCI review checklist (copy into every PR that adds or changes a screen)

- [ ] The primary action is obvious in a 3-second look and sits in the thumb zone
- [ ] Every status uses colour + icon + text
- [ ] All text meets the contrast table; there is no white text on orange
- [ ] Targets ≥ 48 dp (RideMode ≥ 72 dp, SOS ≥ 96 dp), with enough spacing between destructive and common actions
- [ ] Loading, empty, error, offline and success states are implemented and use plain-language copy
- [ ] Errors keep the user's input and give a next step
- [ ] Every element has an accessibility label and role; screen-reader order matches visual order
- [ ] Works at 200% font size and in Urdu right-to-left
- [ ] No hard-coded colours or strings
- [ ] Reduce Motion is respected
- [ ] If reachable while moving, the screen obeys the speed lockout

## 10. Requirements with success criteria (draft for D2; tested in D5)

| ID | Requirement | Success criterion (proposed target) | Features |
|---|---|---|---|
| R1 | A rider can raise an SOS with gloves, without accidental triggers | ≤ 5 s to activate; 0 accidental triggers in a 20-min simulated ride | F3.3, F2.3 |
| R2 | A rider can cancel a false crash alert | ≤ 3 s from countdown start to cancelled | F3.2 |
| R3 | A rider who falls behind understands it from audio alone | ≥ 90% correctly report "behind" and the approximate distance | F4.5, F2.4 |
| R4 | Riders understand whether their location is being shared | ≥ 95% correct when asked | F4.4, F3.5, F7.7 |
| R5 | Nearest fuel is quickly reachable in RideMode | ≤ 2 gestures | F2.3, F5.2 |
| R6 | An organiser can create a group ride quickly | ≤ 90 s median | F4.1 |
| R7 | A friend can join a ride from a shared link | ≤ 30 s median | F4.2 |
| R8 | A stationary rider can report a hazard | ≤ 20 s median | F6.1 |
| R9 | A rider can show a bike document at a checkpoint with no signal, and knows when it expires | ≥ 90% show it in ≤ 10 s in airplane mode; ≥ 90% state the licence expiry (from RideMate D3 R5) | F6.5, F6.6 |
| R10 | A stopped rider reaches a trusted contact of their choice and shares where they are | ≥ 90% unassisted, ≤ 20 s, ≤ 3 taps; ≥ 80% correctly tell "sent" from "seen" (from RideMate D3 R1 and D5) | F3.6, F1.5, F3.5 |

**General targets:**
- Core task success ≥ 90%.
- Crash-free sessions ≥ 99%.
- SUS is optional for D5. If it's used, decide that before the sessions, aim for ≥ 75, and justify it.

## 11. Traceability matrix (design decision → principle)

| Decision | Principle(s) | Feature |
|---|---|---|
| Glanceable HUD, ≤ 3 zones, speed lockout | Divided attention · N8 · Hick | F2.2 |
| Audio + haptic alerts; double-tap spoken status | Modality fit (eyes busy) · N1 | F2.4, F4.5 |
| Hint chips + button twins + spoken confirmation + undo + tutorial | Gesture discoverability · N3 · S6 · N10 | F2.3 |
| Hold-to-SOS; two-step quick-find | Constraint over warning · slips · N5 | F3.3, F2.3 |
| Crash countdown + I'M OK + false-alarm follow-up | Error-tolerant design · S7 | F3.2 |
| SOS status checklist; never "ambulance dispatched" | Feedback · N1 · automation mismatch | F3.2, F3.4 |
| Convoy bar as a leader→sweep column | Natural mapping · N6 | F2.2, F4.5 |
| Colour + icon + label for every status | Colour-only failure · POUR | F0.3 |
| Black text on orange | WCAG contrast | F0.2 |
| ≥ 48 / 72 / 96 dp targets, thumb zone, glove mode | Fitts · situational disability | F0.3, F2.2 |
| Wizard persistent summary; inline validation; input kept on error | Memory burden · form feedback timing · recovery | F4.1 |
| Local vocabulary (Petrol pump, Puncture shop, PKR, Urdu) | N2 · terminology | F5.2, F1.1 |
| Sharing pill, one-tap stop, auto-expiry; permission primers | Permission/sync mismatch · N1 · responsibility | F4.4, F1.3 |
| "Saved on phone" vs "Sent ✓" | Sync mismatch · N1 | F1.1 (offline queue), F6.1 |
| One component library, semantic colours | N4 · S1 | F0.2, F0.3 |
| Custom gestures, voice, wake word | N7 · S2 | F2.3, F2.4 |
| "Saved ✓" closure screens | S4 | F2.5, F4.1 |
| No speed leaderboards; privacy zones | Responsibility (course project requirements) | F2.5, F7.1 |

## 12. AI use and integrity (Week 1 slides, D5 brief)

| Allowed with disclosure | Not allowed |
|---|---|
| Code scaffolding and debugging, prototype content, drafting task wording, protocol drafts, severity-justification drafts, calculations on real data | Replacing an evaluator's independent inspection · simulating participants · fabricating transcripts or data · coding transcripts without verifying against them |

Every D-deliverable includes an AI-use note: **which tool, which step, and what the team changed or verified.**
