/**
 * Ride Summary screen (F2.5) — `/ride/summary/[localId]`
 *
 * Shows after ride stop: stats, auto-generated title, notes, visibility picker.
 * Save → queues update to Supabase; Discard → confirmation dialog with 5 s undo.
 *
 * HCI:
 *  - Closure (S4): "Ride saved ✓" state gives explicit end-of-task signal
 *  - Slips (L4) + Fitts: Discard is a secondary text button, far from Save,
 *    behind a confirmation dialog with 5 s undo
 *  - Privacy model (Week 2): visibility picker uses plain English descriptions
 *  - Recognition (N6): stat grid uses HudNumber style so numbers are scannable
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Share, StyleSheet, TouchableOpacity, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Card,
  Dialog,
  HudNumber,
  Icon,
  Sheet,
  TextField,
  useToast,
} from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useRideStore } from '@/features/ride/rideStore';
import { getRideStorage } from '@/features/ride/rideStorage';
import { updateActivity, type ActivityVisibility } from '@/features/activity/api';
import { buildAutoTitle } from '@/features/activity/autoTitle';
import { ShareCard, type ShareTemplate } from '@/features/activity/ShareCard';
import { trimPolyline } from '@/features/activity/gpx';
import { RideMap } from '@/features/maps/RideMap';
import { AnalyticsCard, hardBrakeMarks } from '@/features/analytics/AnalyticsCard';
import { readRideAnalytics } from '@/features/analytics/store';

type SaveState = 'unsaved' | 'saving' | 'saved_phone' | 'saved_synced';

export default function RideSummaryScreen() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const { localId } = useLocalSearchParams<{ localId: string }>();
  const toast = useToast();

  // Grab the just-finished activity from store (fastest path, ≤ 1 s after stop)
  const lastSaved = useRideStore((s) => s.lastSavedActivity);

  // All hooks must be called unconditionally before any early return
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [visibility, setVisibility] = useState<ActivityVisibility>('private');
  const [saveState, setSaveState] = useState<SaveState>('unsaved');
  const [discardVisible, setDiscardVisible] = useState(false);
  const [shareVisible, setShareVisible] = useState(false);
  const [shareTemplate, setShareTemplate] = useState<ShareTemplate>('route_art');
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const activity =
    lastSaved?.clientId === localId
      ? lastSaved
      : getRideStorage()
          .listCompletedActivities()
          .find((a) => a.clientId === localId) ?? null;

  // Auto-generate title from time-of-day + last GPS fix
  useEffect(() => {
    if (!activity) return;
    void buildAutoTitle(
      activity.startedAt,
      null,
      null,
      (key: string) => t(key as Parameters<typeof t>[0]),
    ).then(setTitle);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = useCallback(async () => {
    if (!activity) return;
    setSaveState('saving');
    try {
      await updateActivity(activity.clientId, { title: title || null, notes: notes || null, visibility });
      setSaveState('saved_synced');
    } catch {
      setSaveState('saved_phone');
    }
  }, [activity, title, notes, visibility]);

  const handleDiscardConfirm = useCallback(() => {
    setDiscardVisible(false);
    let undone = false;
    toast.showUndo(t('history.deleted'), () => {
      undone = true;
      if (undoTimer.current) clearTimeout(undoTimer.current);
    });
    // 5 s undo window before navigation
    undoTimer.current = setTimeout(() => {
      if (!undone) router.replace('/(tabs)/ride');
    }, 5000);
  }, [toast, t]);

  const handleShare = useCallback(async () => {
    if (!activity) return;
    const distanceKm = activity.distanceM / 1000;
    const msg = `${t('summary.shareTitle')}: ${distanceKm.toFixed(2)} km · ${activity.avgKmh.toFixed(0)} km/h avg`;
    await Share.share({ message: msg });
  }, [activity, t]);

  if (!activity) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
        <Header title={t('summary.title')} onBack={() => router.back()} />
        <View style={styles.centre}>
          <AppText variant="body" tone="text2">{t('common.loading')}</AppText>
        </View>
      </SafeAreaView>
    );
  }

  const analytics = readRideAnalytics(activity.clientId);
  const distanceKm = activity.distanceM / 1000;
  const elapsedMin = Math.round(activity.movingS / 60);

  const shareData = {
    distanceKm,
    avgKmh: activity.avgKmh,
    maxKmh: activity.maxKmh,
    movingS: activity.movingS,
    polyline: trimPolyline(activity.polyline, 200),
  };

  const savedBanner =
    saveState === 'saved_synced' ? t('summary.rideSavedSynced') :
    saveState === 'saved_phone' ? t('summary.rideSavedPhone') :
    null;

  const visKeys = ['private', 'followers', 'public'] as ActivityVisibility[];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="summary-screen">
      <Header
        title={t('summary.title')}
        onBack={saveState !== 'unsaved' ? () => router.replace('/(tabs)/ride') : undefined}
      />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
        {/* Saved state banner */}
        {savedBanner && (
          <Card testID="saved-banner">
            <View style={styles.row}>
              <Icon name="check" size={18} color={c.okInk} />
              <AppText variant="label" tone="okInk">{savedBanner}</AppText>
            </View>
            <View style={styles.row}>
              <Button
                label={t('summary.share')}
                variant="ghost"
                size="md"
                onPress={() => setShareVisible(true)}
                testID="share-button"
              />
              <Button
                label={t('summary.done')}
                variant="primary"
                size="md"
                onPress={() => router.replace('/(tabs)/ride')}
                testID="done-button"
              />
            </View>
          </Card>
        )}

        <RideMap polyline={activity.polyline} marks={hardBrakeMarks(analytics, t('analytics.brakeMark'))} />

        {/* Stat grid — HudNumber for scannable display (N6: recognition) */}
        <Card testID="stat-grid">
          <View style={styles.statGrid}>
            <StatCell label={t('summary.distance')} value={`${distanceKm.toFixed(2)}`} unit="km" />
            <StatCell label={t('summary.movingTime')} value={`${elapsedMin}`} unit="min" />
            <StatCell label={t('summary.avgSpeed')} value={`${activity.avgKmh.toFixed(0)}`} unit="km/h" />
            <StatCell label={t('summary.maxSpeed')} value={`${activity.maxKmh.toFixed(0)}`} unit="km/h" />
            <StatCell label={t('summary.elevation')} value={`${activity.elevGainM}`} unit="m" />
          </View>
        </Card>

        {/* Route map placeholder */}
        <View style={[styles.mapPlaceholder, { backgroundColor: c.surface2, borderColor: c.border }]} testID="route-map">
          <Icon name="route" size={32} color={c.text3} />
          <AppText variant="caption" tone="text3">{t('ridemode.mapComingSoon')}</AppText>
        </View>

        {/* Title */}
        <TextField
          label={t('summary.titleLabel')}
          value={title}
          onChangeText={setTitle}
          placeholder={t('summary.titleHint')}
          testID="title-field"
        />

        {/* Notes */}
        <TextField
          label={t('summary.notesLabel')}
          value={notes}
          onChangeText={setNotes}
          placeholder={t('summary.notesHint')}
          multiline
          numberOfLines={3}
          testID="notes-field"
        />

        {/* Visibility picker — HCI: privacy model (Week 2) plain-English descriptions */}
        <AnalyticsCard analytics={analytics} />

        <Card testID="visibility-picker">
          <AppText variant="label" tone="text1">{t('summary.visibilityLabel')}</AppText>
          {visKeys.map((v) => (
            <TouchableOpacity
              key={v}
              onPress={() => setVisibility(v)}
              style={styles.visRow}
              testID={`vis-${v}`}
            >
              <Icon
                name={visibility === v ? 'check' : 'close'}
                size={18}
                color={visibility === v ? c.brandInk : c.text3}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="label" tone={visibility === v ? 'text1' : 'text2'}>
                  {t(`summary.vis${v.charAt(0).toUpperCase() + v.slice(1)}` as Parameters<typeof t>[0])}
                </AppText>
                <AppText variant="caption" tone="text3">
                  {t(`summary.vis${v.charAt(0).toUpperCase() + v.slice(1)}Desc` as Parameters<typeof t>[0])}
                </AppText>
              </View>
            </TouchableOpacity>
          ))}
        </Card>

        {/* Save / Discard — Fitts: destructive action is text button, far from Save */}
        {saveState === 'unsaved' && (
          <View style={styles.saveRow}>
            <TouchableOpacity
              onPress={() => setDiscardVisible(true)}
              testID="discard-button"
              style={styles.discardButton}
            >
              <Icon name="close" size={16} color={c.sosInk} />
              <AppText variant="label" tone="sosInk">{t('summary.discardRide')}</AppText>
            </TouchableOpacity>
            <Button
              label={t('summary.saveRide')}
              variant="primary"
              size="md"
              onPress={() => void handleSave()}
              testID="save-button"
            />
          </View>
        )}

        {saveState === 'saving' && (
          <AppText variant="caption" tone="text3" testID="saving-label">{t('common.loading')}</AppText>
        )}
      </ScrollView>

      {/* Discard confirmation — HCI: slips (L4) — requires extra step */}
      <Dialog
        visible={discardVisible}
        title={t('summary.discardTitle')}
        body={t('summary.discardBody')}
        confirmLabel={t('summary.discardConfirm')}
        cancelLabel={t('summary.keepRide')}
        onConfirm={handleDiscardConfirm}
        onCancel={() => setDiscardVisible(false)}
        destructive
        testID="discard-dialog"
      />

      {/* Share card preview sheet */}
      <Sheet
        visible={shareVisible}
        title={t('summary.shareTitle')}
        onClose={() => setShareVisible(false)}
        testID="share-dialog"
      >
        <View style={{ alignItems: 'center', paddingVertical: space[2] }}>
          <ShareCard data={shareData} template={shareTemplate} aspect="9:16" />
        </View>
        <View style={styles.row}>
          {(['route_art', 'map', 'minimal'] as ShareTemplate[]).map((tmpl) => (
            <TouchableOpacity
              key={tmpl}
              onPress={() => setShareTemplate(tmpl)}
              style={[styles.tmplChip, shareTemplate === tmpl && { borderColor: c.brandInk }]}
              testID={`tmpl-${tmpl}`}
            >
              <AppText
                variant="caption"
                tone={shareTemplate === tmpl ? 'brandInk' : 'text2'}
              >
                {t(`summary.template${tmpl.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join('')}` as Parameters<typeof t>[0])}
              </AppText>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.row}>
          <Button
            label={t('common.cancel')}
            variant="secondary"
            onPress={() => setShareVisible(false)}
            testID="share-dialog-cancel"
          />
          <Button
            label={t('summary.share')}
            variant="primary"
            onPress={() => { setShareVisible(false); void handleShare(); }}
            testID="share-dialog-confirm"
          />
        </View>
      </Sheet>
    </SafeAreaView>
  );
}

function StatCell({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <View style={styles.statCell} testID={`stat-${label.replace(/\s+/g, '-').toLowerCase()}`}>
      <HudNumber value={value} unit={unit} />
      <AppText variant="caption" tone="text3">{label}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  statGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    justifyContent: 'space-between',
  },
  statCell: { alignItems: 'center', minWidth: 80 },
  mapPlaceholder: {
    height: 180,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  visRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  saveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 24,
  },
  discardButton: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: 8 },
  tmplChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'transparent',
  },
});
