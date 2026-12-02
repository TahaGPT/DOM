import { MAX_GPX_POINTS, parseGpx, routeToGpx } from '../gpx';

const pts = [{ lat: 33.6844, lng: 73.0479 }, { lat: 33.7, lng: 73.06 }, { lat: 33.9, lng: 73.4 }];

describe('GPX', () => {
  it('export then import returns the same points (6 decimals) and the name', () => {
    const back = parseGpx(routeToGpx('Murree & back', pts));
    expect(back.points).toEqual(pts);
    expect(back.name).toBe('Murree & back');
  });
  it('reads route points and waypoints too, when there is no track', () => {
    expect(parseGpx('<gpx><rte><rtept lat="1" lon="2"/><rtept lat="3" lon="4"/></rte></gpx>').points).toEqual([{ lat: 1, lng: 2 }, { lat: 3, lng: 4 }]);
    expect(parseGpx('<gpx><wpt lat="5" lon="6"><name>x</name></wpt></gpx>').points).toEqual([{ lat: 5, lng: 6 }]);
  });
  it('skips points that are not numbers or out of range, and files with nothing usable give nothing', () => {
    expect(parseGpx('<gpx><trk><trkseg><trkpt lat="abc" lon="2"/><trkpt lat="95" lon="2"/><trkpt lat="10" lon="20"/></trkseg></trk></gpx>').points).toEqual([{ lat: 10, lng: 20 }]);
    expect(parseGpx('not xml at all').points).toEqual([]);
  });
  it('a very long track is thinned, never refused', () => {
    const many = Array.from({ length: MAX_GPX_POINTS * 2 }, (_, i) => `<trkpt lat="${30 + (i % 1000) / 1000}" lon="73"/>`).join('');
    const r = parseGpx(`<gpx><trk><trkseg>${many}</trkseg></trk></gpx>`);
    expect(r.points.length).toBeLessThanOrEqual(MAX_GPX_POINTS + 1);
    expect(r.points.length).toBeGreaterThan(MAX_GPX_POINTS / 2);
  });
  it('the name is escaped on export (no broken file)', () => expect(routeToGpx('a<b>"c"', pts)).toContain('a&lt;b&gt;&quot;c&quot;'));
});
