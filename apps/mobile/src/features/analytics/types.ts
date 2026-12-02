/** F7.5 — ride analytics worked out from a ride's recorded GPS track. Everything here is an ESTIMATE and is labelled as one. */
export type PointEvent = { lat: number; lng: number; /** seconds from the start of the ride */ atS: number; durationS: number; /** strongest braking/acceleration, in g */ peakG: number; /** speed change over the event, km/h (negative for a brake) */ deltaKmh: number; startKmh: number };

export type Corner = {
  lat: number;
  lng: number;
  atS: number;
  durationS: number;
  direction: 'L' | 'R';
  /** estimated lean in degrees (always positive) */
  leanDeg: number;
  entryKmh: number;
  minKmh: number;
  exitKmh: number;
  turnDeg: number;
};

export type Smoothness = { score: number; brakePenalty: number; accelPenalty: number; harshPenalty: number } | null;

/** ok: enough GPS detail · limited: usable but coarse (readings more than 2 s apart, or poor accuracy) · unavailable: too little to say anything */
export type Quality = 'ok' | 'limited' | 'unavailable';

export type RideAnalytics = {
  v: 1;
  quality: Quality;
  km: number;
  hardBrakes: PointEvent[];
  hardAccels: PointEvent[];
  corners: Corner[];
  maxLeanL: number | null;
  maxLeanR: number | null;
  smoothness: Smoothness;
};
