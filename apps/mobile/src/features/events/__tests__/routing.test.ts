import { decodePolyline6, encodePolyline6, fetchRoute, formatDuration, formatKm, parseValhalla } from '../routing';

const PTS = [
  { lat: 33.721481, lng: 73.043290 },
  { lat: 33.75, lng: 73.1 },
  { lat: 33.907, lng: 73.39 },
];

it('polyline6 round-trips (Valhalla precision) and decodes Google’s reference string at 6 digits', () => {
  expect(decodePolyline6(encodePolyline6(PTS))).toEqual(PTS);
  // Google's documented example, which is 5-digit: at 6-digit precision the same string is 10x smaller
  expect(decodePolyline6('_p~iF~ps|U_ulLnnqC_mqNvxq`@')).toEqual([
    { lat: 3.85, lng: -12.02 },
    { lat: 4.07, lng: -12.095 },
    { lat: 4.3252, lng: -12.6453 },
  ]);
});

it('joins multi-leg Valhalla trips into one line with distance and time', () => {
  const r = parseValhalla({
    trip: {
      legs: [{ shape: encodePolyline6(PTS.slice(0, 2)) }, { shape: encodePolyline6(PTS.slice(1)) }],
      summary: { length: 62.4, time: 5400 },
    },
  });
  expect(decodePolyline6(r.polyline)).toEqual(PTS);
  expect([r.distanceM, r.durationS]).toEqual([62400, 5400]);
  expect(() => parseValhalla({})).toThrow('no_route');
});

it('sends a motorcycle route request and reports failures so the wizard can offer “publish without it”', async () => {
  let body: Record<string, unknown> = {};
  const ok = (async (_u: string, init: RequestInit) => {
    body = JSON.parse(String(init.body));
    return new Response(JSON.stringify({ trip: { legs: [{ shape: encodePolyline6(PTS) }], summary: { length: 40, time: 3600 } } }));
  }) as unknown as typeof fetch;
  await fetchRoute(PTS, ok);
  expect(body.costing).toBe('motorcycle');
  expect(body.locations).toEqual(PTS.map((p) => ({ lat: p.lat, lon: p.lng })));
  const down = (async () => new Response('busy', { status: 503 })) as unknown as typeof fetch;
  await expect(fetchRoute(PTS, down)).rejects.toThrow('routing_503');
  await expect(fetchRoute([PTS[0]!], ok)).rejects.toThrow('need_two_points');
});

it('formats distance and time for the chips', () => {
  expect([formatKm(62400), formatKm(4300)]).toEqual(['62 km', '4.3 km']);
  expect([formatDuration(5400), formatDuration(900)]).toEqual(['1 h 30 min', '15 min']);
});
