/**
 * Pure threshold & risk-chip logic for Weather Check (F2.6).
 *
 * Thresholds (from F2.6 §4):
 *   - Rain: precipProbPct >= 60%
 *   - Gusts: windGustsKmh >= 40 km/h
 *   - Heat: tempC >= 40 °C
 *   - Fog / low visibility: visibilityM < 1000 m (< 1 km)
 *
 * HCI: minimal design (N8) · colour never alone (every chip pairs icon + label).
 */
import type { IconName } from '@/design/components';

export const RAIN_THRESHOLD_PCT = 60;
export const GUSTS_THRESHOLD_KMH = 40;
export const HEAT_THRESHOLD_C = 40;
export const VISIBILITY_THRESHOLD_M = 1000;

export type HourlyForecastSlot = {
  time: string;
  tempC: number;
  precipProbPct: number;
  windGustsKmh: number;
  visibilityM: number;
  weatherCode: number;
};

export type WeatherForecast = {
  lat: number;
  lng: number;
  fetchedAt: string;
  source: 'open-meteo';
  current: HourlyForecastSlot;
  hourly: HourlyForecastSlot[];
};

export type RiskKind = 'rain' | 'gusts' | 'heat' | 'fog';

export type RiskChip = {
  kind: RiskKind;
  icon: IconName;
  labelKey: string;
  value: number;
};

/**
 * Evaluates a forecast (or single hourly slot) against riding-risk thresholds.
 * When given a full `WeatherForecast`, inspects the peak risk across the 6-hour window
 * so riders are warned if rain/gusts/heat/fog will hit during their ride.
 */
export function riskChips(input: WeatherForecast | HourlyForecastSlot): RiskChip[] {
  const slots: HourlyForecastSlot[] =
    'hourly' in input && input.hourly.length > 0
      ? input.hourly
      : ['current' in input ? input.current : input];

  let maxRain = -Infinity;
  let maxGusts = -Infinity;
  let maxTemp = -Infinity;
  let minVis = Infinity;

  for (const s of slots) {
    if (s.precipProbPct > maxRain) maxRain = s.precipProbPct;
    if (s.windGustsKmh > maxGusts) maxGusts = s.windGustsKmh;
    if (s.tempC > maxTemp) maxTemp = s.tempC;
    if (s.visibilityM < minVis) minVis = s.visibilityM;
  }

  const chips: RiskChip[] = [];

  if (maxRain >= RAIN_THRESHOLD_PCT) {
    chips.push({ kind: 'rain', icon: 'alert', labelKey: 'weather.chipRain', value: maxRain });
  }
  if (maxGusts >= GUSTS_THRESHOLD_KMH) {
    chips.push({ kind: 'gusts', icon: 'alert', labelKey: 'weather.chipGusts', value: maxGusts });
  }
  if (maxTemp >= HEAT_THRESHOLD_C) {
    chips.push({ kind: 'heat', icon: 'themeLight', labelKey: 'weather.chipHeat', value: maxTemp });
  }
  if (minVis < VISIBILITY_THRESHOLD_M) {
    chips.push({ kind: 'fog', icon: 'info', labelKey: 'weather.chipFog', value: minVis });
  }

  return chips;
}

/** True if rain ≥ 60% is expected in the next 6 hours. */
export function shouldSuggestRainLock(forecast: WeatherForecast): boolean {
  return forecast.hourly.some((s) => s.precipProbPct >= RAIN_THRESHOLD_PCT);
}

/** Returns the first hourly slot where rain ≥ 60%, or null. */
export function firstRainSlot(forecast: WeatherForecast): HourlyForecastSlot | null {
  return forecast.hourly.find((s) => s.precipProbPct >= RAIN_THRESHOLD_PCT) ?? null;
}

/**
 * Composes a short spoken weather alert for F2.4 voice status if rain is likely
 * in the next hour or two (e.g. "Rain likely in 30 minutes.").
 */
export function voiceWeatherAlert(
  forecast: WeatherForecast | null,
  language: 'en' | 'ur' = 'en',
  nowMs: number = Date.now(),
): string | null {
  if (!forecast) return null;
  const rainSlot = firstRainSlot(forecast);
  if (!rainSlot) return null;

  const diffMin = Math.max(0, Math.round((new Date(rainSlot.time).getTime() - nowMs) / 60_000));
  if (diffMin <= 60) {
    return language === 'ur'
      ? 'تیس منٹ میں بارش کا امکان ہے۔'
      : 'Rain likely in 30 minutes.';
  }
  const hours = Math.round(diffMin / 60);
  return language === 'ur'
    ? `${hours} گھنٹے میں بارش کا امکان ہے۔`
    : `Rain likely in ${hours} hours.`;
}

