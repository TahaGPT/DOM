/** Ride page opened from a link (F4.1 preview; RSVP arrives with F4.2). Unlisted rides load through event_by_id. */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, EmptyState, ErrorState, Skeleton } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { getEvent, toDraft } from '@/features/events/api';
import { EventPreview } from '@/features/events/EventPreview';
import type { EventRecord } from '@/features/events/types';
import { Header } from '@/features/shell/Header';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const uid = useSession((s) => s.userId);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');

  const valid = !!id && /^[0-9a-f-]{36}$/i.test(id);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!id || !valid) return;
    let alive = true;
    getEvent(id)
      .then((ev) => {
        if (!alive) return;
        setEvent(ev);
        setState(ev ? 'ready' : 'missing');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, valid, attempt]);
  const shown = valid ? state : 'missing';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-screen">
      <Header title={t('event.title')} showBack />
      {shown === 'loading' && (
        <View style={{ padding: space[4], gap: space[3] }}>
          <Skeleton height={140} />
          <Skeleton height={24} />
        </View>
      )}
      {shown === 'error' && <ErrorState message={t('events.manage.loadFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />}
      {shown === 'missing' && (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState icon="alert" title={t('event.missingTitle')} body={t('event.missingBody')} actionLabel={t('event.goToRides')} onAction={() => router.replace('/(tabs)/rides')} />
        </View>
      )}
      {shown === 'ready' && event && (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
          <EventPreview draft={toDraft(event)} status={event.status} />
          {event.hostId === uid ? (
            <Button testID="event-manage" label={t('events.manage.open')} fullWidth onPress={() => router.push(`/event/manage/${event.id}`)} />
          ) : (
            <AppText variant="caption" tone="text3">{t('events.discoverSoon')}</AppText>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
