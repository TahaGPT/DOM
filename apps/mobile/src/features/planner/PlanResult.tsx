/**
 * Trip plan summary card (F7.6): distance, time, curvature, fuel/charging stops with plain-word reasons,
 * and range-gap alerts, styled cleanly to match the Strava floating route card.
 */
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Divider, StatusPill } from '@/design/components';
import { formatDuration, formatKm } from '@/features/events/routing';
import type { Trip } from './trip';
import type { RangeInfo } from './range';

const km = (m: number) => Math.round(m / 1000);

export function PlanResult({ trip, range }: { trip: Trip; range: RangeInfo | null }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const what = trip.kind === 'ev' ? 'charger' : 'pump';
  const stops = trip.fuel?.stops ?? [];
  const gaps = trip.fuel?.gaps ?? [];
  const rangeKm = range?.usableKm ?? 0;

  return (
    <Card variant="raised" ambient testID="plan-result" style={{ gap: space[3] }}>
      <View style={styles.headerRow}>
        <AppText variant="h2" accessibilityRole="header" testID="plan-summary" style={styles.flex}>
          {t('planner.summary', { distance: formatKm(trip.route.distanceM), time: formatDuration(trip.route.durationS), count: stops.length })}
        </AppText>
      </View>

      {trip.route.curvature > 0 ? (
        <AppText variant="caption" tone="brandInk" testID="plan-curvy" style={styles.curvyText}>
          {t('planner.curviness', { n: Math.round(trip.route.curvature) })}
        </AppText>
      ) : null}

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

      {stops.length === 0 && trip.fuel && gaps.length === 0 && (
        <AppText variant="body" testID="plan-no-stops">{t('planner.noStops', { range: rangeKm })}</AppText>
      )}

      {stops.length > 0 ? (
        <View style={{ gap: space[2] }}>
          {stops.map((s, i) => (
            <View key={s.candidate.id} testID={`plan-stop-${i}`} style={{ gap: 2 }}>
              {i > 0 ? <Divider /> : null}
              <AppText variant="label" style={i > 0 ? { paddingTop: space[2] } : undefined}>
                {`${i + 1}. ${t(`planner.fill.${what}`, { name: s.candidate.name })}`}
              </AppText>
              <AppText variant="caption" tone="text2">
                {t(i === stops.length - 1 ? 'planner.stopReasonEnd' : 'planner.stopReasonNext', { at: km(s.alongM), next: km(s.nextM), range: rangeKm })}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {range ? (
        <AppText variant="caption" tone="text3" testID="plan-range-source" style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: space[2] }}>
          {t(`planner.rangeSource.${range.source}`, { full: range.fullKm, usable: range.usableKm })}
        </AppText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  curvyText: { fontWeight: '600' },
});
