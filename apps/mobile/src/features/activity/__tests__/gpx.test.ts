/**
 * Tests for gpx.ts (F2.5)
 */
import { generateGpx, RideAccessError, trimPolyline } from '../gpx';
import { encodePolyline, decodePolyline } from '@dom/engine/ride';

describe('generateGpx', () => {
  const baseOpts = {
    startedAt: '2026-11-01T05:30:00Z',
    name: 'Morning Ride',
    polyline: encodePolyline([
      { lat: 33.6844, lng: 73.0479 },
      { lat: 33.69,   lng: 73.055 },
      { lat: 33.70,   lng: 73.065 },
    ]),
    isPro: true,
  };

  it('throws RideAccessError for free users', () => {
    expect(() => generateGpx({ ...baseOpts, isPro: false })).toThrow(RideAccessError);
  });

  it('produces valid GPX 1.1 XML for pro users', () => {
    const gpx = generateGpx(baseOpts);
    expect(gpx).toContain('<?xml version="1.0"');
    expect(gpx).toContain('<gpx version="1.1"');
    expect(gpx).toContain('Morning Ride');
    expect(gpx).toContain('<trkpt');
    expect(gpx).toContain('</gpx>');
  });

  it('contains correct number of track points', () => {
    const gpx = generateGpx(baseOpts);
    const matches = gpx.match(/<trkpt/g);
    expect(matches).toHaveLength(3);
  });

  it('escapes XML special characters in name', () => {
    const gpx = generateGpx({ ...baseOpts, name: 'Ride & <Test> "Quotes"' });
    expect(gpx).toContain('Ride &amp; &lt;Test&gt; &quot;Quotes&quot;');
    expect(gpx).not.toContain('<Test>');
  });
});

describe('trimPolyline', () => {
  // Build a straight ~2 km N-S polyline with 20 points
  function makeLine(): { lat: number; lng: number }[] {
    return Array.from({ length: 20 }, (_, i) => ({
      lat: 33.0 + i * 0.001, // ~111 m per 0.001° lat
      lng: 73.0,
    }));
  }

  it('removes points within trimM metres of start and end', () => {
    const pts = makeLine();
    const encoded = encodePolyline(pts);
    // trimM = 300 m ≈ ~3 points (each step ~111 m)
    const trimmed = trimPolyline(encoded, 300);
    const decoded = decodePolyline(trimmed);
    // Trimmed sequence should be shorter
    expect(decoded.length).toBeLessThan(pts.length);
    // Start lat of trimmed should be > original start lat
    expect(decoded[0]!.lat).toBeGreaterThan(pts[0]!.lat);
    // End lat of trimmed should be < original end lat
    expect(decoded.at(-1)!.lat).toBeLessThan(pts.at(-1)!.lat);
  });

  it('returns original polyline when ride is shorter than 2× trimM', () => {
    // 2-point tiny ride (~100 m)
    const pts = [{ lat: 33.0, lng: 73.0 }, { lat: 33.0005, lng: 73.0 }];
    const encoded = encodePolyline(pts);
    const trimmed = trimPolyline(encoded, 300); // trimM > half the ride
    expect(trimmed).toBe(encoded);
  });

  it('returns original polyline for empty input', () => {
    const encoded = encodePolyline([{ lat: 33.0, lng: 73.0 }]);
    expect(trimPolyline(encoded, 200)).toBe(encoded);
  });
});

