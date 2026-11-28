// weather Edge Function (F2.6).
// Proxies Open-Meteo forecast API with an in-memory 30-minute grid-cell cache.
import { handle, type CacheEntry, type OpenMeteoResponse } from './handler.ts';

const memoryCache = new Map<string, CacheEntry>();

Deno.serve((req) =>
  handle(req, {
    async getCached(key) {
      return memoryCache.get(key) ?? null;
    },
    async setCached(key, entry) {
      memoryCache.set(key, entry);
    },
    async fetchForecast(lat, lng) {
      const params = new URLSearchParams({
        latitude: lat.toFixed(4),
        longitude: lng.toFixed(4),
        hourly: 'temperature_2m,precipitation_probability,wind_gusts_10m,visibility,weather_code',
        forecast_days: '2',
        timezone: 'auto',
      });
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        const res = await fetch(`https://api.open-meteo.com/v1/forecast?${params.toString()}`, {
          signal: ctrl.signal,
        });
        if (!res.ok) {
          throw new Error(`Open-Meteo returned ${res.status}`);
        }
        return (await res.json()) as OpenMeteoResponse;
      } finally {
        clearTimeout(timer);
      }
    },
  }),
);

