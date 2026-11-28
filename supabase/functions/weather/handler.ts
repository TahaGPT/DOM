// Pure handler for the `weather` Edge Function (F2.6).
// Proxies Open-Meteo hourly forecasts with a 30-minute grid-cell cache.
// No external SDK imports so it runs in node:test as well as Deno.

export const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
export const HOURS_TO_RETURN = 6;

export type HourlyForecastSlot = {
  time: string;            // ISO-8601 hour timestamp
  tempC: number;
  precipProbPct: number;
  windGustsKmh: number;
  visibilityM: number;
  weatherCode: number;
};

export type WeatherForecast = {
  lat: number;
  lng: number;
  fetchedAt: string;       // ISO timestamp
  source: 'open-meteo';
  current: HourlyForecastSlot;
  hourly: HourlyForecastSlot[]; // next 6 hours
};

export type OpenMeteoResponse = {
  hourly?: {
    time?: string[];
    temperature_2m?: number[];
    precipitation_probability?: number[];
    wind_gusts_10m?: number[];
    visibility?: number[];
    weather_code?: number[];
  };
};

export type CacheEntry = {
  data: WeatherForecast;
  cachedAt: number;
};

export type Deps = {
  fetchForecast: (lat: number, lng: number) => Promise<OpenMeteoResponse>;
  getCached: (key: string) => Promise<CacheEntry | null>;
  setCached: (key: string, entry: CacheEntry) => Promise<void>;
  now?: () => number;
};

const JSON_HEADERS = { 'Content-Type': 'application/json' };

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: JSON_HEADERS });
}

export function gridCacheKey(lat: number, lng: number): string {
  return `weather:${lat.toFixed(2)},${lng.toFixed(2)}`;
}

export function normalizeOpenMeteo(
  raw: OpenMeteoResponse,
  lat: number,
  lng: number,
  nowMs: number,
): WeatherForecast | null {
  const h = raw.hourly;
  if (!h?.time?.length) return null;

  const times = h.time;
  const temps = h.temperature_2m ?? [];
  const precips = h.precipitation_probability ?? [];
  const gusts = h.wind_gusts_10m ?? [];
  const vis = h.visibility ?? [];
  const codes = h.weather_code ?? [];

  // Find the first slot at or after the current hour
  const currentHourMs = nowMs - (nowMs % 3_600_000);
  let startIdx = times.findIndex((t) => new Date(t).getTime() >= currentHourMs);
  if (startIdx < 0) startIdx = 0;

  const slots: HourlyForecastSlot[] = [];
  for (let i = startIdx; i < Math.min(times.length, startIdx + HOURS_TO_RETURN); i++) {
    slots.push({
      time: times[i]!,
      tempC: Math.round((temps[i] ?? 0) * 10) / 10,
      precipProbPct: Math.round(precips[i] ?? 0),
      windGustsKmh: Math.round(gusts[i] ?? 0),
      visibilityM: Math.round(vis[i] ?? 10_000),
      weatherCode: codes[i] ?? 0,
    });
  }

  if (slots.length === 0) return null;

  return {
    lat,
    lng,
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'open-meteo',
    current: slots[0]!,
    hourly: slots,
  };
}

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (req.method !== 'POST' && req.method !== 'GET') {
    return json(405, { error: 'method_not_allowed' });
  }

  let lat: number | undefined;
  let lng: number | undefined;

  if (req.method === 'GET') {
    const url = new URL(req.url);
    lat = Number(url.searchParams.get('lat'));
    lng = Number(url.searchParams.get('lng'));
  } else {
    try {
      const body = (await req.json()) as { lat?: unknown; lng?: unknown };
      lat = typeof body.lat === 'number' ? body.lat : Number(body.lat);
      lng = typeof body.lng === 'number' ? body.lng : Number(body.lng);
    } catch {
      return json(400, { error: 'invalid_json' });
    }
  }

  if (
    lat === undefined ||
    lng === undefined ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180
  ) {
    return json(400, { error: 'invalid_coordinates', message: 'Valid lat and lng are required.' });
  }

  const nowMs = (deps.now ?? Date.now)();
  const key = gridCacheKey(lat, lng);

  const cached = await deps.getCached(key);
  if (cached && nowMs - cached.cachedAt < CACHE_TTL_MS) {
    return json(200, { ...cached.data, cached: true });
  }

  try {
    const raw = await deps.fetchForecast(lat, lng);
    const normalized = normalizeOpenMeteo(raw, lat, lng, nowMs);
    if (!normalized) {
      return json(502, { error: 'weather_unavailable', message: 'Empty forecast from provider.' });
    }
    await deps.setCached(key, { data: normalized, cachedAt: nowMs });
    return json(200, { ...normalized, cached: false });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Weather provider error';
    return json(502, { error: 'weather_unavailable', message });
  }
}

