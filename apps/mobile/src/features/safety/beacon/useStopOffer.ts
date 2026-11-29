/**
 * Fast-to-stopped beacon offer detector (F3.7):
 *   - Offers the beacon when speed drops from > 60 km/h to < 5 km/h
 *     and stays < 5 km/h for 30 s, provided the rider is NOT at a known petrol pump / POI.
 *   - Never triggers in stop-and-go city traffic (speed never exceeded 60 km/h).
 *   - Pure state machine `StopOfferDetector` + React hook `useStopOffer` over locationHub.
 */
import { useEffect, useRef, useState } from 'react';
import type { GpsFix } from '@dom/engine/ride';
import { locationHub } from '@/sim/sensors';

export const FAST_SPEED_KMH = 60;
export const STOPPED_SPEED_KMH = 5;
export const REARM_SPEED_KMH = 20;
export const STOP_HOLD_MS = 30_000;
export const POI_EXCLUSION_RADIUS_M = 120;

export type KnownPoi = {
  lat: number;
  lng: number;
  kind?: 'petrol' | 'poi';
};

/** Default known petrol pumps / POIs along Islamabad-Murree / urban corridors. */
export const DEFAULT_KNOWN_POIS: KnownPoi[] = [];

function haversineM(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isNearKnownPoi(
  lat: number,
  lng: number,
  pois: KnownPoi[] = DEFAULT_KNOWN_POIS,
  radiusM: number = POI_EXCLUSION_RADIUS_M,
): boolean {
  for (const p of pois) {
    if (haversineM(lat, lng, p.lat, p.lng) <= radiusM) return true;
  }
  return false;
}

export class StopOfferDetector {
  private wasFast = false;
  private stoppedSinceMs: number | null = null;
  private offeredForThisStop = false;
  private readonly pois: KnownPoi[];

  constructor(pois: KnownPoi[] = DEFAULT_KNOWN_POIS) {
    this.pois = pois;
  }

  reset(): void {
    this.wasFast = false;
    this.stoppedSinceMs = null;
    this.offeredForThisStop = false;
  }

  /** Feed one GPS fix. Returns `true` on the tick when the offer should appear. */
  push(fix: GpsFix): boolean {
    const speedKmh = (fix.speed ?? 0) * 3.6;

    if (speedKmh > FAST_SPEED_KMH) {
      this.wasFast = true;
      this.stoppedSinceMs = null;
      this.offeredForThisStop = false;
      return false;
    }

    if (speedKmh >= REARM_SPEED_KMH) {
      this.stoppedSinceMs = null;
      this.offeredForThisStop = false;
      return false;
    }

    if (!this.wasFast) {
      return false;
    }

    if (speedKmh < STOPPED_SPEED_KMH) {
      if (this.stoppedSinceMs === null) {
        this.stoppedSinceMs = fix.t;
        return false;
      }
      if (
        !this.offeredForThisStop &&
        fix.t - this.stoppedSinceMs >= STOP_HOLD_MS
      ) {
        if (isNearKnownPoi(fix.lat, fix.lng, this.pois)) {
          this.offeredForThisStop = true;
          return false;
        }
        this.offeredForThisStop = true;
        return true;
      }
      return false;
    }

    // Between 5 and 20 km/h — still slowing down or creeping
    this.stoppedSinceMs = null;
    return false;
  }
}

export function useStopOffer(active: boolean, pois: KnownPoi[] = DEFAULT_KNOWN_POIS) {
  const [showOffer, setShowOffer] = useState(false);
  const detectorRef = useRef<StopOfferDetector | null>(null);

  useEffect(() => {
    if (!detectorRef.current) {
      detectorRef.current = new StopOfferDetector(pois);
    }
    if (!active) {
      detectorRef.current.reset();
      return;
    }
    return locationHub.subscribe((fix) => {
      if (fix && detectorRef.current?.push(fix)) {
        setShowOffer(true);
      }
    });
  }, [active, pois]);

  return {
    showOffer: active && showOffer,
    dismiss: () => setShowOffer(false),
  };
}

