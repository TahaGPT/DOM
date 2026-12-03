/**
 * Strava-inspired riding progress card (F6.3):
 * "This week" 3-column hero KPIs + "Last 12 weeks" glowing orange trend graph
 * + compact period totals + 2-column Bento ring/best cards + M–S activity bubbles.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Divider, Icon, MetricCell, SegmentedControl } from '@/design/components';
import { WeeklyTrendChart } from './WeeklyTrendChart';
import { WeeklyBentoCards } from './WeeklyBentoCards';
import { hours, km, periodTotals, weeklyBuckets } from './rideStats';
import { useRideActivities } from './useRideStats';

type Metric = 'distance' | 'time' | 'rides';

export function RidingStatsCard({ now }: { now?: number }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const { rides, loading } = useRideActivities();
  const [metric, setMetric] = useState<Metric>('distance');
  const [started] = useState(() => Date.now()); // fixed for this visit: the chart does not shift while you look at it
  const clock = now ?? started;

  const weeks = useMemo(() => weeklyBuckets(rides, clock), [rides, clock]);
  const period = useMemo(() => periodTotals(rides, clock), [rides, clock]);
  const any = period.allTime.rides > 0;

  const value = (b: { distanceM: number; movingS: number; rides: number }) =>
    metric === 'distance' ? km(b.distanceM) : metric === 'time' ? hours(b.movingS) : b.rides;
  const format = (n: number) =>
    metric === 'distance'
      ? t('stats.km', { n: Math.round(n * 10) / 10 })
      : metric === 'time'
        ? t('stats.hours', { n: Math.round(n * 10) / 10 })
        : String(Math.round(n));
  const line = (p: { distanceM: number; rides: number }) =>
    `${t('stats.km', { n: km(p.distanceM) })} · ${t('stats.ridesN', { count: p.rides })}`;

  return (
    <View style={{ gap: space[3] }}>
      <Card ambient={any} testID="riding-stats-card" style={{ gap: space[3] }}>
        <View style={styles.headerRow}>
          <AppText variant="h2">{t('stats.thisWeek')}</AppText>
          <View style={styles.bikeChip}>
            <Icon name="bike" size={16} color={c.brandInk} />
            <AppText variant="caption" tone="text2">{t('stats.cardTitle')}</AppText>
          </View>
        </View>

        {/* 3 crisp KPI columns (Distance | Time | Rides) */}
        <View style={styles.kpiRow}>
          <MetricCell label={t('stats.distance')} value={String(km(period.week.distanceM))} unit="km" />
          <MetricCell label={t('stats.time')} value={String(hours(period.week.movingS))} unit="h" />
          <MetricCell label={t('stats.rides')} value={String(period.week.rides)} />
        </View>

        <SegmentedControl<Metric>
          testID="stats-metric"
          accessibilityLabel={t('stats.last12')}
          value={metric}
          onChange={setMetric}
          options={[
            { value: 'distance', label: t('stats.distance') },
            { value: 'time', label: t('stats.time') },
            { value: 'rides', label: t('stats.rides') },
          ]}
        />

        <View style={{ gap: space[1] }}>
          <AppText variant="caption" tone="text3">{t('stats.last12')}</AppText>
          <WeeklyTrendChart
            testID="stats-weeks"
            data={weeks.map((w) => ({
              key: w.start,
              label: t('stats.weekOf', { date: w.start.slice(5) }),
              axis: w.start.slice(5),
              segments: [value(w)],
            }))}
            series={[{ name: t(`stats.${metric}`), color: c.chart1 }]}
            format={format}
            valueName={t(`stats.${metric}`)}
            chartLabel={t('stats.chartLabel')}
            tableLabel={{ show: t('stats.showTable'), hide: t('stats.hideTable') }}
          />
        </View>

        {!any ? (
          <AppText variant="caption" tone="text2" testID="stats-empty">
            {loading ? '…' : t('stats.empty')}
          </AppText>
        ) : (
          <>
            <Divider />
            <View style={{ gap: space[2] }}>
              {([['thisWeek', period.week], ['thisMonth', period.month], ['thisYear', period.year]] as const).map(([k, p]) => (
                <View key={k} style={styles.periodRow}>
                  <AppText variant="caption" tone="text2">{t(`stats.${k}`)}</AppText>
                  <AppText variant="label" testID={`stats-${k}`} style={styles.tabular}>
                    {line(p)}
                  </AppText>
                </View>
              ))}
            </View>
          </>
        )}

        <Button
          testID="stats-more"
          label={t('stats.more')}
          variant="secondary"
          pill
          icon="chevron"
          fullWidth
          onPress={() => router.push('/you/stats')}
        />
      </Card>

      <WeeklyBentoCards rides={rides} now={clock} />
    </View>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  bikeChip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kpiRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  periodRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  tabular: { fontVariant: ['tabular-nums'] },
});
