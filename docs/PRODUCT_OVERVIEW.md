# DOM: Product Overview

> One sentence: **DOM helps motorcyclists record their rides, ride together as a group without losing anyone, and get help fast when something goes wrong, all from an interface built to be used safely on a bike.**

---

## 1. The problem

Riders currently juggle several disconnected tools:
- Strava or a GPS app to record rides.
- WhatsApp groups to organise group rides.
- Google Maps to find petrol or a mechanic.
- Phone calls when something goes wrong.

That causes five problems:

1. **Group rides lose people.** A rider falls behind at a signal or takes a wrong turn and nobody notices for kilometres. A fast rider pulls far ahead and the group splits.
2. **Crashes go unreported.** A solo rider, or the last rider in a group, can crash and lie unseen. Nobody knows where they are.
3. **Breakdowns waste time.** Finding the nearest open petrol pump, tyre/puncture shop, motorcycle mechanic or EV charger means searching several apps, often with gloves on and poor signal.
4. **Phones are dangerous on a bike.** Normal apps assume full attention and typing. Riders have neither while moving.
5. **Ride organisation is messy.** Meeting point, time, route, who is coming and who has arrived all get buried in chat threads.

## 2. Who it's for (provisional personas; verify with D1/D2 research)

| Persona | Context | Main needs |
|---|---|---|
| **Weekend group rider** (e.g. Islamabad → Murree runs) | Rides with 5–20 friends or a club | Join rides easily, not get left behind, know the route and stops |
| **Ride organiser / club admin** | Runs a riding club or society | Create events, manage RSVPs and check-in, keep the convoy together, monetise tours |
| **Daily commuter** | Rides in the city every day | Quick petrol/mechanic lookup, parking saver, maintenance reminders, hazard alerts |
| **Touring rider** | Long trips north (Naran, Hunza, Skardu) with patchy signal | Fuel range planning, offline packs, crash detection, family knowing they're safe |
| **New rider** | Little mechanical knowledge | Guided bike help (AI assistant), checklists, safety net |
| **Family member / emergency contact** | Not a DOM user | Receives an SMS with a live-location link when something goes wrong |

**Situational constraints that drive the design:** gloves, vibration, bright sunlight, rain, wind noise inside a helmet, a phone mounted on the handlebar, divided attention, weak mobile signal in the hills.

## 3. The three moments

| Before the ride (stationary) | During the ride (moving) | After the ride (stationary) |
|---|---|---|
| Create, join or RSVP to a group ride · plan the route · pre-ride checklist · check hazards on the route | **RideMode**: glanceable HUD, gestures, voice, audio alerts · convoy gap alerts · crash detection · quick-find fuel | Ride summary and share card · history and stats · feed and Revs · maintenance update |

**Golden rule (from RideMate):** set up, type, browse and make complex decisions while stationary, never while moving.

## 4. Feature catalogue

| ID | Feature | Phase | Tier |
|---|---|---|---|
| F0.1–F0.3 | Brand assets, design tokens and theme, component library | 0 | — |
| F1.1 | Project setup and tooling | 1 | — |
| F1.2 | Authentication (phone OTP, Google, Apple) | 1 | Free |
| F1.3 | Onboarding and permission primers | 1 | Free |
| F1.4 | Profile and garage (bikes) | 1 | Free (multiple bikes = Pro) |
| F1.5 | Emergency contacts | 1 | Free |
| F1.6 | Navigation shell and global SOS pill | 1 | Free |
| F1.7 | Developer simulation harness | 1 | Internal |
| F2.1 | Ride recording | 2 | Free |
| F2.2 | RideMode HUD | 2 | Free |
| F2.3 | RideMode gestures | 2 | Free (re-mapping gestures = Pro) |
| F2.4 | Voice status and commands | 2 | Free (wake word = Pro) |
| F2.5 | Ride summary, history and share card | 2 | Free |
| F2.6 | Weather check | 2 | Free |
| F3.1 | Crash detection engine | 3 | **Free (safety)** |
| F3.2 | Crash countdown and SOS dispatch | 3 | **Free (safety)** |
| F3.3 | Manual SOS | 3 | **Free (safety)** |
| F3.4 | Emergency auto-dial (Android) and call fallback (iOS) | 3 | **Free (safety)** |
| F3.5 | Live-tracking link and rider-down alerts | 3 | **Free (safety)** |
| F3.6 | Help Circle: "I've stopped" to trusted people | 3 | **Free (safety)** |
| F3.7 | Roadside beacon and get-safe checklist | 3 | **Free (safety)** |
| F3.8 | Rescue tag (QR sticker and lock-screen card) | 3 | **Free (safety)** |
| F4.1 | Create and manage group rides | 4 | Free (2 active hosted rides) / Crew |
| F4.2 | Discover, RSVP and share | 4 | Free |
| F4.3 | Check-in and ride roles (Lead / Sweep) | 4 | Free |
| F4.4 | Live convoy sharing | 4 | **Free (safety)**, up to 12 riders; Crew for larger convoys |
| F4.5 | Convoy engine: gap alerts and regroup | 4 | **Free (safety)** |
| F4.6 | Quick messages (preset, voice while moving) | 4 | Free |
| F5.1 | POI data pipeline | 5 | — |
| F5.2 | Nearby services (petrol, mechanic, tyre, EV, hospital) | 5 | Free |
| F5.3 | Community spots | 5 | Free |
| F5.4 | Parking saver | 5 | Free |
| F6.1 | Hazard reporting | 6 | Free |
| F6.2 | Hazard lifecycle and alerts | 6 | **Free (safety)** |
| F6.3 | Maintenance log and reminders | 6 | Free for 1 bike / Pro |
| F6.4 | AI bike assistant | 6 | 5 chats/month free / Pro unlimited |
| F6.5 | Bike documents wallet and renewal reminders | 6 | Free |
| F6.6 | Official dues tracker (token tax, e-challans) | 6 | Free |
| F7.1 | Feed, follows and Revs | 7 | Free |
| F7.2 | Clubs | 7 | Crew |
| F7.3 | Subscriptions and paywall | 7 | — |
| F7.4 | Paid ride ticketing | 7 | Crew |
| F7.5 | Pro ride analytics (lean angle and more) | 7 | Pro |
| F7.6 | Route planner and offline packs | 7 | Pro |
| F7.7 | Family Beacon | 7 | Pro |
| F8.1 | Study Mode (usability-test instrumentation) | 8 | Internal |
| F8.2 | Accessibility audit | 8 | — |
| F8.3 | D5 evaluation kit | 8 | — |
| F8.4 | Store release hardening | 8 | — |

**Added 2026-11-28 from the team's RideMate research (D1A, D3, D4, D5):** F2.6, F3.6–F3.8, F4.6, F6.5, F6.6, plus smaller additions to F1.5, F2.1, F3.3, F3.5, F5.2–F5.4. Considered and skipped by the team: a shared-bike passport, a Bluetooth group tether and nearby-stranger rescue.

## 5. Decisions already made

| Decision | Choice | Why |
|---|---|---|
| Platform | **React Native + Expo (TypeScript)** | iOS and Android from one codebase. Native sensors for crash, GPS and haptics. A web build is available for D5 accessibility scans. |
| Backend | **Supabase** (Postgres + PostGIS, Auth, Realtime, Storage, Edge Functions) | One managed platform. Location queries. Access rules enforced in the database (row-level security). |
| Maps | **MapLibre** + vector tiles with a custom dark style | Full styling, offline packs, no Google terms conflicts |
| Kept from the RideMate doc | Hazards, maintenance, AI assistant, parking | All four were selected by the team |
| Hospital "ping" | **Honest flow + auto-dial 1122 on Android** | No public API exists to notify a hospital directly. DOM alerts the group and SMSes contacts, auto-dials 1122 (Android) or offers a one-tap call (iOS), and lists the nearest hospitals. |
| Scope | Full product, 6+ weeks; D4 cut line after Phase 5 | Agreed with the team |

## 6. Responsible-design rules

- **No speed leaderboards and no timed segments.** On public roads they reward reckless riding. Challenges are based on distance, consistency and exploration.
- **Safety features are free forever.** No paywall ever interrupts an emergency flow.
- **Location privacy:**
  - Live sharing is opt-in, shown by a persistent indicator, stoppable in one tap, and expires automatically.
  - Privacy zones hide the start and end of shared rides.
  - Live convoy positions are never stored.
  - Location data is never sold.
- **Honest data:** every service listing shows its source and when it was last updated. Sponsored or Partner listings are always labelled. Hospital results are never re-ranked for money.
- **AI is advisory only:** it never claims a definite diagnosis, escalates safety-critical symptoms ("stop riding, see a mechanic"), and never acts without the user confirming.

## 7. Non-goals (for now)

- Turn-by-turn navigation that replaces Google Maps. DOM hands off to the Google Maps app; built-in guidance may come later.
- Guaranteeing an emergency response or dispatching an ambulance.
- Controlling or reading data from the motorcycle itself (OBD and the like).
- A general-purpose social network.

## 8. Glossary

| Term | Meaning |
|---|---|
| **RideMode** | The simplified, glanceable, gesture- and voice-driven screen used while moving |
| **Convoy** | The live, opt-in shared-position session during a group ride |
| **Pack** | The largest group of riders riding close together (consecutive gaps under 500 m) |
| **Lead / Sweep** | Rider at the front / rider who rides last and makes sure nobody is left behind |
| **Gap alert** | Alert when a rider falls behind the pack or gets too far ahead of it |
| **Regroup** | A one-gesture ping asking the group to stop at the next safe place |
| **Incident** | A crash-detected or manual SOS event, with a timeline of actions taken |
| **Revs** | DOM's equivalent of "kudos" or likes on a ride |
| **Community spot** | A service location added by riders (e.g. a roadside puncture shop not on any map) |
| **Partner** | A verified, paying business listing, always labelled |
| **Beacon** | Pro feature: share live location with family on any ride, plus a "reached safely" alert |
| **Study Mode** | Internal mode for usability testing: seeded data, simulation, task logging |

## 9. Key user journeys

| ID | Journey | Target (to validate) |
|---|---|---|
| J1 | Sign up → add bike → add emergency contact → finish onboarding | ≤ 3 min |
| J2 | Start a solo ride → ride → stop → save the summary | Start in ≤ 2 taps |
| J3 | Organiser creates a group ride → shares it on WhatsApp → friend joins from the link | Create ≤ 90 s, join ≤ 30 s (R6, R7) |
| J4 | Group ride: a rider falls behind → they and Lead/Sweep hear an alert → regroup | Rider understands from audio alone (R3) |
| J5 | Crash detected → countdown → false alarm cancelled with "I'M OK" | Cancel ≤ 3 s (R2) |
| J6 | Crash detected → no response → group + contacts alerted → 1122 auto-dialled (Android) | Every action shown on the status screen |
| J7 | Manual SOS while wearing gloves | ≤ 5 s, no accidental triggers (R1) |
| J8 | In RideMode: find the nearest petrol pump and navigate to it | ≤ 2 gestures (R5) |
| J9 | Stationary: report a pothole | ≤ 20 s (R8) |
| J10 | Save parking → find the bike later (works offline) | 1 tap to save |
