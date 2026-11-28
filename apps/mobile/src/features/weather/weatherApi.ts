/**
 * Weather API client & kv cache (F2.6).
 *
 * Calls the `weather` Supabase Edge Function (30-minute stale time) and caches
 * the latest forecast in `kv` so offline riders still see timestamped weather.
 *
 * HCI: honest data rule (Week 2) — always returns `fetchedAt` and `fromCache`
 * so the UI can show "updated 10 min ago" or "Weather from 08:40 (offline)".
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { kv } from '@/lib/kv';
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase';
import type { WeatherForecast } from './riskChips';

export const WEATHER_CACHE_KEY = 'weather.lastForecast';
export const WEATHER_STALE_MS = 30 * 60 * 1000;

export type WeatherResult = {
  forecast: WeatherForecast | null;
  fromCache: boolean;
  loading: boolean;
  error: boolean;
};

export function readCachedForecast(): WeatherForecast | null {
  try {
    const raw = kv.get(WEATHER_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as WeatherForecast;
  } catch {
    return null;
  }
}

export function writeCachedForecast(forecast: WeatherForecast): void {
  try {
    kv.set(WEATHER_CACHE_KEY, JSON.stringify(forecast));
  } catch {
    // ignore storage failures
  }
}

export async function fetchWeather(lat: number, lng: number): Promise<WeatherForecast> {
  if (isSupabaseConfigured()) {
    const sb = getSupabase();
    const { data, error } = await sb.functions.invoke<WeatherForecast>('weather', {
      body: { lat, lng },
    });
    if (error || !data) {
      throw new Error(error?.message ?? 'Weather unavailable');
    }
    writeCachedForecast(data);
    return data;
  }

  // Fallback for local dev without Supabase configured
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lng.toFixed(4),
    hourly: 'temperature_2m,precipitation_probability,wind_gusts_10m,visibility,weather_code',
    forecast_days: '2',
    timezone: 'auto',
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`);
  if (!res.ok) throw new Error('Weather unavailable');
  const raw = (await res.json()) as {
    hourly?: {
      time?: string[];
      temperature_2m?: number[];
      precipitation_probability?: number[];
      wind_gusts_10m?: number[];
      visibility?: number[];
      weather_code?: number[];
    };
  };
  const h = raw.hourly;
  if (!h?.time?.length) throw new Error('Empty forecast');
  const nowMs = Date.now();
  const currentHourMs = nowMs - (nowMs % 3_600_000);
  let startIdx = h.time.findIndex((t) => new Date(t).getTime() >= currentHourMs);
  if (startIdx < 0) startIdx = 0;

  const hourly = [];
  for (let i = startIdx; i < Math.min(h.time.length, startIdx + 6); i++) {
    hourly.push({
      time: h.time[i]!,
      tempC: Math.round((h.temperature_2m?.[i] ?? 0) * 10) / 10,
      precipProbPct: Math.round(h.precipitation_probability?.[i] ?? 0),
      windGustsKmh: Math.round(h.wind_gusts_10m?.[i] ?? 0),
      visibilityM: Math.round(h.visibility?.[i] ?? 10_000),
      weatherCode: h.weather_code?.[i] ?? 0,
    });
  }
  const forecast: WeatherForecast = {
    lat,
    lng,
    fetchedAt: new Date(nowMs).toISOString(),
    source: 'open-meteo',
    current: hourly[0]!,
    hourly,
  };
  writeCachedForecast(forecast);
  return forecast;
}

/**
 * Fetches weather for (lat, lng) with 30-min cache + offline fallback.
 * When `lat`/`lng` are null, returns cached forecast if available.
 */
export function useWeather(lat: number | null, lng: number | null): WeatherResult {
  const initialCache = readCachedForecast();
  const [state, setState] = useState<WeatherResult>(() => ({
    forecast: initialCache,
    fromCache: initialCache !== null,
    loading: lat !== null && lng !== null,
    error: false,
  }));
  const mountedRef = useRef(true);

  const load = useCallback((targetLat: number, targetLng: number) => {
    const cached = readCachedForecast();
    if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < WEATHER_STALE_MS) {
      return;
    }

    fetchWeather(targetLat, targetLng)
      .then((forecast) => {
        if (mountedRef.current) {
          setState({ forecast, fromCache: false, loading: false, error: false });
        }
      })
      .catch(() => {
        if (mountedRef.current) {
          const fallback = readCachedForecast();
          setState({
            forecast: fallback,
            fromCache: fallback !== null,
            loading: false,
            error: fallback === null,
          });
        }
      });
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    if (lat !== null && lng !== null) {
      load(lat, lng);
    }
    return () => {
      mountedRef.current = false;
    };
  }, [lat, lng, load]);

  return state;
}

