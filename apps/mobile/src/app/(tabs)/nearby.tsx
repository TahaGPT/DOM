/**
 * Nearby (F5.2): petrol, mechanic, tyre, EV charger, hospital. The list is the default view (it reads best with a
 * screen reader); the map is a toggle. Every state has a way forward - no dead ends.
 */
import { useMemo, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Chip, EmptyState, SegmentedControl, Skeleton, StatusPill, SwitchRow } from '@/design/components';
import { emergencyNumber } from '@/lib/env';
import { Header } from '@/features/shell/Header';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { PlaceCard } from '@/features/places/PlaceCard';
import { PlacesMap } from '@/features/places/PlacesMap';
import { placeStatus } from '@/features/places/status';
import { savedAgo } from '@/features/places/cache';
import { PLACE_CATEGORIES, RADII_KM, type PlaceCategory, type RadiusKm } from '@/features/places/types';
import { usePlacesNearby } from '@/features/places/usePlacesNearby';

const isCategory = (v: unknown): v is PlaceCategory => typeof v === 'string' && (PLACE_CATEGORIES as string[]).includes(v);

export default function NearbyTab() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const params = useLocalSearchParams<{ category?: string }>();
  const bike = useActiveBike();
  const [category, setCategory] = useState<PlaceCategory>(isCategory(params.category) ? params.category : bike?.fuelType === 'ev' ? 'ev' : 'fuel');
  const [radius, setRadius] = useState<RadiusKm>(10);
  const [hideClosed, setHideClosed] = useState(false);
  const [view, setView] = useState<'list' | 'map'>('list');
  const { places, status, savedAt, packName, origin, retry } = usePlacesNearby(category, radius);

  // deep link /nearby?category=tyre changes the chip while the tab is already mounted
  const [lastParam, setLastParam] = useState(params.category);
  if (params.category !== lastParam) {
    setLastParam(params.category);
    if (isCategory(params.category)) setCategory(params.category);
  }

  const order = useMemo<PlaceCategory[]>(() => (bike?.fuelType === 'ev' ? ['ev', 'mechanic', 'tyre', 'fuel', 'hospital'] : PLACE_CATEGORIES), [bike?.fuelType]);
  const shown = useMemo(() => (hideClosed ? places.filter((p) => placeStatus(p).open !== false) : places), [places, hideClosed]);
  const emergency = emergencyNumber('rescue').number;
  const nextRadius = RADII_KM.find((r) => r > radius);
  const what = t(`places.names.${category}`);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="nearby-screen">
      <Header title={t('places.title')} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }}>
        <AppText variant="caption" tone="text2" testID="nearby-location">
          {origin ? t('places.locationLine', { acc: Math.round(origin.acc) }) : t('places.searching')}
        </AppText>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }} accessibilityRole="tablist">
          {order.map((cat) => (
            <Chip key={cat} testID={`chip-${cat}`} label={t(`places.chips.${cat}`)} icon={cat} selected={category === cat} onPress={() => setCategory(cat)} />
          ))}
        </View>

        <AppText variant="label" tone="text2">{t('places.radius')}</AppText>
        <SegmentedControl<string>
          testID="radius"
          accessibilityLabel={t('places.radius')}
          value={String(radius)}
          onChange={(v) => setRadius(Number(v) as RadiusKm)}
          options={RADII_KM.map((r) => ({ value: String(r), label: t('places.radiusOption', { n: r }) }))}
        />
        <SwitchRow testID="hide-closed" label={t('places.openNow')} value={hideClosed} onChange={setHideClosed} />
        <SegmentedControl<'list' | 'map'>
          testID="view-toggle"
          accessibilityLabel={t('places.view')}
          value={view}
          onChange={setView}
          options={[{ value: 'list', label: t('places.list') }, { value: 'map', label: t('places.map') }]}
        />

        {status === 'offline' && savedAt && <StatusPill testID="offline-banner" tone="caution" icon="offline" label={packName ? t('places.offlinePackBanner', { name: packName, ago: savedAgo(savedAt) }) : t('places.offlineBanner', { ago: savedAgo(savedAt) })} />}

        {status === 'no-location' && (
          <EmptyState icon="location" title={t('places.noLocationTitle')} body={t('places.noLocationBody')} actionLabel={t('places.openSettings')} onAction={() => void Linking.openSettings().catch(() => {})} />
        )}
        {status === 'loading' && (
          <View style={{ gap: space[3] }} testID="places-loading">
            <Skeleton height={150} />
            <Skeleton height={150} />
          </View>
        )}
        {status === 'error' && <EmptyState icon="alert" title={t('places.loadFailed')} actionLabel={t('places.retry')} onAction={retry} />}

        {(status === 'ready' || status === 'offline') && shown.length === 0 && (
          <View style={{ gap: space[2] }} testID="places-empty">
            <EmptyState icon={category} title={t('places.emptyTitle', { what: what.toLowerCase(), km: radius })} body={t('places.emptyBody')} />
            <Button testID="add-spot-empty" label={t('places.knowAPlace')} variant="ghost" icon="add" fullWidth onPress={() => router.push(`/place/add?category=${category}`)} />
            {nextRadius && <Button testID="widen" label={t('places.widen', { km: nextRadius })} variant="secondary" fullWidth onPress={() => setRadius(nextRadius)} />}
            {emergency && <AppText variant="caption" tone="text2" align="center">{t('places.safety', { number: emergency })}</AppText>}
          </View>
        )}

        {(status === 'ready' || status === 'offline') && shown.length > 0 && origin && (
          view === 'map' ? (
            <PlacesMap places={shown} origin={origin} />
          ) : (
            <View style={{ gap: space[3] }} accessibilityRole="list" testID="places-list">
              {shown.map((p, i) => (
                <PlaceCard key={p.id} place={p} index={i} onChanged={retry} />
              ))}
            </View>
          )
        )}
        {(status === 'ready' || status === 'offline') && shown.length > 0 && view === 'map' && (
          <View style={{ gap: space[3] }}>
            {shown.map((p, i) => (
              <PlaceCard key={p.id} place={p} index={i} onChanged={retry} />
            ))}
          </View>
        )}

        <Button testID="add-spot" label={t('places.addSpot')} variant="secondary" icon="add" fullWidth onPress={() => router.push(`/place/add?category=${category}`)} />
        <AppText variant="caption" tone="text3" testID="attribution">{t('places.attribution')}</AppText>
      </ScrollView>
    </SafeAreaView>
  );
}
