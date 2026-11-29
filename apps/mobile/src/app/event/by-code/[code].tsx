/** /r/:code → /event/by-code/:code (F1.6 deep link): looks the ride up by its share code and opens it. */
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { EmptyState, ErrorState, Skeleton } from '@/design/components';
import { getEventByCode } from '@/features/events/api';
import { Header } from '@/features/shell/Header';

export default function EventByCodeScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [fetched, setFetched] = useState<'loading' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const clean = (code ?? '').trim().toUpperCase();
  const valid = /^[A-Z2-9]{6}$/.test(clean);
  const state = valid ? fetched : 'missing';

  useEffect(() => {
    if (!valid) return;
    let alive = true;
    getEventByCode(clean)
      .then((ev) => {
        if (!alive) return;
        if (ev) router.replace(`/event/${ev.id}`);
        else setFetched('missing');
      })
      .catch(() => alive && setFetched('error'));
    return () => {
      alive = false;
    };
  }, [clean, valid, attempt]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-by-code-screen">
      <Header title={t('event.byCodeTitle')} showBack />
      {state === 'loading' && (
        <View style={{ padding: space[4], gap: space[3] }}>
          <Skeleton height={140} />
        </View>
      )}
      {state === 'error' && <ErrorState message={t('events.manage.loadFailed')} onRetry={() => { setFetched('loading'); setAttempt((n) => n + 1); }} />}
      {state === 'missing' && (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState icon="alert" title={t('event.missingTitle')} body={t('event.missingBody')} actionLabel={t('event.goToRides')} onAction={() => router.replace('/(tabs)/rides')} />
        </View>
      )}
    </SafeAreaView>
  );
}
