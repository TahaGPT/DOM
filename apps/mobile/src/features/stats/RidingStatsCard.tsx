/** "Your riding" on the You tab: last 12 weeks as bars, with this week / month / year underneath (like Strava's profile). */
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, SegmentedControl } from '@/design/components';
import { BarChart } from './BarChart';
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

  const value = (b: { distanceM: number; movingS: number; rides: number }) => (metric === 'distance' ? km(b.distanceM) : metric === 'time' ? hours(b.movingS) : b.rides);
  const format = (n: number) => (metric === 'distance' ? t('stats.km', { n: Math.round(n * 10) / 10 }) : metric === 'time' ? t('stats.hours', { n: Math.round(n * 10) / 10 }) : String(Math.round(n)));
  const line = (p: { distanceM: number; rides: number }) => `${t('stats.km', { n: km(p.distanceM) })} · ${t('stats.ridesN', { count: p.rides })}`;

  return (
    <Card testID="riding-stats-card" style={{ gap: space[3] }}>
      <AppText variant="h2">{t('stats.cardTitle')}</AppText>
      {!any ? (
        <AppText variant="body" tone="text2" testID="stats-empty">{loading ? '…' : t('stats.empty')}</AppText>
      ) : (
        <>
          <SegmentedControl<Metric>
            testID="stats-metric"
            accessibilityLabel={t('stats.last12')}
            value={metric}
            onChange={setMetric}
            options={[{ value: 'distance', label: t('stats.distance') }, { value: 'time', label: t('stats.time') }, { value: 'rides', label: t('stats.rides') }]}
          />
          <BarChart
            testID="stats-weeks"
            data={weeks.map((w) => ({ key: w.start, label: t('stats.weekOf', { date: w.start.slice(5) }), axis: w.start.slice(5), segments: [value(w)] }))}
            series={[{ name: t(`stats.${metric}`), color: c.chart1 }]}
            format={format}
            valueName={t(`stats.${metric}`)}
            chartLabel={t('stats.chartLabel')}
            tableLabel={{ show: t('stats.showTable'), hide: t('stats.hideTable') }}
          />
          <View style={{ gap: space[1] }}>
            {([['thisWeek', period.week], ['thisMonth', period.month], ['thisYear', period.year]] as const).map(([k, p]) => (
              <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <AppText variant="body" tone="text2">{t(`stats.${k}`)}</AppText>
                <AppText variant="body" testID={`stats-${k}`}>{line(p)}</AppText>
              </View>
            ))}
          </View>
        </>
      )}
      <Button testID="stats-more" label={t('stats.more')} variant="secondary" onPress={() => router.push('/you/stats')} />
    </Card>
  );
}
