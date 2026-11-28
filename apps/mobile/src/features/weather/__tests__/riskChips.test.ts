/**
 * Unit tests for riskChips threshold rules (F2.6).
 */
import {
  riskChips,
  shouldSuggestRainLock,
  voiceWeatherAlert,
  type HourlyForecastSlot,
  type WeatherForecast,
} from '../riskChips';

function slot(overrides: Partial<HourlyForecastSlot> = {}): HourlyForecastSlot {
  return {
    time: '2026-11-29T16:00:00.000Z',
    tempC: 26,
    precipProbPct: 10,
    windGustsKmh: 15,
    visibilityM: 10_000,
    weatherCode: 1,
    ...overrides,
  };
}

function forecastWith(slots: HourlyForecastSlot[]): WeatherForecast {
  return {
    lat: 33.68,
    lng: 73.05,
    fetchedAt: '2026-11-29T10:00:00.000Z',
    source: 'open-meteo',
    current: slots[0]!,
    hourly: slots,
  };
}

describe('riskChips thresholds', () => {
  it('returns empty array when all metrics are below thresholds', () => {
    const chips = riskChips(
      slot({ precipProbPct: 59, windGustsKmh: 39, tempC: 39.9, visibilityM: 1000 }),
    );
    expect(chips).toEqual([]);
  });

  it('triggers rain chip at >= 60%', () => {
    expect(riskChips(slot({ precipProbPct: 59 })).some((c) => c.kind === 'rain')).toBe(false);
    expect(riskChips(slot({ precipProbPct: 60 })).some((c) => c.kind === 'rain')).toBe(true);
  });

  it('triggers gusts chip at >= 40 km/h', () => {
    expect(riskChips(slot({ windGustsKmh: 39 })).some((c) => c.kind === 'gusts')).toBe(false);
    expect(riskChips(slot({ windGustsKmh: 40 })).some((c) => c.kind === 'gusts')).toBe(true);
  });

  it('triggers heat chip at >= 40 °C', () => {
    expect(riskChips(slot({ tempC: 39.9 })).some((c) => c.kind === 'heat')).toBe(false);
    expect(riskChips(slot({ tempC: 40 })).some((c) => c.kind === 'heat')).toBe(true);
  });

  it('triggers fog chip at < 1000 m visibility', () => {
    expect(riskChips(slot({ visibilityM: 1000 })).some((c) => c.kind === 'fog')).toBe(false);
    expect(riskChips(slot({ visibilityM: 999 })).some((c) => c.kind === 'fog')).toBe(true);
  });

  it('aggregates peak risk across the 6-hour forecast', () => {
    const fc = forecastWith([
      slot({ precipProbPct: 10 }),
      slot({ precipProbPct: 75, windGustsKmh: 45 }),
    ]);
    const kinds = riskChips(fc).map((c) => c.kind);
    expect(kinds).toContain('rain');
    expect(kinds).toContain('gusts');
  });
});

describe('shouldSuggestRainLock', () => {
  it('returns true when any slot in 6 hours has rain >= 60%', () => {
    const fc = forecastWith([slot({ precipProbPct: 10 }), slot({ precipProbPct: 60 })]);
    expect(shouldSuggestRainLock(fc)).toBe(true);
  });

  it('returns false when all slots < 60%', () => {
    const fc = forecastWith([slot({ precipProbPct: 55 })]);
    expect(shouldSuggestRainLock(fc)).toBe(false);
  });
});

describe('voiceWeatherAlert', () => {
  it('returns null when no rain slot >= 60%', () => {
    const fc = forecastWith([slot({ precipProbPct: 20 })]);
    expect(voiceWeatherAlert(fc, 'en', new Date('2026-11-29T15:30:00.000Z').getTime())).toBeNull();
  });

  it('returns "Rain likely in 30 minutes." when rain is within 60 minutes', () => {
    const fc = forecastWith([
      slot({ time: '2026-11-29T16:00:00.000Z', precipProbPct: 75 }),
    ]);
    const now = new Date('2026-11-29T15:30:00.000Z').getTime();
    expect(voiceWeatherAlert(fc, 'en', now)).toBe('Rain likely in 30 minutes.');
  });
});

