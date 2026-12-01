/** Place detail (F5.2): hours, phone, address, where the data came from. Call and Navigate stay one tap away. */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, EmptyState, ErrorState, Skeleton } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { fetchPlace } from '@/features/places/api';
import { PlaceCard } from '@/features/places/PlaceCard';
import type { Place } from '@/features/places/types';

export default function PlaceDetail() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [place, setPlace] = useState<Place | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const valid = !!id && /^[0-9a-f-]{36}$/i.test(id);

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    fetchPlace(id!)
      .then((p) => alive && (p ? (setPlace(p), setState('ready')) : setState('missing')))
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, valid, attempt]);

  const shown = valid ? state : 'missing';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="place-screen">
      <Header title={t('places.detail.title')} showBack />
      {shown === 'loading' && <View style={{ padding: space[4] }}><Skeleton height={180} /></View>}
      {shown === 'error' && <ErrorState message={t('places.loadFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />}
      {shown === 'missing' && (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState icon="alert" title={t('places.detail.missing')} actionLabel={t('places.detail.back')} onAction={() => router.replace('/(tabs)/nearby')} />
        </View>
      )}
      {shown === 'ready' && place && (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
          <PlaceCard place={place} onChanged={() => setAttempt((n) => n + 1)} />
          <View style={{ gap: space[1] }}>
            <AppText variant="label">{t('places.detail.hours')}</AppText>
            <AppText variant="body" tone="text2" testID="place-hours">{place.openingHours ?? t('places.status.unknown')}</AppText>
          </View>
          <View style={{ gap: space[1] }}>
            <AppText variant="label">{t('places.detail.address')}</AppText>
            <AppText variant="body" tone="text2">{place.address ?? t('places.detail.unknownAddress')}</AppText>
          </View>
          {place.phone && (
            <View style={{ gap: space[1] }}>
              <AppText variant="label">{t('places.detail.phone')}</AppText>
              <AppText variant="body" tone="text2" selectable>{place.phone}</AppText>
            </View>
          )}
          <AppText variant="caption" tone="text3">{t('places.attribution')}</AppText>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
