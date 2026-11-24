# Phase 5: Nearby Services & Parking (D4 cut line)

**Goal:**
- A rider can find the nearest **petrol pump, motorcycle mechanic, tyre/puncture shop, EV charger or hospital**, with call and navigate. This works from the Nearby tab, from the SOS/help flows, and by gesture or voice in RideMode.
- Riders can add **community spots** (the roadside puncture shop that no map has).
- A rider can **save where they parked** and find the bike again, even offline.

**Why now:** this completes the core value proposition for the **D4 prototype**. After this phase the app supports the full core path plus error/recovery paths, which is what the D4 review checks.

| ID | Feature | Priority | Depends on | Status |
|---|---|---|---|---|
| [F5.1](F5.1-poi-data-pipeline.md) | POI data pipeline (OSM + Foursquare OS Places → PostGIS, nearest-N RPC) | Must | F1.1 | ⬜ |
| [F5.2](F5.2-nearby-services-ui.md) | Nearby services UI (map + list + detail, call/navigate) | Must | F5.1, F0.3 | ⬜ |
| [F5.3](F5.3-community-spots.md) | Community spots (add, confirm, report closed) | Should | F5.2 | ⬜ |
| [F5.4](F5.4-parking-saver.md) | Parking saver (offline) | Should | F1.6 | ⬜ |

## Exit criteria
- [ ] Nearest fuel/mechanic/tyre/EV/hospital returns results in Islamabad, Rawalpindi, Lahore and along the Murree road in < 1 s
- [ ] R5: nearest fuel in ≤ 2 gestures from RideMode (the F2.3 quick-find now uses real data)
- [ ] Parking save + find works in airplane mode
- [ ] RG-24 … RG-26 are green
- [ ] **D4 demo checklist** (from the Prototype lecture): core workflow · an error and recovery path · an accessibility check and its limits · what is simulated, disclosed · 5-minute video recorded

## Phase test gate
`pnpm verify` green with RG-01 to RG-26 → **tag the release `d4-prototype`**.
