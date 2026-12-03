/**
 * Source data for docs/screens/: one entry per route in apps/mobile/src/app.
 * `out` lists the screens this one opens (checked against router.push/replace calls in the code).
 * "How you get here" in each file is computed from everyone else's `out`, plus `in` for entries
 * that come from outside the app (notifications, deep links, the OS).
 * Regenerate with: node tools/screens/generate.mjs
 */

// Things many screens share, documented once in README.md.
export const HEADER = 'header'; // shell/Header: Back, notifications bell, SOS pill, LIVE pill, Beacon pill

export const AREAS = [
  ['system', 'App shell, layouts and redirects'],
  ['auth', 'Sign in and accounts'],
  ['onboarding', 'Onboarding (first run)'],
  ['tabs', 'The five tabs'],
  ['ride', 'Recording a ride'],
  ['events', 'Group rides and convoy'],
  ['safety', 'Safety and SOS'],
  ['nearby', 'Nearby places and parking'],
  ['garage', 'Garage, maintenance and dues'],
  ['papers', 'Papers wallet'],
  ['planner', 'Route planner and offline packs'],
  ['social', 'People, riders and activity'],
  ['you', 'You: profile and stats'],
  ['settings', 'Settings'],
  ['dev', 'Developer screens (not in production)'],
];

/** @type {Array<{route:string,file:string,area:string,title:string,feature:string,purpose:string,shows:string[],out?:Array<[string,string]>,in?:Array<[string,string]>,header?:boolean,notes?:string[]}>} */
export const SCREENS = [
  // ───────────── system ─────────────
  {
    route: '(root layout)', file: '_layout.tsx', area: 'system', title: 'Root layout', feature: 'F0.1, F1.1, F1.2, F1.6, F2.1, F3.2',
    purpose: 'Not a screen you see. It wraps every screen: holds the splash, loads fonts and translations, starts the session, and decides where a rider belongs (sign in, onboarding or the app).',
    shows: [
      'Animated splash while fonts and the session load (`auth-loading`).',
      'Providers: gestures, safe area, React Query, theme (dark / Sun / auto), toasts, glass backdrop.',
      'Route guard (`features/auth/routeGuard.ts`): signed out → Sign in; signed in but not onboarded → Onboarding; otherwise the app.',
      'Starts background services: crash detection, live sharing, convoy, Family Beacon arrival notices, push-token sync.',
      'Routes notification taps and deferred deep links to the right screen.',
    ],
    out: [
      ['/sign-in', 'route guard: no session'],
      ['/setup', 'route guard: onboarding not finished'],
      ['/', 'route guard: signed in and onboarded'],
      ['/sos/countdown', 'crash detector fires while riding'],
      ['/notifications', 'n/a (taps on a notification open the route in its payload)'],
    ].filter(([r]) => r !== '/notifications'),
  },
  {
    route: '(tabs layout)', file: '(tabs)/_layout.tsx', area: 'system', title: 'Tab bar layout', feature: 'F1.6',
    purpose: 'The five-tab shell: Home · Rides · RIDE (raised centre button) · Nearby · You. Every tab can be reached from every other tab with one tap.',
    shows: ['Custom tab bar (glass when the glass look is on, blurred otherwise).', 'The RIDE button is raised and orange, the primary action of the app.'],
    out: [['/', 'Home tab'], ['/rides', 'Rides tab'], ['/ride', 'RIDE tab'], ['/nearby', 'Nearby tab'], ['/you', 'You tab']],
  },
  {
    route: '(onboarding layout)', file: '(onboarding)/_layout.tsx', area: 'system', title: 'Onboarding layout', feature: 'F1.3',
    purpose: 'Stack for the onboarding steps. Loads the saved onboarding draft for the signed-in rider so a half-finished setup resumes where it stopped.',
    shows: ['No UI of its own.'],
  },
  {
    route: '/+not-found', file: '+not-found.tsx', area: 'system', title: 'Unknown route', feature: 'F1.6',
    purpose: 'Any route or deep link the app does not know falls back safely to Home instead of a dead end.',
    shows: ['Redirects to Home straight away.'],
    out: [['/', 'always']],
    in: [['(any unknown link)', 'a mistyped or outdated deep link']],
  },
  {
    route: '/auth/callback', file: 'auth/callback.tsx', area: 'system', title: 'Sign-in return (OAuth callback)', feature: 'F1.2',
    purpose: 'Where Google and Apple send the rider back after signing in. Normally the in-app browser handles it; if the OS opens it as a page, it shows progress and the route guard moves on.',
    shows: ['A progress message (`auth-callback`).'],
    in: [['(Google / Apple)', 'returning from the provider sign-in page']],
  },
  {
    route: '/r/[code]', file: 'r/[code].tsx', area: 'system', title: 'Share-link redirect (/r/code)', feature: 'F1.6',
    purpose: 'The short link riders share on WhatsApp (`dom://r/<code>` or the live site `/r/<code>`). Sends the rider to the ride looked up by its code.',
    shows: ['No UI; redirects.'],
    out: [['/event/by-code/[code]', 'a code is present'], ['/', 'no code']],
    in: [['(deep link)', 'tapping a shared ride link']],
  },
  {
    route: '/e/[id]', file: 'e/[id].tsx', area: 'system', title: 'Ride-id redirect (/e/id)', feature: 'F1.6',
    purpose: 'Deep link by ride id. Opens the ride page.',
    shows: ['No UI; redirects.'],
    out: [['/event/[id]', 'an id is present'], ['/', 'no id']],
    in: [['(deep link)', 'a link with a ride id']],
  },

  // ───────────── auth ─────────────
  {
    route: '/sign-in', file: '(auth)/sign-in.tsx', area: 'auth', title: 'Sign in', feature: 'F1.2',
    purpose: 'First screen for a signed-out rider. Phone comes first (most familiar in Pakistan), then Google, email sign up / log in, and Apple on iOS.',
    shows: [
      'DOM emblem, title and a short line about the app; theme toggle top right.',
      'Buttons: Continue with phone, Continue with Google, Sign up / Log in (email), Continue with Apple (iOS only).',
      'A caution pill when offline or Supabase is not configured; every button then says why it is disabled.',
      'Terms line.',
      'Non-production only: "Skip sign-in" (dev rider), Component gallery and Simulation links, and the environment label.',
    ],
    out: [['/phone', 'Continue with phone'], ['/sign-up', 'Sign up'], ['/log-in', 'Log in'], ['/dev/gallery', 'Gallery (dev builds)'], ['/dev/menu', 'Simulation (dev builds)']],
    in: [['(route guard)', 'whenever there is no session, including after Sign out']],
    notes: ['Google/Apple open the provider in an in-app browser and come back through `/auth/callback`.'],
  },
  {
    route: '/phone', file: '(auth)/phone.tsx', area: 'auth', title: 'Phone number', feature: 'F1.2',
    purpose: 'Type a Pakistani mobile number to receive a one-time code.',
    shows: ['Number field with +92 pre-filled, formatted as you type and checked before sending.', 'Send code button.', 'The number is kept if you come back.'],
    out: [['/otp', 'Send code succeeds']],
  },
  {
    route: '/otp', file: '(auth)/otp.tsx', area: 'auth', title: 'Code entry (OTP)', feature: 'F1.2',
    purpose: 'Type the 6-digit SMS code. Submits by itself at 6 digits.',
    shows: ['Code field; "Verifying…" state.', 'Resend button with a visible timer and its reason.', 'Change number link.', 'Errors say what to do next.'],
    out: [['/phone', 'Change number']],
    notes: ['After a correct code the session starts and the route guard moves on (onboarding or Home).'],
  },
  {
    route: '/sign-up', file: '(auth)/sign-up.tsx', area: 'auth', title: 'Create account (email)', feature: 'F1.2',
    purpose: 'Create an account with email and password. Checked before sending; nothing typed is cleared on error.',
    shows: ['Email and password fields.', 'Create account button and a form error line.', '"Already have an account? Log in".'],
    out: [['/verify-email', 'account created, confirm the email'], ['/log-in', 'Log in instead']],
  },
  {
    route: '/log-in', file: '(auth)/log-in.tsx', area: 'auth', title: 'Log in (email)', feature: 'F1.2',
    purpose: 'Log in with email and password. A wrong email and a wrong password show the same message, so accounts cannot be probed.',
    shows: ['Email and password fields, Log in button, form error.', 'Forgot password and Sign up links.'],
    out: [['/reset-password', 'Forgot password'], ['/sign-up', 'Sign up'], ['/verify-email', 'email not confirmed yet']],
  },
  {
    route: '/verify-email', file: '(auth)/verify-email.tsx', area: 'auth', title: 'Confirm email', feature: 'F1.2',
    purpose: 'Type the code from the confirmation email. A code instead of a link, so nothing depends on opening a browser.',
    shows: ['Code field, Confirm button, Resend email.', 'Log in link.'],
    out: [['/log-in', 'Log in'], ['/sign-up', 'go back to sign up']],
  },
  {
    route: '/reset-password', file: '(auth)/reset-password.tsx', area: 'auth', title: 'Forgot password', feature: 'F1.2',
    purpose: 'Ask for a reset code, then type it together with the new password on the same screen.',
    shows: ['Email field and Send code.', 'Code + new password fields and Save password.', 'Change email link.'],
  },

  // ───────────── onboarding ─────────────
  {
    route: '/setup', file: '(onboarding)/setup.tsx', area: 'onboarding', title: 'Onboarding entry / resume', feature: 'F1.3',
    purpose: 'Where the route guard sends a rider who has not finished onboarding. Reads the saved step and resumes there.',
    shows: ['A brief loading state (`onboarding-screen`), then a redirect.'],
    out: [['/welcome', 'first time'], ['(saved step)', 'any later step it was left on']].filter(([r]) => r !== '(saved step)'),
    in: [['(route guard)', 'signed in but onboarding not finished']],
  },
  {
    route: '/welcome', file: '(onboarding)/welcome.tsx', area: 'onboarding', title: 'Welcome carousel (step 0)', feature: 'F1.3',
    purpose: 'Three swipeable cards introducing what DOM promises: ride tracking, group rides, safety.',
    shows: ['3 cards with page dots.', 'Get started.', 'Sign in / Sign out link (for the wrong account).'],
    out: [['/profile', 'Get started'], ['/sign-in', 'Sign in / Sign out']],
  },
  {
    route: '/profile', file: '(onboarding)/profile.tsx', area: 'onboarding', title: 'Your profile (step 1)', feature: 'F1.3',
    purpose: 'Name the rider. Photo and city are optional; the display name is required.',
    shows: ['Avatar picker.', 'Name (required), city, phone.', 'Continue; Back.'],
    out: [['/bike', 'Continue']],
  },
  {
    route: '/bike', file: '(onboarding)/bike.tsx', area: 'onboarding', title: 'Your bike (step 2)', feature: 'F1.3',
    purpose: 'Add the first bike. Pakistani make/model presets with autocomplete, year, petrol or EV, engine or battery capacity. Can be skipped.',
    shows: ['Preset chips (e.g. Honda CD 70), make and model fields with suggestions.', 'Year and capacity fields, fuel type.', 'Continue and "Skip for now".'],
    out: [['/contacts', 'Continue or Skip']],
  },
  {
    route: '/contacts', file: '(onboarding)/contacts.tsx', area: 'onboarding', title: 'Emergency contacts (step 3)', feature: 'F1.3',
    purpose: 'Add at least one person to alert after a crash: pick from the phone book or type a PK number.',
    shows: ['Pick from phone book.', 'Name + phone fields and Add.', 'List of added contacts with Remove.', 'Skipping shows a warning with effect-named buttons: [Add contact] [Skip anyway].'],
    out: [['/permissions/[kind]', 'Continue (first permission primer)']],
  },
  {
    route: '/permissions/[kind]', file: '(onboarding)/permissions/[kind].tsx', area: 'onboarding', title: 'Permission primers (step 4)', feature: 'F1.3',
    purpose: 'One screen per permission (location, background location, motion, notifications, phone…). Each explains in plain words what it is used for and what it is NOT used for, before the OS prompt.',
    shows: ['Primer text for that permission; Allow and Not now.', 'If denied: the consequence and an Open Settings button.', 'A denied permission never blocks finishing onboarding.'],
    out: [['/permissions/[kind]', 'next permission in the list'], ['/crash', 'after the last permission']],
  },
  {
    route: '/crash', file: '(onboarding)/crash.tsx', area: 'onboarding', title: 'Crash detection & auto-dial (step 5)', feature: 'F1.3',
    purpose: 'Explains how crash detection works (impact → speed drop → stillness → 30 s countdown → alerts) and its limits, then asks for choices.',
    shows: ['Crash detection switch (on by default).', 'Android: auto-dial switch (off by default, explicit opt-in). iOS: a note that auto-dial is not possible.', 'Continue.'],
    out: [['/tutorial', 'Continue']],
  },
  {
    route: '/tutorial', file: '(onboarding)/tutorial.tsx', area: 'onboarding', title: 'RideMode gesture practice (step 6)', feature: 'F1.3, F2.3',
    purpose: 'Practise the five RideMode gestures before the first ride.',
    shows: ['Five cards: swipe down (regroup), swipe up (quick-find), double-tap (status), swipe sideways (panels), hold 3 s (SOS).', 'Each card has a practice area with haptic feedback and a "Done" confirmation.', 'Finish and Skip.'],
    out: [['/ready', 'Finish or Skip (from onboarding)']],
  },
  {
    route: '/ready', file: '(onboarding)/ready.tsx', area: 'onboarding', title: 'Ready summary (step 7)', feature: 'F1.3',
    purpose: 'Shows what is set up and what is missing, lets the rider fix gaps, then saves onboarding as finished (online, or queued offline).',
    shows: ['Rows for location and notifications with "Turn on" buttons.', 'Go to Home.'],
    out: [['/', 'Go to Home (via the route guard once onboarding is saved)']],
  },

  // ───────────── tabs ─────────────
  {
    route: '/', file: '(tabs)/index.tsx', area: 'tabs', title: 'Home', feature: 'F1.6, F1.3, F6.3, F6.5, F6.6, F7.1, F7.7, F3.7',
    purpose: 'The dashboard: what needs attention, a quick way to start riding, shortcuts, and the feed of rides from people you follow.',
    header: true,
    shows: [
      '"Finish setup" card while location, notifications or an emergency contact are missing, each with its own button.',
      'Cards when something is due: road tax / challans (dues), an expiring paper, maintenance due.',
      'Start ride button.',
      'Shortcuts: Make me visible (roadside beacon), Save parking / Find my bike, Papers, Ask AI, Route planner, Tell family (Family Beacon).',
      '"Stopped on the roadside?" banner offering the beacon after an unplanned stop.',
      'Feed of followed riders\' rides; at its end, swipe up or tap to find group rides.',
      'Dev builds: Gallery and Simulation links.',
    ],
    out: [
      ['/ride', 'Start ride'], ['/sos/beacon', 'Make me visible / stop-offer banner'], ['/parking', 'Save parking / Find my bike'],
      ['/papers', 'Papers, or an expiring-paper card'], ['/ai/[id]', 'Ask AI'], ['/planner', 'Route planner'], ['/family', 'Tell family'],
      ['/garage/dues/[id]', 'dues card'], ['/garage/maintenance/[id]', 'maintenance-due card'], ['/you/profile', 'Finish setup: add a number'],
      ['/rides', 'end of feed → Discover'], ['/people', 'Find people (feed)'], ['/rider/[id]', 'a rider on a feed card'],
      ['/dev/gallery', 'dev builds'], ['/dev/menu', 'dev builds'],
    ],
  },
  {
    route: '/rides', file: '(tabs)/rides.tsx', area: 'tabs', title: 'Rides tab', feature: 'F4.1, F4.2, F2.5',
    purpose: 'Two views in one tab: Group rides (discover, join by code, rides you host or go to, drafts) and History (your recorded rides).',
    header: true,
    shows: [
      'Tabs: Group rides · History.',
      'Group rides → Discover: filter chips (this weekend, near me, pace, bike) with a visible count, search, Join by code; My rides: Hosting · Going · Past, plus drafts.',
      'Create a ride button.',
      'History: rides grouped by month and week with totals; empty state with a "start a ride" action.',
    ],
    out: [
      ['/event/create/route', 'Create a ride, or a draft'], ['/event/[id]', 'a ride in Discover / My rides'], ['/event/by-code/[code]', 'Join by code'],
      ['/activity/[id]', 'a ride in History'], ['/ride/pre-ride', 'empty-history action'],
    ],
  },
  {
    route: '/ride', file: '(tabs)/ride.tsx', area: 'tabs', title: 'RIDE tab', feature: 'F2.1',
    purpose: 'The raised centre tab. Starts a ride, recovers an interrupted one, and confirms the last saved ride.',
    header: true,
    shows: ['Opens the pre-ride sheet.', '"Recover ride?" dialog when the app was killed mid-ride.', '"Ride saved ✓" banner after a ride.'],
    out: [['/ride/pre-ride', 'start a ride'], ['/ride/recording', 'resume an interrupted ride']],
  },
  {
    route: '/nearby', file: '(tabs)/nearby.tsx', area: 'tabs', title: 'Nearby', feature: 'F5.2',
    purpose: 'Find a petrol pump, mechanic, tyre/puncture shop, EV charger or hospital. List first (best with a screen reader); the map is a toggle. Every state has a way forward.',
    header: true,
    shows: [
      'Category chips; List / Map toggle; radius; "Hide closed".',
      'Place cards: distance, open now, Call, Navigate.',
      'States: loading, empty (with Widen search and Add a spot), offline banner (cached results), location off.',
      'Data attribution line (OSM etc.).',
    ],
    out: [['/place/[id]', 'a place card'], ['/place/add', 'Add a spot']],
  },
  {
    route: '/you', file: '(tabs)/you.tsx', area: 'tabs', title: 'You tab', feature: 'F1.4',
    purpose: 'The rider\'s own hub: profile, stats, garage, safety and settings.',
    header: true,
    shows: [
      'Profile card (name, phone) and active bike.',
      'Riding stats card (this week / month) → More stats.',
      'Rows: Garage, Emergency contacts, Safety, Notifications, Settings.',
      'Dev builds: Gallery and Simulation.',
    ],
    out: [
      ['/you/profile', 'profile card'], ['/you/stats', 'stats card'], ['/garage', 'Garage'], ['/settings/contacts', 'Emergency contacts'],
      ['/settings/safety', 'Safety'], ['/notifications', 'Notifications'], ['/settings', 'Settings'], ['/dev/gallery', 'dev builds'], ['/dev/menu', 'dev builds'],
    ],
  },

  // ───────────── ride ─────────────
  {
    route: '/ride/pre-ride', file: 'ride/pre-ride.tsx', area: 'ride', title: 'Pre-ride', feature: 'F2.1',
    purpose: 'Last check before recording: bike, solo or group, GPS quality and battery. Back works until Start is tapped.',
    header: true,
    shows: ['GPS status (blocks a start with poor signal unless "Start anyway").', 'Low-battery banner.', 'Ride mode control (solo / group).', 'Collapsible 5-item quick check.', 'Start ride.'],
    out: [['/ride/ridemode', 'Start ride'], ['/ride', 'Back when there is no history']],
  },
  {
    route: '/ride/recording', file: 'ride/recording.tsx', area: 'ride', title: 'Recording (legacy redirect)', feature: 'F2.2',
    purpose: 'Old recording screen kept only as a redirect so old links and back-stack entries still resolve.',
    shows: ['No UI; redirects (`recording-redirect`).'],
    out: [['/ride/ridemode', 'always']],
  },
  {
    route: '/ride/ridemode', file: 'ride/ridemode.tsx', area: 'ride', title: 'RideMode HUD', feature: 'F2.2, F2.3, F2.4, F4.5',
    purpose: 'The screen while riding. Full-screen, true black, no tab bar, screen kept awake. Glanceable numbers and gestures instead of buttons.',
    shows: [
      'Status strip (GPS, LIVE pill, weather/risk chips); long-press it for Sun mode.',
      '3-panel pager: Stats (speed, time, distance) · Convoy (leader→sweep bar) · Map.',
      'Gestures: double-tap = spoken status, swipe up = quick-find fuel/mechanic, swipe down = Regroup with a 5 s Undo bar, swipe sideways = panels.',
      'SOS hold button (3 s) bottom-left; mic chip bottom-right for voice commands; Stop hold.',
      'Convoy alerts (behind / ahead / signal lost) and quick messages.',
      'Rain lock: only the designated areas take touches.',
    ],
    out: [['/ride/summary/[localId]', 'hold Stop'], ['/sos/status/[incidentId]', 'SOS held 3 s'], ['/ride', 'Stop with nothing recorded']],
  },
  {
    route: '/ride/summary/[localId]', file: 'ride/summary/[localId].tsx', area: 'ride', title: 'Ride summary', feature: 'F2.5',
    purpose: 'Shown after a ride stops: name it, choose who sees it, and save or discard.',
    header: true,
    shows: [
      'Route map and stat grid (distance, time, speeds, elevation) with analytics.',
      'Auto-generated title (editable), notes, visibility picker in plain words.',
      'Save → "Ride saved ✓"; Share card with templates; Discard behind a dialog with a 5 s undo.',
    ],
    out: [['/ride', 'Done / Discard']],
  },
  {
    route: '/activity/[id]', file: 'activity/[id].tsx', area: 'ride', title: 'Saved ride (activity detail)', feature: 'F2.5, F7.5',
    purpose: 'A ride from History: map, stats, notes, analytics, GPX export and delete.',
    header: true,
    shows: ['Map and stats.', 'Notes.', 'Analytics card (lean, braking etc. where available).', 'Export GPX.', 'Delete with confirmation and a 5 s undo.'],
  },

  // ───────────── events ─────────────
  {
    route: '/event/create/route', file: 'event/create/route.tsx', area: 'events', title: 'Create ride · Step 1: Map & route', feature: 'F4.1',
    purpose: 'Map-first, like a navigation app. The map fills the screen; a card on top takes Start, optional Stops and Destination; a panel at the bottom shows the route and moves on.',
    shows: [
      'Back button and the fields card: Start, up to 5 Stops, Destination; Swap; clear / remove buttons.',
      'Typing searches places; "Your location" for the Start; tapping the map fills the field you are in.',
      'Bottom panel (hidden while typing): resume-draft card, route summary (duration, distance, "By motorcycle"), route failed → Retry / Skip, Add stops, Next.',
    ],
    out: [['/event/create/basics', 'Next'], ['/', 'Back when there is no history']],
  },
  {
    route: '/event/create/basics', file: 'event/create/basics.tsx', area: 'events', title: 'Create ride · Step 2: Basics', feature: 'F4.1',
    purpose: 'Title, date and time, cover picture, and a name for the meeting point.',
    shows: ['Title field.', 'Meeting point name.', 'Date and time pickers.', 'Cover presets or upload.', 'Next (says what is still missing).'],
    out: [['/event/create/details', 'Next']],
  },
  {
    route: '/event/create/details', file: 'event/create/details.tsx', area: 'events', title: 'Create ride · Step 3: Details', feature: 'F4.1',
    purpose: 'Pace, bike class, capacity, who can see it, approval, and rules.',
    shows: ['Pace choice with help.', 'Bike class chips.', 'Capacity − / +.', 'Visibility (public / link only…).', 'Approval switch.', 'Rules text.', 'Back and Next.'],
    out: [['/event/create/review', 'Next'], ['/event/create/route', 'Back when there is no history']],
  },
  {
    route: '/event/create/review', file: 'event/create/review.tsx', area: 'events', title: 'Create ride · Step 4: Review', feature: 'F4.1',
    purpose: 'The ride page exactly as riders will see it, then Publish (or Save changes when editing).',
    shows: ['Event preview.', 'Publish; if blocked, the reasons.', 'Save draft.'],
    out: [['/event/create/done', 'Publish'], ['/event/manage/[id]', 'Save changes (editing)']],
  },
  {
    route: '/event/create/done', file: 'event/create/done.tsx', area: 'events', title: 'Ride published', feature: 'F4.1',
    purpose: 'Closure after publishing: "Your ride is live ✓" with the next useful actions.',
    shows: ['Confirmation.', 'Share (WhatsApp etc.).', 'Manage ride.', 'Back to Rides.'],
    out: [['/event/manage/[id]', 'Manage ride'], ['/rides', 'Back to Rides']],
  },
  {
    route: '/event/[id]', file: 'event/[id].tsx', area: 'events', title: 'Ride page', feature: 'F4.2',
    purpose: 'One group ride. Time, meeting point and your RSVP come first, details later. A sticky RSVP bar says your state in words ("You\'re going ✓").',
    header: true,
    shows: [
      'Time card with Add to calendar; meeting-point card with Directions.',
      'Who is going (count and list); organiser updates.',
      'Share.',
      'Sticky RSVP bar: Going / Maybe / Request to join / Leave.',
      'Ride-day buttons: Open lobby, Open convoy; for the host: Manage.',
    ],
    out: [['/event/lobby/[id]', 'Open lobby'], ['/event/convoy/[id]', 'Open convoy'], ['/event/manage/[id]', 'Manage (host)'], ['/rides', 'ride not found / Back to Rides']],
    in: [['(push notification)', 'an organiser update on a ride you are going to']],
  },
  {
    route: '/event/by-code/[code]', file: 'event/by-code/[code].tsx', area: 'events', title: 'Open ride by code', feature: 'F1.6, F4.2',
    purpose: 'Looks a ride up by its share code and opens it. Shows a clear message if the code is wrong.',
    header: true,
    shows: ['Loading, then redirect; or "ride not found" with a way back.'],
    out: [['/event/[id]', 'code found'], ['/rides', 'not found → Back to Rides']],
  },
  {
    route: '/event/manage/[id]', file: 'event/manage/[id].tsx', area: 'events', title: 'Manage ride (host)', feature: 'F4.1',
    purpose: 'For the organiser: Attendees · Updates · Settings.',
    header: true,
    shows: [
      'Attendees list; pending requests with Approve / Decline.',
      'Post an update (notifies everyone going or maybe); list of past updates.',
      'Edit ride (back into the wizard); edits that move time / meeting point / route post an update automatically.',
      'Share; Open lobby; End ride; Cancel ride with a reason (the dialog names the effect).',
    ],
    out: [['/event/create/route', 'Edit ride'], ['/event/lobby/[id]', 'Open lobby']],
    in: [['(push notification)', 'someone asked to join your ride']],
  },
  {
    route: '/event/lobby/[id]', file: 'event/lobby/[id].tsx', area: 'events', title: 'Ride-day lobby', feature: 'F4.3, F4.4',
    purpose: 'Before the ride starts. Riders check in automatically at the meeting point or by scanning the host\'s QR. The host sees who is missing, gives Lead / Sweep, and starts the ride. Refreshes every 10 s.',
    header: true,
    shows: [
      'Meeting point, distance, Directions, ETA chips ("10 min away").',
      'Your check-in state; Scan QR (rider) / Show QR (host).',
      'Checked-in list with roles; remove dialog.',
      'Start ride (host) with confirmation; "Ride is live" banner and Join convoy.',
    ],
    out: [['/event/convoy/[id]', 'Join / open convoy'], ['/rides', 'lobby closed → Back to Rides']],
  },
  {
    route: '/event/convoy/[id]', file: 'event/convoy/[id].tsx', area: 'events', title: 'Convoy', feature: 'F4.4, F4.5',
    purpose: 'Everyone sharing their position on a live ride, as a list in words (role, distance from me, how old the position is) and the same riders on a map. You only see others while you share yours.',
    header: true,
    shows: ['Convoy map.', 'Rider list.', 'Quick pings: Regroup, Pulling over.', '"Not live" state with a way back.'],
    out: [['/rides', 'ride not live → Back to Rides']],
  },

  // ───────────── safety ─────────────
  {
    route: '/sos/manual', file: 'sos/manual.tsx', area: 'safety', title: 'Manual SOS & help menu', feature: 'F3.3',
    purpose: 'Opened by the SOS pill on every screen. Holding the big button for 3 s sends an SOS at once; letting go earlier cancels. When stopped, a help menu offers emergency or non-urgent help.',
    header: true,
    shows: ['3 s hold button with a filling ring.', '"Test number" notice in non-production builds.', 'Help menu: emergency tiles and non-urgent tiles (puncture, out of fuel…).'],
    out: [['/sos/status/[incidentId]', 'hold completes'], ['/sos/help-circle', 'a non-urgent problem']],
  },
  {
    route: '/sos/countdown', file: 'sos/countdown.tsx', area: 'safety', title: 'Crash countdown', feature: 'F3.2',
    purpose: 'Full-screen 30 s countdown after a suspected crash. The whole bottom half is "I\'M OK".',
    shows: ['Caution header, big countdown number and progress bar, a spoken/live caption every second.', 'I\'M OK (tap or 1 s hold anywhere in the bottom half) cancels.', '"Send help now" skips the wait.'],
    out: [['/sos/status/[incidentId]', 'countdown ends or Send help now'], ['/', 'I\'M OK (or Back)']],
  },
  {
    route: '/sos/status/[incidentId]', file: 'sos/status/[incidentId].tsx', area: 'safety', title: 'SOS status', feature: 'F3.2, F3.4',
    purpose: 'What has actually happened after an SOS, as a timestamped checklist. It never claims an ambulance is coming.',
    shows: [
      '"Help is being requested" header; motorway notice when relevant.',
      'Live checklist: group pushed, SMS sent, call placed… each with its real status.',
      'Offline banner if the phone\'s own SMS composer was used; "server unreached" state.',
      'Nearest hospitals with Call.',
      'I\'m safe (resolve), Call emergency number, Share location again, Make me visible.',
    ],
    out: [['/sos/beacon', 'Make me visible'], ['/', 'I\'m safe → Home']],
    in: [['(push notification)', '"SOS resolved" notice']],
  },
  {
    route: '/sos/rider-down/[incidentId]', file: 'sos/rider-down/[incidentId].tsx', area: 'safety', title: 'Rider down (for the group)', feature: 'F3.5',
    purpose: 'Full-screen alert on other riders\' phones when someone in the group may have crashed. Opened from the push.',
    shows: ['"<Name> may have crashed", distance from this phone (direction only when the convoy engine knows it).', 'Navigate, Call, I\'m going.', 'Who is already going.', 'Spoken once on open.'],
    out: [['/', 'close / missing data']],
    in: [['(push notification)', '"rider down" alert from sos-dispatch']],
  },
  {
    route: '/sos/help-circle', file: 'sos/help-circle.tsx', area: 'safety', title: 'Help circle (non-urgent help)', feature: 'F3.6',
    purpose: 'Ask your people for help with a non-emergency (puncture, out of fuel, breakdown) in 5 steps.',
    shows: ['1 Who should know? 2 What happened? 3 "Sending in 5…" with Cancel. 4 Sent: status, nearby places, call, Make me visible, I\'m moving. 5 Back on the road.'],
    out: [['/sos/beacon', 'Make me visible'], ['/', 'Done']],
  },
  {
    route: '/sos/beacon', file: 'sos/beacon.tsx', area: 'safety', title: 'Roadside beacon', feature: 'F3.7',
    purpose: 'Makes a stopped rider visible on the roadside: the screen flashes orange/white (or a steady light), with a get-safe checklist.',
    shows: ['Photosensitivity warning on first use: Continue / Use steady light.', 'Slow flash (≤ 3 Hz) or steady light.', '4-item get-safe checklist.', 'Torch and tone toggles; battery card; Stop.'],
    out: [['/', 'Stop (when there is no history)']],
  },

  // ───────────── nearby ─────────────
  {
    route: '/place/[id]', file: 'place/[id].tsx', area: 'nearby', title: 'Place detail', feature: 'F5.2',
    purpose: 'One place: hours, phone, address, where the data came from. Call and Navigate stay one tap away.',
    header: true,
    shows: ['Place card with Call and Navigate.', 'Opening hours.', 'Source and last-updated line.'],
    out: [['/nearby', 'place not found → Nearby']],
  },
  {
    route: '/place/add', file: 'place/add.tsx', area: 'nearby', title: 'Add a community spot', feature: 'F5.3',
    purpose: 'Add a place that is not on any map (e.g. a roadside puncture shop). Position comes from GPS; locked while moving; offers duplicates within 40 m first.',
    header: true,
    shows: ['Type, name, optional phone and note.', '"Where" from GPS.', 'Duplicate check: confirm an existing spot or add new.', '"Added ✓" and Done.'],
  },
  {
    route: '/parking', file: 'parking/index.tsx', area: 'nearby', title: 'Parking: find my bike', feature: 'F5.4',
    purpose: 'Save where the bike is parked and find it again: big distance, an arrow pointing at the bike, the note and photo.',
    header: true,
    shows: ['Save parking (or Re-save); note and photo.', 'Distance and arrow; weak-GPS warning.', 'Walking directions.', 'Reminder options.', '"Got my bike" with undo; Close.'],
  },

  // ───────────── garage ─────────────
  {
    route: '/garage', file: 'garage/index.tsx', area: 'garage', title: 'Garage', feature: 'F1.4, F6.3, F6.4, F6.6',
    purpose: 'All your bikes, with each bike\'s shortcuts.',
    header: true,
    shows: ['Bike cards (name, details, odometer).', 'Per bike: Edit, Maintenance, Dues, Ask AI, Delete.', 'Add bike.', 'Loading, empty and error states.'],
    out: [['/garage/new', 'Add bike'], ['/garage/[id]', 'Edit'], ['/garage/maintenance/[id]', 'Maintenance'], ['/garage/dues/[id]', 'Dues'], ['/ai/[id]', 'Ask AI']],
  },
  {
    route: '/garage/new', file: 'garage/new.tsx', area: 'garage', title: 'Add bike', feature: 'F1.4',
    purpose: 'Add a bike with the shared bike form.',
    header: true,
    shows: ['Bike form (make, model, year, fuel, capacity…).', 'Save and Cancel (both go back).'],
  },
  {
    route: '/garage/[id]', file: 'garage/[id].tsx', area: 'garage', title: 'Edit bike', feature: 'F1.4',
    purpose: 'Change a bike\'s details, including the odometer.',
    header: true,
    shows: ['Bike form pre-filled.', 'Save and Cancel (both go back).'],
  },
  {
    route: '/garage/maintenance/[id]', file: 'garage/maintenance/[id].tsx', area: 'garage', title: 'Maintenance', feature: 'F6.3',
    purpose: 'What is due on this bike, in words, plus the service history.',
    header: true,
    shows: ['Odometer and sync.', 'Status per service type (oil, chain, brakes…) with pills.', 'Log a service; Add service.', 'History with delete + undo.', 'Fuel log link; privacy note.'],
    out: [['/garage/service/[id]', 'Add / log a service'], ['/garage/fuel/[id]', 'Fuel log']],
  },
  {
    route: '/garage/service/[id]', file: 'garage/service/[id].tsx', area: 'garage', title: 'Add a service', feature: 'F6.3',
    purpose: 'Record a service: type tiles → date → odometer → cost → workshop. Saving also sets how often to be reminded.',
    header: true,
    shows: ['Service type tiles.', 'Date, odometer, cost, workshop.', 'Reminder interval (km / days) with a note.', 'Save.'],
  },
  {
    route: '/garage/fuel/[id]', file: 'garage/fuel/[id].tsx', area: 'garage', title: 'Fuel log', feature: 'F6.3',
    purpose: 'Litres, cost and odometer per fill; km per litre from full tank to full tank.',
    header: true,
    shows: ['Litres, cost, odometer, Full tank switch, Save.', 'km/l figure.', 'List of fills.'],
  },
  {
    route: '/garage/dues/[id]', file: 'garage/dues/[id].tsx', area: 'garage', title: 'Dues (tax, challans, licence)', feature: 'F6.6',
    purpose: 'Token tax, e-challans and licence for one bike, with links to the OFFICIAL sites. Entered by the rider and kept on the phone.',
    header: true,
    shows: ['Token tax due date.', 'Challans: add (number, amount, date), mark paid, delete; summary.', 'Licence chip.', 'Official portal links (or a note when there are none).', 'Open papers.'],
    out: [['/papers', 'Open papers']],
  },
  {
    route: '/ai/[id]', file: 'ai/[id].tsx', area: 'garage', title: 'Bike assistant (AI chat)', feature: 'F6.4',
    purpose: 'Ask about a bike problem. One question at a time with tappable answers; dangerous symptoms are answered at once by on-phone safety rules; typing is locked while moving; every failure leaves a non-AI way forward.',
    header: true,
    shows: ['Bike chip, intro and privacy note.', 'Messages with tappable options and checklists.', 'Input and Send; thinking / error / retry / limit / moving states.', 'Fallback: find a mechanic; reminder dialog; Reset.'],
    out: [['/nearby', 'find a mechanic'], ['/sos/help-circle', 'get help']],
  },

  // ───────────── papers ─────────────
  {
    route: '/papers', file: 'papers/index.tsx', area: 'papers', title: 'Papers wallet', feature: 'F6.5',
    purpose: 'Licence and each bike\'s papers on the phone, so they work with no signal.',
    header: true,
    shows: ['Licence and per-bike paper cards with expiry.', 'Add buttons per type.', 'Show all to officer.', '"Carry the originals" note.', 'Empty state.'],
    out: [['/papers/edit', 'add or edit a paper'], ['/papers/show', 'Show to officer']],
  },
  {
    route: '/papers/edit', file: 'papers/edit.tsx', area: 'papers', title: 'Add / edit a paper', feature: 'F6.5',
    purpose: 'Photos, number, dates and notes for one paper. Saved on this phone only.',
    header: true,
    shows: ['Front/back photo pickers (camera or gallery), remove photo.', 'Number, dates, note.', 'Save; Delete.'],
  },
  {
    route: '/papers/show', file: 'papers/show.tsx', area: 'papers', title: 'Show to officer', feature: 'F6.5',
    purpose: 'Full-screen, black, brightness up, one paper per page (swipe for the next). The "carry the originals" note is pinned on every page.',
    shows: ['One page per paper.', 'Originals note.', 'Close.'],
  },

  // ───────────── planner ─────────────
  {
    route: '/planner', file: 'planner/index.tsx', area: 'planner', title: 'Route planner', feature: 'F7.6',
    purpose: 'Plan a ride: start, destination and stops; Fastest / Curvy / No highways; fuel stops from your bike\'s range; save or download an offline pack.',
    header: true,
    shows: [
      'Map, start / destination / stops with search and "use here", Undo, Clear.',
      'Profile (Fastest, Curvy, No highways) and tank range.',
      'Plan → result: distance, time, fuel stops.',
      'Save route, Download offline pack, Use for a group ride.',
      'GPX import / export.',
      'Saved routes.',
    ],
    out: [['/event/create/route', 'Use for a group ride'], ['/planner/saved', 'Saved routes']],
  },
  {
    route: '/planner/saved', file: 'planner/saved.tsx', area: 'planner', title: 'Saved routes & offline packs', feature: 'F7.6',
    purpose: 'Saved routes and offline packs with size and age; packs older than 30 days are flagged; delete with Undo. All on the phone.',
    header: true,
    shows: ['Saved routes: open, delete.', 'Offline packs: open, delete, "stale" flag.', 'Empty state.'],
    out: [['/planner', 'open a saved route'], ['/planner/pack/[id]', 'open a pack']],
  },
  {
    route: '/planner/pack/[id]', file: 'planner/pack/[id].tsx', area: 'planner', title: 'Offline pack', feature: 'F7.6',
    purpose: 'Works with NO signal. The route as a line, the places along it by kind (nearest first when there is a position), and the emergency numbers. No map tiles, and it says so.',
    header: true,
    shows: ['Offline badge.', 'Route drawing.', 'Kind chips and place list.', 'Emergency numbers.', 'Missing-pack state.'],
  },

  // ───────────── social ─────────────
  {
    route: '/people', file: 'people/index.tsx', area: 'social', title: 'People', feature: 'F7.1',
    purpose: 'Find riders, see riders from your group rides, and what happened on your side (new followers, Revs).',
    header: true,
    shows: ['Search.', 'Suggested riders (from your group rides).', 'Results with Follow buttons.', 'Your activity.'],
    out: [['/rider/[id]', 'a person']],
  },
  {
    route: '/rider/[id]', file: 'rider/[id].tsx', area: 'social', title: 'Rider page', feature: 'F7.1',
    purpose: 'Another rider: name, city, ride count and distance, Follow / Following, their rides you may see, and Block in a menu.',
    header: true,
    shows: ['Header with follower count and "Follows you".', 'Follow button.', 'Their visible rides (or "no rides").', 'Block / Unblock with a dialog.', 'Back.'],
  },
  {
    route: '/notifications', file: 'notifications.tsx', area: 'social', title: 'Notifications inbox', feature: 'F1.6',
    purpose: 'Received notifications with read / unread state. Tapping one opens what it is about.',
    header: true,
    shows: ['List of notifications.', 'Mark all read.'],
    out: [['(route in the notification)', 'tap a notification']].filter(() => false),
    notes: ['Each notification carries its own route (e.g. a ride page, Manage ride, SOS status), validated before opening.'],
  },
  {
    route: '/family', file: 'family/index.tsx', area: 'social', title: 'Family Beacon', feature: 'F7.7',
    purpose: 'Let family follow one ride live until you arrive. Everyday peace of mind; never an SOS.',
    header: true,
    shows: ['Start a beacon: who sees it (contacts or a typed number), destination, for how many hours, a summary before starting.', 'Live beacon card: Stop, Extend, Send link again.', 'History with Clear.'],
  },

  // ───────────── you ─────────────
  {
    route: '/you/profile', file: 'you/profile.tsx', area: 'you', title: 'Edit profile', feature: 'F1.4',
    purpose: 'Change name, photo, city and phone.',
    header: true,
    shows: ['Profile form.', 'Save and Cancel (both go back).'],
  },
  {
    route: '/you/stats', file: 'you/stats.tsx', area: 'you', title: 'More stats', feature: 'F6.3, F7.5',
    purpose: 'All-time totals, longest ride, what the bike costs per km, and CSV export.',
    header: true,
    shows: ['All-time totals and longest ride.', 'Cost per km (or an empty state).', 'Export rides / bike as CSV.', 'DOM Wrapped.'],
    out: [['/you/wrapped', 'DOM Wrapped']],
  },
  {
    route: '/you/wrapped', file: 'you/wrapped.tsx', area: 'you', title: 'DOM Wrapped', feature: 'F7.5',
    purpose: 'Your year of riding as a short story. Your own rides only; nothing is compared or ranked.',
    header: true,
    shows: ['Year chips.', 'Story cards.'],
  },

  // ───────────── settings ─────────────
  {
    route: '/settings', file: 'settings/index.tsx', area: 'settings', title: 'Settings', feature: 'F1.6',
    purpose: 'Theme and look, links to the other settings, Sign out and Delete account.',
    header: true,
    shows: ['Signed in as…', 'Theme; Glass look switch.', 'Emergency contacts, Gestures, Voice.', 'Sign out; Delete account (dialog).', 'Dev builds: Gallery, Simulation.'],
    out: [['/settings/contacts', 'Emergency contacts'], ['/settings/gestures', 'Gestures'], ['/settings/voice', 'Voice'], ['/dev/gallery', 'dev builds'], ['/dev/menu', 'dev builds']],
    notes: ['Sign out and Delete account end the session; the route guard then shows Sign in.'],
  },
  {
    route: '/settings/safety', file: 'settings/safety.tsx', area: 'settings', title: 'Safety settings', feature: 'F3.2, F3.4, F3.8',
    purpose: 'Crash detection, emergency number and auto-dial, how crash detection works, and the local incident history.',
    header: true,
    shows: ['Crash detection switch and sensitivity.', 'Emergency number: Automatic (1122 / 130) or Custom; Android auto-dial; Test call.', '"How crash detection works" with its limits.', 'Incident history.', 'Rescue Tag.'],
    out: [['/settings/rescue-tag', 'Rescue Tag']],
  },
  {
    route: '/settings/rescue-tag', file: 'settings/rescue-tag.tsx', area: 'settings', title: 'Rescue Tag', feature: 'F3.8',
    purpose: 'A QR sticker / lock-screen image that lets a stranger reach your contacts after a crash. Off by default; nothing is public until switched on and saved.',
    header: true,
    shows: ['On/off switch.', 'Which contacts to show; optional medical notes (≤ 200 chars).', 'Live preview of the public page.', 'Save sticker (PDF), save lock-screen image.', 'Revoke & rotate; scan log.'],
    out: [['/settings/contacts', 'add a contact']],
  },
  {
    route: '/settings/contacts', file: 'settings/contacts/index.tsx', area: 'settings', title: 'Emergency contacts', feature: 'F1.5',
    purpose: 'Who gets the SMS after a crash or SOS.',
    header: true,
    shows: ['Contacts list.', 'Pick from phone book; Add.', 'Preview of the SMS they will receive.'],
    out: [['/settings/contacts/new', 'Add'], ['/settings/contacts/[id]', 'a contact']],
  },
  {
    route: '/settings/contacts/new', file: 'settings/contacts/new.tsx', area: 'settings', title: 'Add emergency contact', feature: 'F1.5',
    purpose: 'Add one contact (name, phone, relation).',
    header: true,
    shows: ['Contact form; Save and Cancel (both go back).'],
  },
  {
    route: '/settings/contacts/[id]', file: 'settings/contacts/[id].tsx', area: 'settings', title: 'Edit emergency contact', feature: 'F1.5',
    purpose: 'Change or remove one contact.',
    header: true,
    shows: ['Contact form pre-filled; Save and Cancel (both go back).'],
  },
  {
    route: '/settings/gestures', file: 'settings/gestures.tsx', area: 'settings', title: 'Gesture settings', feature: 'F2.3',
    purpose: 'How RideMode gestures behave.',
    header: true,
    shows: ['Sensitivity: Standard / Gloves.', 'Show action buttons.', 'Left-handed mirror.', 'Re-map gestures.', 'Replay tutorial.'],
    out: [['/tutorial', 'Replay tutorial']],
  },
  {
    route: '/settings/voice', file: 'settings/voice.tsx', area: 'settings', title: 'Voice settings', feature: 'F2.4',
    purpose: 'Spoken feedback in RideMode.',
    header: true,
    shows: ['Voice on/off.', 'Language (English / Urdu) and speech rate.', 'Announce panel names.', 'Who hears convoy gap alerts.'],
  },

  // ───────────── dev ─────────────
  {
    route: '/dev/gallery', file: 'dev/gallery.tsx', area: 'dev', title: 'Component gallery', feature: 'F0.3',
    purpose: 'Every design component in every state, with live toggles for theme, text size (1–2×) and right-to-left, plus a contrast readout. Used for visual QA. Redirects Home in production.',
    shows: ['Buttons, chips, fields, dialogs, sheets, hold button, SOS pill, charts.', 'Theme / text size / RTL toggles.', 'Contrast summary.'],
    out: [['/', 'production builds']],
  },
  {
    route: '/dev/menu', file: 'dev/menu.tsx', area: 'dev', title: 'Simulation menu', feature: 'F1.7',
    purpose: 'The developer simulation harness: fake GPS rides, bot convoy, simulated crash, voice, clean-state reset. Also opened by `dom://dev/*` links. Production builds get a stub that redirects Home.',
    shows: ['Simulation controls (sim ride, bots, crash, reset…).'],
    out: [['/', 'production builds']],
    in: [['(dev gesture / dev link)', 'the hidden dev gesture or a `dom://dev/...` link']],
  },
  {
    route: '/dev/sim', file: 'dev/sim.tsx', area: 'dev', title: 'Dev link: simulated ride', feature: 'F1.7',
    purpose: '`dom://dev/sim` deep link: starts a simulated GPS ride, then shows the Simulation menu.',
    shows: ['Same as the Simulation menu.'],
    out: [['/dev/menu', 'after applying the command'], ['/', 'production builds']],
    in: [['(dev link)', '`dom://dev/sim`']],
  },
  {
    route: '/dev/crash', file: 'dev/crash.tsx', area: 'dev', title: 'Dev link: simulated crash', feature: 'F1.7',
    purpose: '`dom://dev/crash` deep link: plays a recorded crash trace (leads to the crash countdown), then shows the Simulation menu.',
    shows: ['Same as the Simulation menu.'],
    out: [['/dev/menu', 'after applying the command'], ['/', 'production builds']],
    in: [['(dev link)', '`dom://dev/crash`']],
  },
  {
    route: '/dev/bots', file: 'dev/bots.tsx', area: 'dev', title: 'Dev link: bot convoy', feature: 'F1.7',
    purpose: '`dom://dev/bots?n=4&route=isb-murree` deep link: starts N simulated riders on a route.',
    shows: ['Same as the Simulation menu.'],
    out: [['/dev/menu', 'after applying the command'], ['/', 'production builds']],
    in: [['(dev link)', '`dom://dev/bots`']],
  },
  {
    route: '/dev/bot/[id]/[action]', file: 'dev/bot/[id]/[action].tsx', area: 'dev', title: 'Dev link: control one bot', feature: 'F1.7',
    purpose: '`dom://dev/bot/<id>/<action>` deep link: make one bot fall behind, get ahead, lose signal, etc.',
    shows: ['Same as the Simulation menu.'],
    out: [['/dev/menu', 'after applying the command'], ['/', 'production builds']],
    in: [['(dev link)', '`dom://dev/bot/...`']],
  },
  {
    route: '/dev/reset', file: 'dev/reset.tsx', area: 'dev', title: 'Dev link: clean-state reset', feature: 'F1.7',
    purpose: '`dom://dev/reset` deep link: wipes local state back to a clean start (used between study sessions).',
    shows: ['Same as the Simulation menu.'],
    out: [['/dev/menu', 'after applying the command'], ['/', 'production builds']],
    in: [['(dev link)', '`dom://dev/reset`']],
  },
];

/** Links that come from shared pieces of UI rather than one screen. */
export const SHARED = [
  ['header', 'App header (`features/shell/Header.tsx`)', [
    ['/notifications', 'bell icon'],
    ['/sos/manual', 'SOS pill'],
    ['/event/convoy/[id]', 'LIVE pill while sharing your position'],
    ['/family', 'Beacon pill while a Family Beacon is on'],
    ['/', 'tapping the DOM mark'],
  ]],
];
