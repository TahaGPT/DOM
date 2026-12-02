/** More stats (F6.3): all-time totals, what the bike costs, and CSV export. Costs come from this phone's fuel and service log. */
import { useMemo } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, useToast } from '@/design/components';
import { router } from 'expo-router';
import { Header } from '@/features/shell/Header';
import { isoDay } from '@/features/documents/expiry';
import { readAllMaintenance } from '@/features/maintenance/api';
import { BarChart } from '@/features/stats/BarChart';
import { fuelCostPerKm, maintenanceCsv, monthlySpend } from '@/features/stats/costs';
import { hours, km, periodTotals, ridesCsv } from '@/features/stats/rideStats';
import { useRideActivities } from '@/features/stats/useRideStats';

export default function StatsScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { rides } = useRideActivities();
  const book = useMemo(() => readAllMaintenance(), []);
  const period = useMemo(() => periodTotals(rides), [rides]);
  const spend = useMemo(() => monthlySpend(book.records, book.fills, isoDay(new Date())), [book]);
  const anyCost = spend.some((m) => m.fuel + m.service > 0);
  const perKm = fuelCostPerKm(book.fills);

  const share = async (text: string, empty: boolean) => {
    if (empty) return toast.show({ message: t('stats.exportNone'), tone: 'info' });
    await Share.share({ message: text }).catch(() => {});
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="stats-screen">
      <Header title={t('stats.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[8] }}>
        <Card style={{ gap: space[2] }}>
          <AppText variant="h2">{t('stats.allTime')}</AppText>
          <AppText variant="body" testID="stats-alltime">{`${t('stats.km', { n: km(period.allTime.distanceM) })} · ${t('stats.hours', { n: hours(period.allTime.movingS) })} · ${t('stats.ridesN', { count: period.allTime.rides })}`}</AppText>
          <AppText variant="body" tone="text2" testID="stats-longest">{`${t('stats.longest')}: ${t('stats.km', { n: km(period.longestM) })}`}</AppText>
        </Card>

        <Button testID="stats-wrapped" label={t('wrapped.title')} icon="route" variant="secondary" fullWidth onPress={() => router.push('/you/wrapped')} />

        <Card style={{ gap: space[3] }}>
          <AppText variant="h2">{t('stats.costTitle')}</AppText>
          <AppText variant="caption" tone="text2">{t('stats.costLast6')}</AppText>
          {anyCost ? (
            <>
              <BarChart
                testID="stats-cost"
                data={spend.map((m) => ({ key: m.month, label: m.month, axis: m.month.slice(5), segments: [m.fuel, m.service] }))}
                series={[{ name: t('stats.fuel'), color: c.chart1 }, { name: t('stats.service'), color: c.chart2 }]}
                format={(n) => t('stats.pkr', { n: Math.round(n).toLocaleString() })}
                valueName={t('stats.costTitle')}
                chartLabel={t('stats.costChartLabel')}
                labelEvery={1}
                tableLabel={{ show: t('stats.showTable'), hide: t('stats.hideTable') }}
              />
              {perKm != null && <AppText variant="body" testID="stats-perkm">{t('stats.costPerKm', { n: perKm })}</AppText>}
            </>
          ) : (
            <AppText variant="body" tone="text2" testID="stats-cost-empty">{t('stats.costEmpty')}</AppText>
          )}
          <AppText variant="caption" tone="text3">{t('stats.phoneOnly')}</AppText>
        </Card>

        <View style={{ gap: space[2] }}>
          <AppText variant="label" tone="text2">{t('stats.export')}</AppText>
          <Button testID="export-rides" label={t('stats.exportRides')} variant="secondary" fullWidth onPress={() => void share(ridesCsv(rides), period.allTime.rides === 0)} />
          <Button testID="export-bike" label={t('stats.exportBike')} variant="secondary" fullWidth onPress={() => void share(maintenanceCsv(book.records, book.fills), book.records.length + book.fills.length === 0)} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
