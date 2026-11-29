/**
 * Rides tab: Group rides (F4.1 — create + rides you host; F4.2 adds discover) and History (F2.5).
 *
 * History list:
 *
 * Shows all rides grouped by month → week with totals.
 * Replaces the Phase 4 placeholder.
 *
 * HCI:
 *  - Chunking (Week 3): rides grouped by week with aggregated km/time
 *  - Recognition (N6): week headers show totals at a glance
 *  - Empty state: informative + direct action link (N4)
 */
import { useState } from 'react';
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, EmptyState, Icon, SegmentedControl } from '@/design/components';
import { GroupRides } from '@/features/events/GroupRides';
import { Header } from '@/features/shell/Header';
import { useRideHistory } from '@/features/activity/useRideHistory';
import { formatDuration } from '@/features/activity/totals';
import type { MonthGroup, WeekGroup } from '@/features/activity/totals';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';

function HistoryView() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const { groups, loading, refresh } = useRideHistory();

  if (!loading && groups.length === 0) {
    return (
      <View style={{ flex: 1, justifyContent: 'center' }} testID="history-empty">
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="bike"
            title={t('history.emptyTitle')}
            body={t('history.emptyBody')}
            actionLabel={t('history.emptyAction')}
            onAction={() => router.push('/ride/pre-ride')}
          />
        </View>
      </View>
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
    <View style={{ flex: 1 }} testID="history-list">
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
    </View>
  );
}

const styles = StyleSheet.create({
  monthHeader: { paddingTop: 16, paddingBottom: 4, gap: 2 },
  weekHeader: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, paddingBottom: 4 },
  rideRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
});

export default function RidesTab() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const [tab, setTab] = useState<'group' | 'history'>('group');
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="rides-screen">
      <Header title={t('events.tabTitle')} />
      <View style={{ paddingHorizontal: space[3], paddingTop: space[3] }}>
        <SegmentedControl<'group' | 'history'>
          testID="rides-tabs"
          accessibilityLabel={t('events.tabTitle')}
          value={tab}
          onChange={setTab}
          options={[
            { value: 'group', label: t('events.groupRides') },
            { value: 'history', label: t('events.historyTab') },
          ]}
        />
      </View>
      {tab === 'group' ? <GroupRides /> : <HistoryView />}
    </SafeAreaView>
  );
}
