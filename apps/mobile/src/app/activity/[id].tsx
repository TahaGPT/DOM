/**
 * Activity detail screen (F2.5) — `/activity/[id]`
 *
 * Shows a saved ride detail with stats + map + delete option (soft-delete with 5 s undo).
 * GPX export (free for everyone while everything is free).
 *
 * HCI:
 *  - Slips (L4): delete requires confirmation + 5 s undo
 *  - Progressive disclosure (N4): GPX export shown but labelled "Pro"
 */
import { useCallback, useEffect, useState } from 'react';
import { hasPro } from '@/lib/plan';
import { Alert, ScrollView, Share, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Dialog, Divider, HudNumber, Skeleton, useToast } from '@/design/components';
import { RideMap } from '@/features/maps/RideMap';
import { AnalyticsCard, hardBrakeMarks } from '@/features/analytics/AnalyticsCard';
import { readRideAnalytics } from '@/features/analytics/store';
import { Header } from '@/features/shell/Header';
import { fetchActivity, deleteActivity, type ActivityRecord } from '@/features/activity/api';
import { formatDuration } from '@/features/activity/totals';
import { generateGpx } from '@/features/activity/gpx';
import { GlassScreen } from '@/design/glass';

export default function ActivityDetailScreen() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const toast = useToast();

  const [activity, setActivity] = useState<ActivityRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleteVisible, setDeleteVisible] = useState(false);

  useEffect(() => {
    if (!id) return;
    void fetchActivity(id).then((a) => {
      setActivity(a);
      setLoading(false);
    });
  }, [id]);

  const handleDelete = useCallback(async () => {
    if (!activity) return;
    setDeleteVisible(false);
    let undone = false;
    toast.showUndo(t('history.deleted'), () => {
      undone = true;
    });
    setTimeout(async () => {
      if (!undone) {
        await deleteActivity(activity.clientId);
        router.back();
      }
    }, 5000);
  }, [activity, toast, t]);

  const handleGpxExport = useCallback(() => {
    if (!activity) return;
    try {
      const gpx = generateGpx({
        startedAt: activity.startedAt,
        name: activity.title ?? 'DOM Ride',
        polyline: activity.polyline,
        isPro: hasPro(), // everything is free for now (lib/plan)
      });
      void Share.share({ message: gpx, title: `${activity.title ?? 'ride'}.gpx` });
    } catch (e) {
      if (e instanceof Error && e.name === 'RideAccessError') {
        Alert.alert('Pro feature', t('history.gpxProOnly'));
      }
    }
  }, [activity, t]);

  if (loading || !activity) {
    return (
      <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
        <Header title={t('history.title')} onBack={() => router.back()} />
        <View style={{ padding: space[4], gap: space[3] }}>
          <Skeleton height={220} />
          <Skeleton height={110} />
          <Skeleton height={80} />
        </View>
      </GlassScreen>
    );
  }

  const analytics = readRideAnalytics(activity.clientId);

  const distanceKm = activity.distanceM / 1000;

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="activity-detail">
      <Header
        title={activity.title ?? t('history.title')}
        onBack={() => router.back()}
      />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
        <RideMap polyline={activity.polyline} marks={hardBrakeMarks(analytics, t('analytics.brakeMark'))} testID="detail-map" />

        {/* Stats */}
        <Card ambient testID="detail-stats">
          <View style={styles.statGrid}>
            <StatCell label={t('summary.distance')} value={distanceKm.toFixed(2)} unit="km" />
            <StatCell label={t('summary.movingTime')} value={formatDuration(activity.movingS)} unit="" />
            <StatCell label={t('summary.avgSpeed')} value={activity.avgKmh.toFixed(0)} unit="km/h" />
            <StatCell label={t('summary.maxSpeed')} value={activity.maxKmh.toFixed(0)} unit="km/h" />
            <StatCell label={t('summary.elevation')} value={`${activity.elevGainM}`} unit="m" />
          </View>
        </Card>

        <AnalyticsCard analytics={analytics} />

        {activity.notes && (
          <Card testID="detail-notes">
            <AppText variant="label" tone="text2">{t('summary.notesLabel')}</AppText>
            <AppText variant="body" tone="text1">{activity.notes}</AppText>
          </Card>
        )}

        {/* Actions grouped in one container (Gestalt Common Region) */}
        <Card style={{ gap: space[3] }}>
          <Button
            label={t('history.gpxExport')}
            variant="secondary"
            pill
            icon="route"
            size="md"
            fullWidth
            onPress={handleGpxExport}
            testID="gpx-export-button"
          />
          <Divider />
          <Button
            label={t('history.deleteRide')}
            variant="ghost"
            pill
            icon="close"
            size="md"
            fullWidth
            onPress={() => setDeleteVisible(true)}
            testID="delete-button"
          />
        </Card>
      </ScrollView>

      <Dialog
        visible={deleteVisible}
        title={t('history.deleteTitle')}
        body={t('history.deleteBody')}
        confirmLabel={t('history.deleteConfirm')}
        cancelLabel={t('common.cancel')}
        onConfirm={() => void handleDelete()}
        onCancel={() => setDeleteVisible(false)}
        testID="delete-dialog"
      />
    </GlassScreen>
  );
}

function StatCell({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={styles.statCell} testID={`detail-stat-${label.replace(/\s+/g, '-').toLowerCase()}`}>
      <HudNumber value={value} unit={unit} />
      <AppText variant="caption" tone="text3">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, justifyContent: 'space-between' },
  statCell: { alignItems: 'center', minWidth: 80 },
  actions: { gap: 12, paddingBottom: 32 },
});
