/**
 * Nearby (F5.2): Strava-clean Map / List explorer for fuel, mechanics, tyre shops, EV chargers, and hospitals.
 * Compact animated List|Map underline bar, floating category chips, single-row radius + Open Now toggle,
 * and clean numbered cards with zero wasted vertical chrome.
 */
import { useMemo, useState } from 'react';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Chip,
  EmptyState,
  SegmentedControl,
  Skeleton,
  StatusPill,
  SubTabBar,
} from '@/design/components';
import { emergencyNumber } from '@/lib/env';
import { Header } from '@/features/shell/Header';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { PlaceCard } from '@/features/places/PlaceCard';
import { PlacesMap } from '@/features/places/PlacesMap';
import { placeStatus } from '@/features/places/status';
import { savedAgo } from '@/features/places/cache';
import { PLACE_CATEGORIES, RADII_KM, type PlaceCategory, type RadiusKm } from '@/features/places/types';
import { usePlacesNearby } from '@/features/places/usePlacesNearby';
import { GlassScreen } from '@/design/glass';

const isCategory = (v: unknown): v is PlaceCategory => typeof v === 'string' && (PLACE_CATEGORIES as string[]).includes(v);

export default function NearbyTab() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const params = useLocalSearchParams<{ category?: string }>();
  const bike = useActiveBike();
  const [category, setCategory] = useState<PlaceCategory>(
    isCategory(params.category) ? params.category : bike?.fuelType === 'ev' ? 'ev' : 'fuel',
  );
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

  const order = useMemo<PlaceCategory[]>(
    () => (bike?.fuelType === 'ev' ? ['ev', 'mechanic', 'tyre', 'fuel', 'hospital'] : PLACE_CATEGORIES),
    [bike?.fuelType],
  );
  const shown = useMemo(() => (hideClosed ? places.filter((p) => placeStatus(p).open !== false) : places), [places, hideClosed]);
  const emergency = emergencyNumber('rescue').number;
  const nextRadius = RADII_KM.find((r) => r > radius);
  const what = t(`places.names.${category}`);

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="nearby-screen">
      <Header title={t('places.title')} />

      {/* Strava-style animated List | Map underline switcher */}
      <SubTabBar<'list' | 'map'>
        testID="view-toggle"
        value={view}
        onChange={setView}
        options={[
          { value: 'list', icon: 'route', label: t('places.list') },
          { value: 'map', icon: 'location', label: t('places.map') },
        ]}
      />

      {/* Compact open-canvas filters (categories + single-row radius & Open now) */}
      <View style={{ paddingTop: space[3], paddingBottom: space[2], gap: space[2] }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: space[4], paddingEnd: space[8], gap: space[2] }}
        >
          {order.map((cat) => (
            <Chip
              key={cat}
              testID={`chip-${cat}`}
              label={t(`places.chips.${cat}`)}
              icon={cat}
              selected={category === cat}
              onPress={() => setCategory(cat)}
            />
          ))}
        </ScrollView>

        <View style={[styles.controlRow, { paddingHorizontal: space[4], gap: space[2] }]}>
          <View style={styles.flex}>
            <SegmentedControl<string>
              testID="radius"
              accessibilityLabel={t('places.radius')}
              value={String(radius)}
              onChange={(v) => setRadius(Number(v) as RadiusKm)}
              options={RADII_KM.map((r) => ({ value: String(r), label: t('places.radiusOption', { n: r }) }))}
            />
          </View>
          <Chip
            testID="hide-closed"
            label={t('places.openNow')}
            icon={hideClosed ? 'check' : undefined}
            selected={hideClosed}
            onPress={() => setHideClosed((v) => !v)}
          />
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: space[4], paddingTop: space[1], gap: space[3], paddingBottom: space[12] }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.metaRow}>
          <View style={[styles.gpsDot, { backgroundColor: origin ? c.ok : c.caution }]} />
          <AppText variant="caption" tone="text2" testID="nearby-location" style={styles.flex}>
            {origin ? t('places.locationLine', { acc: Math.round(origin.acc) }) : t('places.searching')}
          </AppText>
          {(status === 'ready' || status === 'offline') && shown.length > 0 ? (
            <AppText variant="caption" tone="text3" style={styles.tabular}>
              {String(shown.length)}
            </AppText>
          ) : null}
        </View>

        {status === 'offline' && savedAt ? (
          <StatusPill
            testID="offline-banner"
            tone="caution"
            icon="offline"
            label={
              packName
                ? t('places.offlinePackBanner', { name: packName, ago: savedAgo(savedAt) })
                : t('places.offlineBanner', { ago: savedAgo(savedAt) })
            }
          />
        ) : null}

        {status === 'no-location' ? (
          <EmptyState
            icon="location"
            title={t('places.noLocationTitle')}
            body={t('places.noLocationBody')}
            actionLabel={t('places.openSettings')}
            onAction={() => void Linking.openSettings().catch(() => {})}
          />
        ) : null}

        {status === 'loading' ? (
          <View style={{ gap: space[3] }} testID="places-loading">
            <Skeleton height={150} />
            <Skeleton height={150} />
          </View>
        ) : null}

        {status === 'error' ? (
          <EmptyState icon="alert" title={t('places.loadFailed')} actionLabel={t('places.retry')} onAction={retry} />
        ) : null}

        {(status === 'ready' || status === 'offline') && shown.length === 0 ? (
          <View style={{ gap: space[2] }} testID="places-empty">
            <EmptyState icon={category} title={t('places.emptyTitle', { what: what.toLowerCase(), km: radius })} />
            {nextRadius ? (
              <Button
                testID="widen"
                label={t('places.widen', { km: nextRadius })}
                variant="secondary"
                pill
                fullWidth
                onPress={() => setRadius(nextRadius)}
              />
            ) : null}
            <Button
              testID="add-spot-empty"
              label={t('places.knowAPlace')}
              variant="ghost"
              icon="add"
              pill
              fullWidth
              onPress={() => router.push(`/place/add?category=${category}`)}
            />
            {emergency ? (
              <AppText variant="caption" tone="text2" align="center">
                {t('places.safety', { number: emergency })}
              </AppText>
            ) : null}
          </View>
        ) : null}

        {(status === 'ready' || status === 'offline') && shown.length > 0 && origin ? (
          view === 'map' ? (
            <PlacesMap places={shown} origin={origin} height={380} />
          ) : (
            <View style={{ gap: space[3] }} accessibilityRole="list" testID="places-list">
              {shown.map((p, i) => (
                <PlaceCard key={p.id} place={p} index={i} onChanged={retry} />
              ))}
            </View>
          )
        ) : null}

        {(status === 'ready' || status === 'offline') && shown.length > 0 && view === 'map' ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: space[3], paddingEnd: space[4] }}
          >
            {shown.map((p, i) => (
              <View key={p.id} style={styles.mapCardItem}>
                <PlaceCard place={p} index={i} onChanged={retry} />
              </View>
            ))}
          </ScrollView>
        ) : null}

        <Button
          testID="add-spot"
          label={t('places.addSpot')}
          variant="secondary"
          icon="add"
          pill
          fullWidth
          onPress={() => router.push(`/place/add?category=${category}`)}
        />
        <AppText variant="caption" tone="text3" align="center" testID="attribution">
          {t('places.attribution')}
        </AppText>
      </ScrollView>
    </GlassScreen>
  );
}

const styles = StyleSheet.create({
  controlRow: { flexDirection: 'row', alignItems: 'center' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  gpsDot: { width: 7, height: 7, borderRadius: 4 },
  mapCardItem: { width: 308 },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
