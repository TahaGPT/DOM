# DOM: Business Model

> **Status (owner decision, 2026-12-02): future planning only.** Everything in DOM is free for now. There are no subscriptions, Pro or Crew tiers, paywalls or paid tickets in the app. The former Pro checks read one switch (`apps/mobile/src/lib/plan.ts`, `EVERYTHING_FREE = true`). The tiers below describe what could come later.

## 1. Principles

1. **Safety is free, forever.** Crash detection, SOS, auto-dial, emergency SMS, Help Circle, the roadside beacon, the rescue tag, gap alerts and nearest-hospital lookup are never paywalled. A paywall never appears inside an emergency flow.
2. **Charge for convenience, depth and organising power.** Don't charge for basic access to the community.
3. **No dark patterns.**
   - Prices and renewal terms are clear.
   - Cancelling takes one step.
   - No fake urgency.
   - Sponsored content is always labelled.
4. **Riders' location data is never sold.** Partnerships that use riding data (e.g. insurance) are opt-in and explicit.

## 2. Tiers

| | **Free** | **DOM Pro** (rider) | **DOM Crew** (club / organiser) |
|---|---|---|---|
| Price (launch hypothesis, PKR) | 0 | **599 / month** or **4,999 / year** (≈ 2 months free) · 14-day free trial | **2,999 / month per club** · 14-day trial |
| Who | Every rider | Enthusiasts, tourers, commuters who want more | Riding clubs, university societies, tour operators |

> Prices are hypotheses. Validate them with research (willingness-to-pay questions in interviews), then use RevenueCat experiments after launch.

## 3. Entitlement matrix

| Capability | Free | Pro | Crew |
|---|---|---|---|
| Ride recording, history, basic stats, share card | ✔ | ✔ | ✔ |
| **Crash detection, SOS, auto-dial, contact SMS, live-tracking link** | ✔ | ✔ | ✔ |
| **Help Circle, roadside beacon, rescue tag** | ✔ | ✔ | ✔ |
| Documents wallet, dues tracker, weather, quick messages | ✔ | ✔ | ✔ |
| **Convoy gap alerts and Regroup** | ✔ (convoy ≤ 12 riders) | ✔ (≤ 12) | ✔ unlimited + marshal tools |
| Nearby services, community spots, parking saver | ✔ | ✔ | ✔ |
| Join group rides | Unlimited | Unlimited | Unlimited |
| Host group rides | 2 active at a time | 5 active | Unlimited, under the club brand |
| Garage | 1 bike | Unlimited bikes | — |
| Maintenance log and reminders | 1 bike | All bikes + export (CSV/PDF) + cost analytics | — |
| AI bike assistant | 5 chats/month | Unlimited + photo diagnosis | — |
| Advanced analytics (lean angle, braking/acceleration events, corner analysis, heatmaps, yearly "DOM Wrapped") | — | ✔ | — |
| Route planner (curvy-road routing, fuel/EV range planning with stops) | — | ✔ | ✔ (for events) |
| Offline map and POI packs | — | ✔ | — |
| Family Beacon (live share on any ride + "reached safely" alert) | — | ✔ | — |
| GPX import/export | — | ✔ | ✔ |
| Premium HUD themes, custom gesture mapping, "Hey DOM" wake word | — | ✔ | — |
| Ride-replay share videos | — | ✔ | — |
| Branded club page + calendar | — | — | ✔ |
| Paid / ticketed rides (payouts) | — | — | ✔ (5% platform fee) |
| Approvals, waitlists, custom registration questions, waivers | Basic approval | Basic approval | Full |
| Marshal tools (Lead/Sweep/marshals, split groups, broadcast voice messages, convoy > 12) | — | — | ✔ |
| QR check-in, attendance analytics, exports, co-hosts, sponsor slots | — | — | ✔ |

## 4. Other revenue streams

| Stream | How it works | Guardrails |
|---|---|---|
| **Ticket fee** | 5% of paid ride tickets (organiser can pass it to the rider) + payment-provider fees | Free events stay free to host |
| **Verified Partners** | Mechanics, tyre shops, fuel stations and EV chargers pay monthly for a verified badge, rich listing, offers and booking | Always labelled "Partner". Ranked within a fair distance band only. **Hospital results are never re-ranked or sold.** |
| **Roadside assistance bookings** | Commission on towing / mobile puncture repair booked through DOM | Price shown up front; provider rated by riders |
| **Brand challenges** | Helmet/gear/oil brands sponsor distance or consistency challenges ("Ride 500 km in March") | No speed-based challenges |
| **Tour operators** | Listing fee or commission for multi-day tours (Hunza, Skardu) | Uses ticketing (F7.4) |
| **Insurance partnership** (later) | Opt-in safe-riding score → premium discount from a partner insurer | Explicit consent, revocable, data minimised, never default-on |

## 5. Implementation

| Piece | Technology | Feature |
|---|---|---|
| Subscriptions | RevenueCat (App Store + Google Play billing), entitlements `pro`, `crew` | F7.3 |
| Entitlement checks | `useEntitlement('pro')` hook + server-side `subscriptions` mirror via the `revenuecat-webhook` Edge Function; RLS uses it for hosting limits | F7.3 |
| Ticket payments | Safepay or PayFast → JazzCash / Easypaisa / cards (real-world service, so it can sit outside in-app purchase) | F7.4 |
| Paywall UX | One clear comparison screen; "Restore purchases"; trial end date shown; cancel instructions linked | F7.3 |
| Testing | RevenueCat sandbox; D5 usability tasks **avoid real payment** (User Testing Supplement 2) | F7.3, F8.3 |

## 6. Cost drivers (to monitor)

| Cost | Driver | Control |
|---|---|---|
| SMS | Emergency SMS + Beacon arrival SMS | Local aggregator; cap non-emergency SMS; emergency SMS never capped |
| AI | Claude tokens | Haiku for drafting, Sonnet for chat; tier limits; prompt caching |
| Map tiles | MapTiler requests | Move to self-hosted PMTiles on cheap object storage |
| Routing | Hosted Valhalla | Self-host on a small VM with the Pakistan extract |
| Supabase | Database / Realtime / functions | Convoy positions are not stored; limited retention |

## 7. Metrics to track

- Activation: completed onboarding with ≥ 1 emergency contact.
- Weekly active riders; rides recorded per rider.
- Group rides created and joined; RSVP → check-in conversion.
- Trial → paid conversion; monthly churn; ARPU.
- Crew clubs; ticket GMV.
- **Safety:** crash-alert false-positive rate (cancelled countdowns ÷ triggers); median time to cancel; SOS delivery success rate.
