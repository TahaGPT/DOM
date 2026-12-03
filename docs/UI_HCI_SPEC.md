# DOM UI & HCI Polish Specification

_Created: 2026-12-03 · Branch: `main` · Scope: **Frontend / UI only** (`apps/mobile`, `packages/tokens` read-only)_

This spec translates the CS3014 Applied HCI rules (from `CS3014-Lecture-Ideate.pdf`, `CS3014-Lecture-Prototype.pdf`, `Supplement-Prototyping.pdf`, `Supplement-Sketching & Prototyping.pdf`, and [docs/HCI_GUIDE.md](HCI_GUIDE.md)) plus **Strava-caliber visual craft** into concrete UI, layout, map, motion, and state standards for all 88 screens in [docs/screens/README.md](screens/README.md).

---

## 1. Hard Boundaries

1. **UI only — do not touch the backend:**
   - Do **not** modify `supabase/`, Edge Functions, SQL migrations, pgTAP tests, database queries, or `@dom/engine` business logic.
   - Preserve existing hooks, stores, route paths, i18n key parity (`en` + `ur`), and `testID`s so existing tests and Maestro flows continue to pass.
2. **Color scheme locked to [packages/tokens/src/colors.ts](../packages/tokens/src/colors.ts):**
   - **Dark (default):** true OLED `#000000` (`bg`), layered surfaces (`#0F0F10` → `#17171A` → `#222226`), `#FC6B05` DOM Orange (`brand`) with `#000000` (`onBrand`) text—**never white on orange**.
   - **Sun (high-contrast daylight):** `#FFFFFF` (`bg`), layered light surfaces, same fills with darker `*Ink` tokens for coloured text/icons on white.
   - **Glass (`packages/tokens/src/glass.ts`):** translucent frosted surfaces over the darkened ember backdrop on standard screens in dark mode; **disabled** in Sun mode, RideMode, Crash Countdown, SOS, and Beacon where maximum solid contrast is critical.
   - **Semantic hues:** `sos` (`#D70015` + white `onSos` + octagon + `"SOS"` label), `caution` (`#FFD60A` + icon), `ok` (`#30D158`), `info` (`#64D2FF`).

---

## 2. HCI & Strava Visual Grammar (Applied to Every Screen)

| Rule | Source | Concrete UI Implementation in DOM |
|---|---|---|
| **3-second hierarchy** | Prototype p.20–22 | Primary status + #1 action live at top/thumb-zone; setup reminders & promos never bury primary content (e.g., `HomeFeed`). |
| **Gestalt: Proximity** | Prototype p.23–25 | Field label gap ≤ `6 dp` (`space[1]+2`); gap between separate fields/sections ≥ `16–24 dp` (`space[4]`–`space[6]`). |
| **Gestalt: Common Region** | Prototype p.26 | Group related list rows inside **one** `GroupedList` / `Card` separated by `Divider` hairlines instead of wrapping every row in its own box. |
| **Gestalt: Similarity** | Prototype p.25 | One primary filled CTA per view (`variant="primary"`), secondary actions consistent (`variant="secondary"`), destructive actions separated (`variant="ghost"` / `danger` behind confirm + undo). |
| **Gestalt: Continuity** | Prototype p.26 | Consistent `16 dp` (`space[4]`) screen horizontal gutter; clean left-edge alignment; `tabular-nums` on all speed/distance/time metrics. |
| **Gestalt: Figure–Ground** | Prototype p.27 | Dimmed scrim (`c.scrim`) behind all sheets/dialogs; `glass.solid` on floating bars/sheets. |
| **Gestalt: Closure** | Prototype p.27 | Horizontal carousels/quick-action rails clip cleanly on the right edge (`paddingEnd`, peeking next card) to signal scrollability. |
| **Never colour alone** | Prototype p.28, POUR | Status always pairs colour + icon + text label (`StatusPill`, `Chip`, `OfflineBanner`, `Badge`). |
| **POUR Accessibility** | Prototype p.42–48 | Contrast ≥ 4.5:1 (3:1 large text & UI borders via `borderStrong`); persistent labels above every input (never placeholder-only); keyboard/screen-reader focus order; Escape/Back closes modals; touch targets ≥ `48 dp` (`72 dp` RideMode, `96 dp` SOS). |
| **Full States & Recovery** | Prototype p.50–53 | Every async/form screen supports `default`, `focus`, `pressed`, `disabled` (with `disabledReason` toast/hint), `loading` (`Skeleton`), `empty` (`EmptyState`), `error` (`ErrorState` keeping user input + next step), `offline`, and `success` closure. |
| **Stress Resilience** | Prototype p.53 | Clean wrapping/layout at `2.0×` text scale, narrow 320–360 px screens, long bike/place names, and Urdu RTL (`forLanguage`). |

---

## 3. Animations & Micro-Interactions Spec

Uses `react-native-reanimated` (`4.7.1`), `react-native-gesture-handler` (`~3.3.0`), and `react-native-svg` (`15.16.0`), adhering to [packages/tokens/src/layout.ts](../packages/tokens/src/layout.ts) (`motion.duration`: `150 / 200 / 250 ms`, `spring: { damping: 18, stiffness: 220 }`, `rideModeMaxDuration: 150 ms`). **All animations check `useReducedMotion()` and degrade cleanly to instant/crossfade.**

1. **`PressableX` / `Button` / `Card` tactile press:** Animated spring scale (`0.98` on press-in, `1.0` on release) synced with `haptic.light()` (keeping plain resolved style objects on Android so NativeWind never drops styles).
2. **`SegmentedControl` sliding indicator:** Animated brand-orange indicator pill gliding smoothly (`withTiming` 180 ms) behind the active tab instead of hard snapping.
3. **`TabBar` active micro-transition:** Smooth active tint + subtle icon lift on tab selection; crisp press feedback on the raised central `RIDE` button.
4. **`HoldButton` / `SosButton` progress ring:** Already animates `0 → 100%` SVG stroke + snap-back on early release; keep and pair with subtle scale compression (`0.97`) while holding.
5. **`Sheet` & `Dialog` choreography:** Coordinated backdrop scrim opacity fade (`200 ms`) + spring sheet slide / subtle dialog scale (`0.96 → 1.0`).
6. **`Toast` entrance + Undo countdown:** Slide-up spring (`200 ms`) + subtle bottom progress bar depleting over `3500 ms` / `5000 ms` Undo window.
7. **`BarChart` & `RouteDrawing` reveal:** Smooth bar-height entrance (`220 ms` staggered, disabled when `reduceMotion`) and animated chart selection bar highlight.
8. **`MapSheet` (for map-first views):** Gesture-driven collapsible bottom sheet (`peek` / `half` / `expanded`) with visible handle + accessible toggle button twin (never drag-only per HCI rules).
9. **Restricted zones (no decorative motion):** `HudStats` speed numerals and `CrashCountdown` (`30 s`) remain rock-solid and instant to read.

---

## 4. IA & Visual Hierarchy Upgrades (Strava Craft + DOM Identity)

### A. `Home` (`apps/mobile/src/app/(tabs)/index.tsx`)
- **Problem now:** Stacked alert cards + giant 96 px emblem card with **8 full-width stacked vertical buttons** pushes `HomeFeed` off-screen.
- **Target Strava-clean layout:**
  1. **Compact Status/Priority Strip** (only shown when actionable): `StopOfferBanner`, compact `Finish setup` progress chip/card, and a single combined **Attention strip** for urgent dues/papers/maintenance (instead of 3 separate tall cards).
  2. **Compact Quick-Start & Horizontal Tool Rail:** A sleek hero Ride launcher row (`Start Ride` primary CTA + active bike subtitle + `Beacon`/`Parking` quick triggers) followed by a **horizontal peeking Quick-Tools strip** (`Planner`, `Papers`, `Parking`, `Family`, `Beacon`, `Ask AI`)—using Gestalt **Closure** (next tile peeks at screen edge) and cutting vertical clutter by ~70%.
  3. **`HomeFeed` front and center:** Rich Strava-style `FeedCard`s (`Rider + time + title` → `RouteDrawing` thumbnail → `3-column tabular metrics` → `Rev` action).

### B. `Rides` (`apps/mobile/src/app/(tabs)/rides.tsx`)
- **Group Rides ↔ History** via animated `SegmentedControl`.
- **History:** Crisp Strava-style summary header (month/week totals in tabular figures) + scannable ride cards showing route preview/date, bold metric trio (`km · duration · avg km/h`), and clean hairline week dividers.

### C. `RIDE` / `Pre-Ride` / `RideMode` / `Summary` / `Activity Detail`
- **`Pre-Ride` (`/ride/pre-ride`):** Readiness status bar (GPS + Battery + Active Bike + Weather risk line) grouped cleanly above mode selector (`Solo` / `Group`) and a thumb-zone `Start Ride` CTA.
- **`RideMode` (`/ride/ridemode`):** Preserve strict 3-zone HUD, ≥ 72 dp targets, 96 dp SOS, rain lock, and speed lockout. Replace the `"mapComingSoon"` stub on Panel 3 (`MapPanel`) with a live `RideMap` / position view using the existing GPS track!
- **`Ride Summary` (`/ride/summary/[localId]`):** **Fix duplicate map placeholder bug** (remove the leftover `"mapComingSoon"` `route-map` box under `stat-grid` since `RideMap` is already rendered above it). Elevate the 5-metric grid into a tight Strava-style stat block, clean `AnalyticsCard`, persistent `TextField` labels, grouped visibility selector with radio affordance, and `"Ride saved ✓"` closure card.
- **`Activity Detail` (`/activity/[id]`):** Same crisp Strava hero map + tabular stat grid + analytics + clean grouped action bar (`Export GPX` / `Delete`).

### D. `Nearby` (`apps/mobile/src/app/(tabs)/nearby.tsx`) & `Planner` (`/planner`)
- **Map-first option & cleaner filtering:** Replace the stacked form-like filter pile (`location` + `chips` + `radius` + `switch` + `view toggle`) with a tight **horizontal category chip strip**, a compact single-row **Filter & View bar** (`Radius` + `Open only` + `List/Map`), and when in Map mode, a full-height map canvas with floating controls and `PlaceCard` list below/in sheet—keeping all existing `testID`s intact.
- **`Planner` (`/planner`):** Lead with the interactive route map (`MapPicker`), compact Start/Via/Dest route card (like a navigation app's top route card), clean `Profile` + `Tank` selectors, fuel-stop `PlanResult`, and grouped export/save/offline-pack footer.

### E. `You` (`apps/mobile/src/app/(tabs)/you.tsx`) & `Settings` (`/settings/*`)
- **`You`:** Strava-inspired hero profile card (Avatar, rider display name, active bike badge, quick profile edit) → **`RidingStatsCard`** (12-week animated bar chart + week/month/year totals + `More stats` / `DOM Wrapped`) → **3 clean grouped sections** (`Garage & Care`: Garage, Papers, Dues · `Safety & Circle`: Emergency contacts, Safety & Crash, Rescue Tag, Family Beacon · `App`: Notifications, Settings).
- **`Settings` (`/settings`):** Consolidate into clean grouped sections (**Appearance & Look** · **RideMode Controls** · **Safety & Contacts** · **Account & Data** · **Developer** outside prod) using single `Card` containers with internal `Divider`s instead of 8 isolated cards.

---

## 5. Screen-by-Screen Implementation Plan (6 Waves)

| Wave | Scope | Key Files |
|---|---|---|
| **1 (Done)** | UI/HCI Spec Sheet | `docs/UI_HCI_SPEC.md` |
| **2** | Core Design System & Animations | `design/components/{PressableX,Button,Surface,Inputs,Overlays,Toast,TabBar,Chips,States}.tsx`, `features/shell/Header.tsx`, `features/stats/BarChart.tsx` |
| **3** | Primary Tabs (`Home`, `Rides`, `RIDE`, `Nearby`, `You`) | `app/(tabs)/{index,rides,ride,nearby,you}.tsx`, `features/social/{HomeFeed,FeedCard}.tsx`, `features/stats/RidingStatsCard.tsx`, `features/places/PlaceCard.tsx` |
| **4** | Ride, Map & Planner Flows | `app/ride/{pre-ride,ridemode,summary/[localId]}.tsx`, `app/activity/[id].tsx`, `app/planner/{index,saved,pack/[id]}.tsx`, `features/maps/*`, `features/ride/PreRideSheet.tsx` |
| **5** | Auth, Onboarding, Garage, Papers, Social & Settings | `app/(auth)/*`, `app/(onboarding)/*`, `app/garage/*`, `app/papers/*`, `app/{people,family,notifications,parking,place/*,rider/*,you/*}`, `app/settings/*` |
| **6** | Safety, Events/Convoy & Full Verification | `app/sos/*`, `app/event/*`, `pnpm verify`, `pnpm a11y:web`, `pnpm bundle:check:prod`, web/mobile screenshots |
