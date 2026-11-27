/**
 * Named routes for simulation (F1.7). APPROXIMATE waypoints hand-placed along real roads, then densified with gentle
 * curves — good enough for testing distance, speed, convoy gaps and replay, NOT for navigation. Real recorded GPX
 * rides replace these through tools/gpx-to-fixture.ts when the team records them.
 */
import type { LatLng } from '../geo.ts';

const P = (lat: number, lng: number): LatLng => ({ lat, lng });

export const ROUTES = {
  /** Zero Point, Islamabad → Murree via Murree Road (N-75), ≈ 39 km, climbs ≈ 540 → 2,250 m */
  'isb-murree': [
    P(33.6947, 73.0627), P(33.7012, 73.0811), P(33.7108, 73.1002), P(33.7215, 73.117), P(33.7302, 73.1418),
    P(33.7385, 73.166), P(33.7452, 73.1905), P(33.752, 73.212), P(33.7651, 73.2372), P(33.782, 73.262),
    P(33.7981, 73.2826), P(33.815, 73.3), P(33.8344, 73.3139), P(33.853, 73.327), P(33.8648, 73.3418),
    P(33.876, 73.356), P(33.8902, 73.3727), P(33.903, 73.388),
  ],
  /** F-7 Markaz → Blue Area → G-9 Markaz, Islamabad, ≈ 8 km city loop with signals */
  'isb-city': [
    P(33.7212, 73.0561), P(33.7174, 73.0647), P(33.7128, 73.0728), P(33.7069, 73.0659), P(33.7004, 73.0561),
    P(33.6941, 73.0462), P(33.6895, 73.0352), P(33.6936, 73.0291), P(33.7003, 73.0388),
  ],
} satisfies Record<string, LatLng[]>;

export type RouteName = keyof typeof ROUTES;
