/**
 * Unit tests for WeatherLine.tsx (F2.6).
 */
import React from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { WeatherLine } from '../WeatherLine';
import type { WeatherForecast } from '../riskChips';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k: string, opts?: Record<string, unknown>) =>
      opts ? `${k}:${JSON.stringify(opts)}` : k,
  }),
}));

jest.mock('@/design/theme', () => ({
  useTheme: () => ({
    colors: {
      surface: '#111',
      surface2: '#222',
      border: '#333',
      text1: '#fff',
      text2: '#bbb',
      text3: '#888',
      cautionInk: '#FFD60A',
      infoInk: '#64D2FF',
    },
    space: { 1: 4, 2: 8, 3: 12 },
    radius: { sm: 4, md: 8 },
  }),
}));

jest.mock('@/design/components', () => {
  const { Text, TouchableOpacity } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children?: React.ReactNode; testID?: string }) => (
      <Text testID={testID}>{children}</Text>
    ),
    Button: ({ label, onPress, testID }: { label: string; onPress?: () => void; testID?: string }) => (
      <TouchableOpacity onPress={onPress} testID={testID}>
        <Text>{label}</Text>
      </TouchableOpacity>
    ),
    Icon: ({ name }: { name: string }) => <Text>{name}</Text>,
  };
});

const rainyForecast: WeatherForecast = {
  lat: 33.68,
  lng: 73.05,
  fetchedAt: '2026-11-29T08:40:00.000Z',
  source: 'open-meteo',
  current: {
    time: '2026-11-29T09:00:00.000Z',
    tempC: 27,
    precipProbPct: 20,
    windGustsKmh: 35,
    visibilityM: 10_000,
    weatherCode: 3,
  },
  hourly: [
    {
      time: '2026-11-29T09:00:00.000Z',
      tempC: 27,
      precipProbPct: 20,
      windGustsKmh: 35,
      visibilityM: 10_000,
      weatherCode: 3,
    },
    {
      time: '2026-11-29T10:00:00.000Z',
      tempC: 25,
      precipProbPct: 75,
      windGustsKmh: 45,
      visibilityM: 900,
      weatherCode: 63,
    },
  ],
};

describe('WeatherLine', () => {
  it('renders summary line and expands 6-hour strip on tap', async () => {
    const { getByTestId, queryByTestId } = await render(
      <WeatherLine forecast={rainyForecast} />,
    );
    expect(getByTestId('weather-line')).toBeTruthy();
    expect(queryByTestId('weather-hourly-strip')).toBeNull();

    await fireEvent.press(getByTestId('weather-line-toggle'));
    expect(getByTestId('weather-hourly-strip')).toBeTruthy();
  });

  it('shows risk chips and rain-lock suggestion when rain >= 60%', async () => {
    const onEnable = jest.fn();
    const { getByTestId } = await render(
      <WeatherLine forecast={rainyForecast} onEnableRainLock={onEnable} />,
    );
    expect(getByTestId('weather-chip-rain')).toBeTruthy();
    expect(getByTestId('weather-chip-gusts')).toBeTruthy();
    expect(getByTestId('weather-chip-fog')).toBeTruthy();

    await fireEvent.press(getByTestId('weather-rain-lock-button'));
    expect(onEnable).toHaveBeenCalledTimes(1);
  });

  it('shows offline cached label when fromCache is true', async () => {
    const { getByTestId } = await render(
      <WeatherLine forecast={rainyForecast} fromCache />,
    );
    const freshness = getByTestId('weather-freshness');
    expect(String(freshness.props.children)).toContain('weather.cachedAt');
  });

  it('shows graceful error message when unavailable', async () => {
    const { getByTestId } = await render(
      <WeatherLine forecast={null} error />,
    );
    expect(getByTestId('weather-error')).toBeTruthy();
  });
});

