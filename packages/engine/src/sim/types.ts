/**
 * Trace formats (F1.7). The same shapes come from real sensors and from fixtures, so features cannot tell them apart.
 * `t` in fixtures is milliseconds from the start of the trace; replay re-bases it onto the wall clock.
 */

/** One GPS fix. speed m/s (−1 unknown), heading degrees 0 = north (−1 unknown), acc horizontal accuracy metres. */
export type GpsFix = { t: number; lat: number; lng: number; speed: number; heading: number; acc: number; alt?: number };

/** One motion sample: acceleration in g (gravity included), rotation rate in degrees/s. */
export type MotionSample = { t: number; ax: number; ay: number; az: number; rx: number; ry: number; rz: number };

export type GpsFixture = { kind: 'gps'; name: string; description: string; synthetic: boolean; fixes: GpsFix[] };

export type SensorFixture = {
  kind: 'sensors';
  name: string;
  description: string;
  synthetic: boolean;
  /** what the crash detector must conclude (F3.1) */
  expect: 'crash' | 'no-crash';
  hz: number;
  motion: MotionSample[];
  gps: GpsFix[];
};
