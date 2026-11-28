// Unit tests for weather Edge Function (F2.6). Runs via `pnpm test:functions`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CACHE_TTL_MS, handle, type CacheEntry, type Deps, type OpenMeteoResponse } from './handler.ts';

function sampleOpenMeteo(startIso: string): OpenMeteoResponse {
  const base = new Date(startIso).getTime();
  const times = Array.from({ length: 8 }, (_, i) =>
    new Date(base + i * 3_600_000).toISOString(),
  );
  return {
    hourly: {
      time: times,
      temperature_2m: [27, 28, 29, 26, 24, 22, 21, 20],
      precipitation_probability: [10, 20, 65, 70, 40, 15, 5, 0],
      wind_gusts_10m: [20, 25, 35, 42, 30, 18, 12, 10],
      visibility: [10000, 9000, 5000, 800, 4000, 10000, 10000, 10000],
      weather_code: [2, 3, 61, 63, 3, 1, 0, 0],
    },
  };
}

function fakeEnv(opts?: { failProvider?: boolean; startNow?: number }) {
  const cache = new Map<string, CacheEntry>();
  let providerCalls = 0;
  let clock = opts?.startNow ?? new Date('2026-11-29T10:00:00.000Z').getTime();

  const deps: Deps = {
    now: () => clock,
    getCached: async (k) => cache.get(k) ?? null,
    setCached: async (k, v) => {
      cache.set(k, v);
    },
    fetchForecast: async () => {
      providerCalls += 1;
      if (opts?.failProvider) throw new Error('upstream timeout');
      return sampleOpenMeteo('2026-11-29T10:00:00.000Z');
    },
  };

  return {
    deps,
    getProviderCalls: () => providerCalls,
    advanceMs: (ms: number) => {
      clock += ms;
    },
  };
}

const post = (body: unknown) =>
  new Request('http://x/weather', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

test('returns 400 for invalid coordinates', async () => {
  const { deps } = fakeEnv();
  const res = await handle(post({ lat: 999, lng: 73 }), deps);
  assert.equal(res.status, 400);
  const data = (await res.json()) as { error: string };
  assert.equal(data.error, 'invalid_coordinates');
});

test('fetches and normalizes 6 hourly slots from Open-Meteo', async () => {
  const { deps, getProviderCalls } = fakeEnv();
  const res = await handle(post({ lat: 33.6844, lng: 73.0479 }), deps);
  assert.equal(res.status, 200);
  const data = (await res.json()) as {
    cached: boolean;
    source: string;
    hourly: { tempC: number; precipProbPct: number }[];
  };
  assert.equal(data.cached, false);
  assert.equal(data.source, 'open-meteo');
  assert.equal(data.hourly.length, 6);
  assert.equal(data.hourly[0]!.tempC, 27);
  assert.equal(getProviderCalls(), 1);
});

test('serves cached forecast within 30 minutes without calling provider again', async () => {
  const { deps, getProviderCalls, advanceMs } = fakeEnv();
  const res1 = await handle(post({ lat: 33.6841, lng: 73.0475 }), deps);
  assert.equal(res1.status, 200);
  assert.equal(getProviderCalls(), 1);

  advanceMs(10 * 60 * 1000); // 10 min later
  // Slightly different coords in same 0.01° (~1 km) cell
  const res2 = await handle(post({ lat: 33.6849, lng: 73.0481 }), deps);
  assert.equal(res2.status, 200);
  const data2 = (await res2.json()) as { cached: boolean };
  assert.equal(data2.cached, true);
  assert.equal(getProviderCalls(), 1);
});

test('refetches from provider after 30-minute TTL expires', async () => {
  const { deps, getProviderCalls, advanceMs } = fakeEnv();
  await handle(post({ lat: 33.68, lng: 73.05 }), deps);
  assert.equal(getProviderCalls(), 1);

  advanceMs(CACHE_TTL_MS + 1000);
  const res2 = await handle(post({ lat: 33.68, lng: 73.05 }), deps);
  assert.equal(res2.status, 200);
  const data2 = (await res2.json()) as { cached: boolean };
  assert.equal(data2.cached, false);
  assert.equal(getProviderCalls(), 2);
});

test('returns 502 with error message when provider fails', async () => {
  const { deps } = fakeEnv({ failProvider: true });
  const res = await handle(post({ lat: 33.68, lng: 73.05 }), deps);
  assert.equal(res.status, 502);
  const data = (await res.json()) as { error: string; message: string };
  assert.equal(data.error, 'weather_unavailable');
  assert.match(data.message, /upstream timeout/);
});

