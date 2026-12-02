/**
 * The plan for a trip (F7.6): distance and time, the fuel (or charging) stops with the REASON for each, and any stretch that is
 * longer than the safe range, in plain words. Save, GPX, offline download and "use for a group ride" sit under it.
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, StatusPill } from '@/design/components';
import { formatDuration, formatKm } from '@/features/events/routing';
import type { Trip } from './trip';
import type { RangeInfo } from './range';

const km = (m: number) => Math.round(m / 1000);

export function PlanResult({ trip, range }: { trip: Trip; range: RangeInfo | null }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const what = trip.kind === 'ev' ? 'charger' : 'pump';
  const stops = trip.fuel?.stops ?? [];
  const gaps = trip.fuel?.gaps ?? [];
  const rangeKm = range?.usableKm ?? 0;

  return (
    <Card testID="plan-result" style={{ gap: space[3] }}>
      <AppText variant="h2" accessibilityRole="header" testID="plan-summary">
        {t('planner.summary', { distance: formatKm(trip.route.distanceM), time: formatDuration(trip.route.durationS), count: stops.length })}
      </AppText>
      {trip.route.curvature > 0 && <AppText variant="caption" tone="text2" testID="plan-curvy">{t('planner.curviness', { n: Math.round(trip.route.curvature) })}</AppText>}

      {trip.noPlacesData && <StatusPill testID="plan-no-places" tone="caution" icon="alert" label={t('planner.noPlaces')} />}
      {!trip.noPlacesData && !trip.fuel && <AppText variant="caption" tone="text2" testID="plan-no-range">{t('planner.noRange')}</AppText>}

      {gaps.map((g, i) => (
        <View key={`gap-${i}`} testID={`plan-gap-${i}`} accessibilityRole="alert" style={{ gap: space[1] }}>
          <StatusPill tone="caution" icon="alert" label={t('planner.gapTitle')} />
          <AppText variant="body">
            {t(`planner.gap.${what}`, { len: km(g.lengthM), from: g.fromName ?? t('planner.theStart'), to: g.toName ?? t('planner.theDestination'), range: rangeKm })}
          </AppText>
        </View>
      ))}

      {stops.length === 0 && trip.fuel && gaps.length === 0 && <AppText variant="body" testID="plan-no-stops">{t('planner.noStops', { range: rangeKm })}</AppText>}
      {stops.map((s, i) => (
        <View key={s.candidate.id} testID={`plan-stop-${i}`} style={{ gap: 2 }}>
          <AppText variant="label">{`${i + 1}. ${t(`planner.fill.${what}`, { name: s.candidate.name })}`}</AppText>
          <AppText variant="caption" tone="text2">
            {t(i === stops.length - 1 ? 'planner.stopReasonEnd' : 'planner.stopReasonNext', { at: km(s.alongM), next: km(s.nextM), range: rangeKm })}
          </AppText>
        </View>
      ))}
      {range && <AppText variant="caption" tone="text3" testID="plan-range-source">{t(`planner.rangeSource.${range.source}`, { full: range.fullKm, usable: range.usableKm })}</AppText>}
    </Card>
  );
}
