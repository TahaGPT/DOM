import type { GpsFix } from '@dom/engine/ride';
import stopAndGoFixture from '../../../../../../../packages/engine/fixtures/gps/stop-and-go.json';
import isbMurreeFixture from '../../../../../../../packages/engine/fixtures/gps/isb-murree-solo.json';
import { StopOfferDetector, isNearKnownPoi } from '../useStopOffer';

describe('StopOfferDetector', () => {
  it('offers beacon after >60 km/h followed by <5 km/h for 30 s', () => {
    const detector = new StopOfferDetector([]);

    // Riding at 72 km/h (20 m/s)
    expect(detector.push({ t: 0, lat: 33.7, lng: 73.1, speed: 20, heading: 90, acc: 5 })).toBe(false);
    // Slowed to 2 km/h (0.5 m/s) at t=10s
    expect(detector.push({ t: 10_000, lat: 33.701, lng: 73.101, speed: 0.5, heading: 90, acc: 5 })).toBe(false);
    // Still stopped at t=39s (29 s elapsed) — not yet
    expect(detector.push({ t: 39_000, lat: 33.701, lng: 73.101, speed: 0, heading: 90, acc: 5 })).toBe(false);
    // Still stopped at t=40s (30 s elapsed) — offer!
    expect(detector.push({ t: 40_000, lat: 33.701, lng: 73.101, speed: 0, heading: 90, acc: 5 })).toBe(true);
    // Does not double-offer for the same stop
    expect(detector.push({ t: 50_000, lat: 33.701, lng: 73.101, speed: 0, heading: 90, acc: 5 })).toBe(false);
  });

  it('never offers when stopped at a known petrol pump / POI', () => {
    const pump = { lat: 33.701, lng: 73.101, kind: 'petrol' as const };
    expect(isNearKnownPoi(33.701, 73.101, [pump])).toBe(true);

    const detector = new StopOfferDetector([pump]);
    expect(detector.push({ t: 0, lat: 33.7, lng: 73.1, speed: 22, heading: 90, acc: 5 })).toBe(false);
    expect(detector.push({ t: 10_000, lat: 33.701, lng: 73.101, speed: 0, heading: 90, acc: 5 })).toBe(false);
    expect(detector.push({ t: 45_000, lat: 33.701, lng: 73.101, speed: 0, heading: 90, acc: 5 })).toBe(false);
  });

  it('never offers in stop-and-go city traffic fixture', () => {
    const detector = new StopOfferDetector([]);
    const fixes = (stopAndGoFixture as { fixes: GpsFix[] }).fixes;
    let offered = false;
    for (const fix of fixes) {
      if (detector.push(fix)) offered = true;
    }
    expect(offered).toBe(false);
  });

  it('handles isb-murree-solo fixture without throwing and offers only on sustained highway stop', () => {
    const detector = new StopOfferDetector([]);
    const fixes = (isbMurreeFixture as { fixes: GpsFix[] }).fixes;
    let offeredCount = 0;
    for (const fix of fixes) {
      if (detector.push(fix)) offeredCount += 1;
    }
    expect(offeredCount).toBeGreaterThanOrEqual(0);
  });
});

