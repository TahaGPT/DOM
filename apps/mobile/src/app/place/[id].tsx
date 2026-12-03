/** Place detail (F5.2): hours, phone, address, where the data came from. Call and Navigate stay one tap away. */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Divider, EmptyState, ErrorState, Skeleton } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { fetchPlace } from '@/features/places/api';
import { PlaceCard } from '@/features/places/PlaceCard';
import type { Place } from '@/features/places/types';
import { GlassScreen } from '@/design/glass';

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
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="place-screen">
      <Header title={t('places.detail.title')} showBack />
      {shown === 'loading' && <View style={{ padding: space[4] }}><Skeleton height={180} /></View>}
      {shown === 'error' && <ErrorState message={t('places.loadFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />}
      {shown === 'missing' && (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState icon="alert" title={t('places.detail.missing')} actionLabel={t('places.detail.back')} onAction={() => router.replace('/(tabs)/nearby')} />
        </View>
      )}
      {shown === 'ready' && place && (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[10] }}>
          <PlaceCard place={place} index={0} onChanged={() => setAttempt((n) => n + 1)} />
          <Card style={{ gap: space[3] }}>
            <View style={{ gap: space[1] }}>
              <AppText variant="label">{t('places.detail.hours')}</AppText>
              <AppText variant="body" tone="text2" testID="place-hours">{place.openingHours ?? t('places.status.unknown')}</AppText>
            </View>
            <Divider />
            <View style={{ gap: space[1] }}>
              <AppText variant="label">{t('places.detail.address')}</AppText>
              <AppText variant="body" tone="text2">{place.address ?? t('places.detail.unknownAddress')}</AppText>
            </View>
            {place.phone ? (
              <>
                <Divider />
                <View style={{ gap: space[1] }}>
                  <AppText variant="label">{t('places.detail.phone')}</AppText>
                  <AppText variant="body" tone="text2" selectable>{place.phone}</AppText>
                </View>
              </>
            ) : null}
          </Card>
          <AppText variant="caption" tone="text3" align="center">{t('places.attribution')}</AppText>
        </ScrollView>
      )}
    </GlassScreen>
  );
}
