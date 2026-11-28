import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { decodePolyline, encodePolyline, hausdorffMeters, simplifyPath } from '../polyline.ts';
import type { LatLng } from '../../geo.ts';

describe('ride/polyline', () => {
  it('simplification keeps shape within Hausdorff < 10 m', () => {
    const track: LatLng[] = [];
    for (let i = 0; i <= 50; i++) {
      // Gentle curve with small jitter
      track.push({
        lat: 33.7 + i * 0.0005,
        lng: 73.06 + Math.sin(i / 6) * 0.0004,
      });
    }
    const simplified = simplifyPath(track, 5);
    assert.ok(simplified.length < track.length, 'expected fewer points after simplification');
    const h = hausdorffMeters(track, simplified);
    assert.ok(h < 10, `expected Hausdorff < 10 m, got ${h.toFixed(2)} m`);
  });

  it('encodes and decodes polyline round-trip within 1e-5 deg', () => {
    const pts: LatLng[] = [
      { lat: 33.694701, lng: 73.062714 },
      { lat: 33.71528, lng: 73.107348 },
      { lat: 33.90701, lng: 73.39431 },
    ];
    const encoded = encodePolyline(pts);
    const decoded = decodePolyline(encoded);
    assert.equal(decoded.length, pts.length);
    for (let i = 0; i < pts.length; i++) {
      assert.ok(Math.abs(decoded[i]!.lat - pts[i]!.lat) < 1e-5);
      assert.ok(Math.abs(decoded[i]!.lng - pts[i]!.lng) < 1e-5);
    }
  });
});

