/**
 * WeatherLine (F2.6) — compact pre-ride forecast line + expandable 6-hour strip.
 *
 * Shows:
 *   - "27 °C · Rain likely from 16:00 · Gusts 35 km/h"
 *   - Risk chips (rain ≥ 60%, gusts ≥ 40 km/h, heat ≥ 40 °C, visibility < 1 km) — icon + text
 *   - Source & freshness ("Updated X min ago" or "Weather from HH:MM (offline)")
 *   - Rain-lock suggestion when rain ≥ 60%: "Rain likely during your ride. [Turn on rain lock]"
 *   - Graceful error fallback: "Weather unavailable right now" (never blocks starting a ride)
 *
 * HCI:
 *   - Efficiency (N7): lives right in the pre-ride sheet where the decision is made
 *   - Minimal design (N8) + colour never alone: riding-relevant metrics + icon + label
 *   - Honest data rule (N1): always displays source and timestamp / offline state
 */
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Icon } from '@/design/components';
import {
  firstRainSlot,
  riskChips,
  shouldSuggestRainLock,
  type WeatherForecast,
} from './riskChips';

export type WeatherLineProps = {
  forecast: WeatherForecast | null;
  fromCache?: boolean;
  loading?: boolean;
  error?: boolean;
  rainLockEnabled?: boolean;
  onEnableRainLock?: () => void;
};

function formatHour(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:00`;
}

function formatClock(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function WeatherLine({
  forecast,
  fromCache = false,
  loading = false,
  error = false,
  rainLockEnabled = false,
  onEnableRainLock,
}: WeatherLineProps) {
  const { t } = useTranslation('common');
  const { colors: c, space, radius } = useTheme();
  const [expanded, setExpanded] = useState(false);
  const [nowMs] = useState(() => Date.now());

  if (loading && !forecast) {
    return (
      <View style={[styles.container, { backgroundColor: c.surface, borderRadius: radius.md, padding: space[3] }]} testID="weather-loading">
        <AppText variant="caption" tone="text2">{t('weather.loading')}</AppText>
      </View>
    );
  }

  if (error || !forecast) {
    return (
      <View style={[styles.container, { backgroundColor: c.surface, borderRadius: radius.md, padding: space[3] }]} testID="weather-error">
        <AppText variant="caption" tone="text3">{t('weather.unavailable')}</AppText>
      </View>
    );
  }

  const chips = riskChips(forecast);
  const rainSlot = firstRainSlot(forecast);
  const suggestRainLock = shouldSuggestRainLock(forecast) && !rainLockEnabled && !!onEnableRainLock;

  const summaryParts = [
    `${Math.round(forecast.current.tempC)} °C`,
    rainSlot
      ? t('weather.rainFrom', { time: formatHour(rainSlot.time) })
      : t('weather.noRain'),
    t('weather.gustsShort', { kmh: forecast.current.windGustsKmh }),
  ];

  const minsAgo = Math.max(
    0,
    Math.round((nowMs - new Date(forecast.fetchedAt).getTime()) / 60_000),
  );
  const freshnessText = fromCache
    ? t('weather.cachedAt', { time: formatClock(forecast.fetchedAt) })
    : t('weather.updatedAgo', { min: minsAgo });

  return (
    <View
      style={[
        styles.container,
        {
          backgroundColor: c.surface,
          borderColor: chips.length > 0 ? c.cautionInk : c.border,
          borderRadius: radius.md,
          padding: space[3],
          gap: space[2],
        },
      ]}
      testID="weather-line"
    >
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel={summaryParts.join(' · ')}
        testID="weather-line-toggle"
        style={styles.summaryRow}
      >
        <Icon name={chips.length > 0 ? 'alert' : 'info'} size={16} color={chips.length > 0 ? c.cautionInk : c.infoInk} />
        <View style={{ flex: 1 }}>
          <AppText variant="label" tone="text1" testID="weather-summary-text">
            {summaryParts.join(' · ')}
          </AppText>
          <AppText variant="caption" tone="text3" testID="weather-freshness">
            {freshnessText} · {t('weather.sourceOpenMeteo')}
          </AppText>
        </View>
        <AppText variant="caption" tone="text2">{expanded ? '▲' : '▼'}</AppText>
      </Pressable>

      {/* Caution / risk chips (icon + label, never colour alone) */}
      {chips.length > 0 && (
        <View style={styles.chipRow} testID="weather-risk-chips">
          {chips.map((chip) => (
            <View
              key={chip.kind}
              style={[styles.chip, { borderColor: c.cautionInk }]}
              testID={`weather-chip-${chip.kind}`}
            >
              <Icon name={chip.icon} size={14} color={c.cautionInk} />
              <AppText variant="caption" tone="cautionInk">
                {t(chip.labelKey as Parameters<typeof t>[0], { value: chip.value })}
              </AppText>
            </View>
          ))}
        </View>
      )}

      {/* Rain-lock suggestion */}
      {suggestRainLock && (
        <View style={styles.rainLockRow} testID="weather-rain-lock-suggestion">
          <AppText variant="caption" tone="cautionInk" style={{ flex: 1 }}>
            {t('weather.rainSuggestion')}
          </AppText>
          <Button
            label={t('weather.turnOnRainLock')}
            variant="secondary"
            size="md"
            onPress={onEnableRainLock}
            testID="weather-rain-lock-button"
          />
        </View>
      )}

      {/* Expanded 6-hour strip */}
      {expanded && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space[2], paddingTop: space[1] }}
          testID="weather-hourly-strip"
        >
          {forecast.hourly.map((slot) => (
            <View
              key={slot.time}
              style={[styles.hourCell, { backgroundColor: c.surface2, borderRadius: radius.sm }]}
              testID={`weather-hour-${formatHour(slot.time)}`}
            >
              <AppText variant="caption" tone="text3">{formatHour(slot.time)}</AppText>
              <AppText variant="label" tone="text1">{Math.round(slot.tempC)}°</AppText>
              <AppText variant="caption" tone={slot.precipProbPct >= 60 ? 'cautionInk' : 'text2'}>
                {slot.precipProbPct}%
              </AppText>
              <AppText variant="caption" tone={slot.windGustsKmh >= 40 ? 'cautionInk' : 'text3'}>
                {t('activity.kmh', { value: slot.windGustsKmh })}
              </AppText>
            </View>
          ))}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderWidth: 1, marginBottom: 12 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
  },
  rainLockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 4,
  },
  hourCell: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    minWidth: 64,
    gap: 2,
  },
});

