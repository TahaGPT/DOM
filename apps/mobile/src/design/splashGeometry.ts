/**
 * Splash geometry + timing shared by AnimatedSplash and the app.config.ts tests (F0.1).
 * SPLASH_SIZE must equal `imageWidth` of the expo-splash-screen plugin so the native → JS hand-off is seamless.
 * Wheel measured on assets/brand/emblem-1024.png: rear-wheel centre (645, 646), tyre rim radius 271 (1024 canvas).
 * The bike faces LEFT, so "behind" is to the right and the rear wheel spins anticlockwise.
 */
export const SPLASH_SIZE = 200;
export const WHEEL = { cx: 645 / 1024, cy: 646 / 1024, rim: 271 / 1024 } as const;

/**
 * Motion recreated from "Animated Motorcycle Speed Emblem (2x).gif": 2 loops (~1.2 s), then the bike "rides off" to the
 * left (it faces left) and the black background fades into the app. Total ≈ 1.6 s.
 */
export const TIMING = { loop: 600, loops: 2, exit: 280, overlayFade: 140 } as const;
export const TOTAL_MS = TIMING.loop * TIMING.loops + TIMING.exit + TIMING.overlayFade;
/** how far the bike travels when it rides off (points, to the left) */
export const EXIT_DISTANCE = 110;

/** Start the splash anyway if the emblem never reports onLoad (slow network in dev, decode error). */
export const IMAGE_FALLBACK_MS = 1500;

/** Tyre revolutions per loop (fast enough to read as a blur, slow enough to see). */
export const TYRE_REVS_PER_LOOP = 1.5;

/**
 * Speed streaks trailing behind the bike (to the right), in splash-frame points: start x/y, length, thickness.
 * Drawn with a gradient — solid where they leave the bike, transparent at the tail — like a motion smear.
 */
export const SPEED_LINES = [
  { x: 176, y: 40, len: 64, thickness: 3, phase: 0.0, tone: 'brand' },
  { x: 160, y: 58, len: 46, thickness: 2, phase: 0.55, tone: 'text' },
  { x: 150, y: 84, len: 52, thickness: 2, phase: 0.25, tone: 'text' },
  { x: 178, y: 108, len: 58, thickness: 2.5, phase: 0.75, tone: 'brand' },
  { x: 182, y: 132, len: 70, thickness: 3, phase: 0.4, tone: 'text' },
  { x: 178, y: 156, len: 50, thickness: 2, phase: 0.1, tone: 'brand' },
  { x: 160, y: 178, len: 44, thickness: 2, phase: 0.65, tone: 'text' },
] as const;

/** Sparks sprayed backwards from the tyre's contact patch: travel (dx, dy) + gravity, staggered phases. */
export const SPARKS = [
  { dx: 62, dy: -14, phase: 0.0, size: 4 },
  { dx: 48, dy: -26, phase: 0.18, size: 3.2 },
  { dx: 70, dy: -4, phase: 0.36, size: 4 },
  { dx: 40, dy: -32, phase: 0.54, size: 2.6 },
  { dx: 58, dy: -20, phase: 0.72, size: 3.2 },
  { dx: 76, dy: -10, phase: 0.9, size: 2.6 },
] as const;
export const SPARK_ORIGIN = { x: 138, y: 180 } as const; // just behind the bottom of the rear tyre
