/**
 * An offline pack (F7.6): works with NO signal. Draws the route as a line, lists the places along it by kind (nearest to you when
 * the phone has a position, otherwise in route order), and shows the emergency numbers. No map picture: the pack holds the
 * route and the places, not map tiles, and says so.
 */
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Chip, SectionHeader, StatusPill } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { RouteDrawing } from '@/features/social/RouteDrawing';
import { bestKnownLocation } from '@/features/safety/incidentContext';
import { haversineM } from '@/features/planner/geo';
import { emergencyNumber } from '@/lib/env';
import { EMERGENCY_SERVICES, formatBytes, loadPack, packAgeDays, packIsStale, PACK_CATEGORIES } from '@/features/planner/offlinePacks';

export default function PackScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const pack = useMemo(() => (id ? loadPack(id) : null), [id]);
  const [category, setCategory] = useState<string>('fuel');
  const [now] = useState(() => Date.now());
  const here = bestKnownLocation();

  const list = useMemo(() => {
    if (!pack) return [];
    const rows = pack.pois.filter((p) => p.category === category).map((p) => ({ p, d: here ? haversineM(here, p) : null }));
    return (here ? rows.sort((a, b) => a.d! - b.d!) : rows.sort((a, b) => b.p.lat - a.p.lat)).slice(0, 40);
  }, [pack, category, here]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="pack-screen">
      <Header title={pack?.meta.name ?? t('planner.packsTitle')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        {!pack ? <AppText variant="body" testID="pack-missing">{t('planner.packMissing')}</AppText> : (
          <>
            <StatusPill testID="pack-offline-badge" tone="info" icon="offline" label={t('planner.offlinePack', { name: pack.meta.name })} />
            <AppText variant="caption" tone="text2">{t('planner.packLine', { size: formatBytes(pack.meta.bytes), count: pack.meta.poiCount, days: packAgeDays(pack.meta, now) })}</AppText>
            {packIsStale(pack.meta, now) && <StatusPill tone="caution" icon="alert" label={t('planner.packStale')} />}
            <RouteDrawing route={pack.route.map((p) => [p.lng, p.lat] as [number, number])} accessibilityLabel={t('planner.packRoute')} />
            <AppText variant="caption" tone="text3">{t('planner.packNote')}</AppText>

            <SectionHeader title={t('planner.emergency')} />
            <Card style={{ gap: space[1] }} testID="pack-emergency">
              {EMERGENCY_SERVICES.map((svc) => {
                const n = emergencyNumber(svc);
                return <AppText key={svc} variant="body" selectable>{`${t(`planner.service.${svc}`)}: ${n.number ?? t('planner.testBuildNoNumber')}${n.isTest ? ` (${t('planner.testNumber')})` : ''}`}</AppText>;
              })}
            </Card>

            <SectionHeader title={t('planner.placesAlong')} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {PACK_CATEGORIES.map((k) => <Chip key={k} testID={`pack-chip-${k}`} label={t(`planner.cat.${k}`)} selected={category === k} onPress={() => setCategory(k)} />)}
            </View>
            {list.length === 0 ? <AppText variant="body" tone="text2" testID="pack-none">{t('planner.noneOfKind')}</AppText> : list.map(({ p, d }) => (
              <Card key={p.id} testID={`pack-place-${p.id}`} style={{ gap: 2 }}>
                <AppText variant="label">{p.name}</AppText>
                <AppText variant="caption" tone="text2">{[d != null ? t('planner.fromYou', { km: (d / 1000).toFixed(1) }) : null, p.phone, p.openingHours].filter(Boolean).join(' · ')}</AppText>
              </Card>
            ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
