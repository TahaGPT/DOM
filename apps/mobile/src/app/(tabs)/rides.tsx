/**
 * Rides tab (F2.5) — History list.
 *
 * Shows all rides grouped by month → week with totals.
 * Replaces the Phase 4 placeholder.
 *
 * HCI:
 *  - Chunking (Week 3): rides grouped by week with aggregated km/time
 *  - Recognition (N6): week headers show totals at a glance
 *  - Empty state: informative + direct action link (N4)
 */
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, EmptyState, Icon } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useRideHistory } from '@/features/activity/useRideHistory';
import { formatDuration } from '@/features/activity/totals';
import type { MonthGroup, WeekGroup } from '@/features/activity/totals';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

export default function RidesTab() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const { groups, loading, refresh } = useRideHistory();

  if (!loading && groups.length === 0) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="rides-screen">
        <Header title={t('history.title')} />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="bike"
            title={t('history.emptyTitle')}
            body={t('history.emptyBody')}
            actionLabel={t('history.emptyAction')}
            onAction={() => router.push('/ride/pre-ride')}
          />
        </View>
      </SafeAreaView>
    );
  }

  // Flatten month/week groups into a list of section items
  type SectionItem =
    | { kind: 'month'; group: MonthGroup }
    | { kind: 'week'; group: WeekGroup; monthLabel: string }
    | { kind: 'ride'; ride: LocalActivitySummary };

  const items: SectionItem[] = [];
  for (const month of groups) {
    items.push({ kind: 'month', group: month });
    for (const week of month.weeks) {
      items.push({ kind: 'week', group: week, monthLabel: month.label });
      for (const ride of week.rides) {
        items.push({ kind: 'ride', ride });
      }
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="rides-screen">
      <Header title={t('history.title')} />
      <FlatList
        data={items}
        keyExtractor={(item, i) => {
          if (item.kind === 'month') return `month-${item.group.monthKey}`;
          if (item.kind === 'week') return `week-${item.group.weekKey}`;
          return `ride-${item.ride.clientId}-${i}`;
        }}
        onRefresh={refresh}
        refreshing={loading}
        contentContainerStyle={{ padding: space[3], gap: space[2] }}
        renderItem={({ item }) => {
          if (item.kind === 'month') {
            return (
              <View style={styles.monthHeader} testID={`month-${item.group.monthKey}`}>
                <AppText variant="h2" tone="text1">{item.group.label}</AppText>
                <AppText variant="caption" tone="text3">
                  {t('activity.km', { value: (item.group.totals.distanceM / 1000).toFixed(0) })}
                  {'  ·  '}
                  {t('history.weekTotal', {
                    count: item.group.totals.rideCount,
                    km: (item.group.totals.distanceM / 1000).toFixed(0),
                    time: formatDuration(item.group.totals.movingS),
                  })}
                </AppText>
              </View>
            );
          }
          if (item.kind === 'week') {
            return (
              <View style={[styles.weekHeader, { borderColor: c.border }]} testID={`week-${item.group.weekKey}`}>
                <AppText variant="label" tone="text3">
                  {t('history.weekTotal', {
                    count: item.group.totals.rideCount,
                    km: (item.group.totals.distanceM / 1000).toFixed(0),
                    time: formatDuration(item.group.totals.movingS),
                  })}
                </AppText>
              </View>
            );
          }
          // kind === 'ride'
          const ride = item.ride;
          const distKm = (ride.distanceM / 1000).toFixed(2);
          const date = new Date(ride.startedAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
          return (
            <TouchableOpacity
              onPress={() => router.push(`/activity/${ride.clientId}`)}
              testID={`ride-item-${ride.clientId}`}
            >
              <Card>
                <View style={styles.rideRow}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="label" tone="text1">
                      {date}
                    </AppText>
                    <AppText variant="caption" tone="text3">
                      {t('activity.km', { value: distKm })}
                      {'  ·  '}
                      {formatDuration(ride.movingS)}
                      {'  ·  '}
                      {t('activity.kmh', { value: ride.avgKmh.toFixed(0) })}
                    </AppText>
                  </View>
                  <Icon name="chevron" size={18} color={c.text3} />
                </View>
              </Card>
            </TouchableOpacity>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  monthHeader: { paddingTop: 16, paddingBottom: 4, gap: 2 },
  weekHeader: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingBottom: 4 },
  rideRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});
