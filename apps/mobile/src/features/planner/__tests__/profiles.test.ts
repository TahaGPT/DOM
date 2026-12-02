import { encodePolyline6 } from '@/features/events/routing';
import { chooseRoute, CURVY_MAX_DETOUR, planRoute, requestBody } from '../profiles';
import type { LL } from '../geo';

const straight: LL[] = Array.from({ length: 60 }, (_, i) => ({ lat: 33 + i * 0.001, lng: 73 }));
const twisty: LL[] = Array.from({ length: 60 }, (_, i) => ({ lat: 33 + i * 0.001, lng: 73 + (Math.floor(i / 4) % 2 === 0 ? 1 : -1) * 0.0007 * ((i % 4) / 3) }));
const trip = (pts: LL[], km: number) => ({ legs: [{ shape: encodePolyline6(pts) }], summary: { length: km, time: km * 60 } });
const stops = [{ lat: 33, lng: 73 }, { lat: 33.06, lng: 73 }];

describe('route profiles', () => {
  it('fastest allows motorways; the other two keep off them', () => {
    expect((requestBody(stops, 'fastest').costing_options as any).motorcycle.use_highways).toBe(1);
    expect((requestBody(stops, 'noHighways').costing_options as any).motorcycle.use_highways).toBe(0);
    expect((requestBody(stops, 'curvy').costing_options as any).motorcycle.use_highways).toBe(0);
  });
  it('only curvy asks for alternatives, and only for a plain start→destination trip', () => {
    expect(requestBody(stops, 'curvy').alternates).toBe(2);
    expect(requestBody(stops, 'fastest').alternates).toBeUndefined();
    expect(requestBody([...stops, { lat: 33.1, lng: 73 }], 'curvy').alternates).toBeUndefined();
  });

  it('CURVY picks the measurably curvier alternative; fastest keeps the main route', () => {
    const res = { trip: trip(straight, 6.5), alternates: [{ trip: trip(twisty, 7.5) }] };
    const curvy = chooseRoute(res, 'curvy');
    const fast = chooseRoute(res, 'fastest');
    expect(curvy.curvature).toBeGreaterThan(fast.curvature + 5);
    expect(curvy.distanceM).toBe(7500);
    expect(fast.distanceM).toBe(6500);
    expect(curvy.alternatives).toBe(2);
  });

  it('a curvy alternative that is far longer is not worth it', () => {
    const res = { trip: trip(straight, 6.5), alternates: [{ trip: trip(twisty, 6.5 * CURVY_MAX_DETOUR + 1) }] };
    expect(chooseRoute(res, 'curvy').distanceM).toBe(6500);
  });

  it('no usable route is an error the screen can explain', () => {
    expect(() => chooseRoute({}, 'fastest')).toThrow('no_route');
    expect(() => chooseRoute({ trip: { legs: [{ shape: '' }] } }, 'fastest')).toThrow('no_route');
  });

  it('planRoute posts the request and parses the answer', async () => {
    const fetchImpl = jest.fn(async () => new Response(JSON.stringify({ trip: trip(straight, 6.5) }), { status: 200 })) as unknown as typeof fetch;
    const r = await planRoute(stops, 'fastest', fetchImpl);
    expect(r.distanceM).toBe(6500);
    expect(JSON.parse((fetchImpl as jest.Mock).mock.calls[0][1].body).costing).toBe('motorcycle');
  });
  it('a service error is thrown, and one stop is not a route', async () => {
    await expect(planRoute(stops, 'fastest', (async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).rejects.toThrow('routing_500');
    await expect(planRoute([stops[0]!], 'fastest')).rejects.toThrow('need_two_points');
  });
});
