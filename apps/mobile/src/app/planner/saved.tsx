/** Saved routes and offline packs (F7.6): size and age shown, packs older than 30 days flagged, delete with Undo. All on this phone. */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, EmptyState, SectionHeader, StatusPill, UNDO_TOAST_MS, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { formatDuration, formatKm } from '@/features/events/routing';
import { deletePack, formatBytes, listPacks, loadPack, packAgeDays, packIsStale, restorePack } from '@/features/planner/offlinePacks';
import { sendToPlanner } from '@/features/planner/inbox';
import { deleteRoute, listRoutes, restoreRoute } from '@/features/planner/savedRoutes';
import { GlassScreen } from '@/design/glass';

export default function SavedScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const [routes, setRoutes] = useState(listRoutes);
  const [packs, setPacks] = useState(listPacks);
  const [now] = useState(() => Date.now());
  const refresh = () => { setRoutes(listRoutes()); setPacks(listPacks()); };

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="saved-screen">
      <Header title={t('planner.savedTitle')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }} showsVerticalScrollIndicator={false}>
        <AppText variant="caption" tone="text2">{t('planner.phoneOnly')}</AppText>

        <SectionHeader title={t('planner.savedRoutes')} />
        {routes.length === 0 ? (
          <AppText variant="body" tone="text2" testID="saved-empty">{t('planner.noSaved')}</AppText>
        ) : (
          routes.map((r, idx) => (
            <Card key={r.id} variant={idx === 0 ? 'raised' : undefined} ambient={idx === 0} testID={`saved-route-${r.id}`} style={{ gap: space[2] }}>
              <AppText variant="label">{r.name}</AppText>
              <AppText variant="caption" tone="brandInk">{`${formatKm(r.distanceM)}${r.durationS ? ` · ${formatDuration(r.durationS)}` : ''} · ${t(`planner.profiles.${r.profile}`)}`}</AppText>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Button testID={`saved-open-${r.id}`} label={t('planner.openInPlanner')} variant="secondary" size="md" pill onPress={() => { sendToPlanner(r); router.replace('/planner'); }} />
                <Button testID={`saved-delete-${r.id}`} label={t('planner.delete')} variant="ghost" size="md" pill onPress={() => {
                  const gone = deleteRoute(r.id);
                  refresh();
                  toast.show({ message: t('planner.deleted'), tone: 'success', durationMs: UNDO_TOAST_MS, action: gone ? { label: t('common.undo'), onPress: () => { restoreRoute(gone); refresh(); } } : undefined });
                }} />
              </View>
            </Card>
          ))
        )}

        <SectionHeader title={t('planner.packsTitle')} />
        {packs.length === 0 ? (
          <EmptyState icon="offline" title={t('planner.noPacks')} body={t('planner.noPacksBody')} />
        ) : (
          packs.map((m) => (
            <Card key={m.id} testID={`pack-${m.id}`} style={{ gap: space[2] }}>
              <AppText variant="label">{m.name}</AppText>
              <AppText variant="caption" tone="text2">{t('planner.packLine', { size: formatBytes(m.bytes), count: m.poiCount, days: packAgeDays(m, now) })}</AppText>
              {packIsStale(m, now) && <StatusPill testID={`pack-stale-${m.id}`} tone="caution" icon="alert" label={t('planner.packStale')} />}
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Button testID={`pack-open-${m.id}`} label={t('planner.packOpen')} variant="secondary" size="md" pill onPress={() => router.push({ pathname: '/planner/pack/[id]', params: { id: m.id } })} />
                <Button testID={`pack-delete-${m.id}`} label={t('planner.delete')} variant="ghost" size="md" pill onPress={() => {
                  const gone = loadPack(m.id);
                  deletePack(m.id);
                  refresh();
                  toast.show({ message: t('planner.deleted'), tone: 'success', durationMs: UNDO_TOAST_MS, action: gone ? { label: t('common.undo'), onPress: () => { restorePack(gone); refresh(); } } : undefined });
                }} />
              </View>
            </Card>
          ))
        )}
      </ScrollView>
    </GlassScreen>
  );
}
