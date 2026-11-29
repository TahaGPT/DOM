/** Group rides list in the Rides tab (F4.1): create a ride, resume a draft, see rides you host. F4.2 adds discovery. */
import { useCallback, useState } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, EmptyState, ErrorState, Icon, Skeleton, StatusPill } from '@/design/components';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { listHosted } from './api';
import { useCreateRide } from './createStore';
import { formatWhen } from './editDiff';
import type { EventRecord } from './types';

export function GroupRides() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const uid = useSession((s) => s.userId);
  const [rides, setRides] = useState<EventRecord[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    if (!isSupabaseConfigured() || !uid) return setState('ready');
    setState('loading');
    try {
      setRides(await listHosted());
      setState('ready');
    } catch {
      setState('error');
    }
  }, [uid]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const create = () => {
    if (uid) useCreateRide.getState().open(uid);
    router.push('/event/create/basics');
  };

  const statusTone = (s: EventRecord['status']) => (s === 'live' ? 'ok' : s === 'cancelled' ? 'sos' : s === 'draft' ? 'neutral' : 'info');

  return (
    <FlatList
      data={state === 'ready' ? rides : []}
      keyExtractor={(r) => r.id}
      refreshing={state === 'loading'}
      onRefresh={() => void load()}
      contentContainerStyle={{ padding: space[3], gap: space[3] }}
      ListHeaderComponent={
        <View style={{ gap: space[3] }}>
          <Button testID="create-ride" label={t('events.create.cta')} icon="add" size="lg" fullWidth onPress={create} />
          <AppText variant="caption" tone="text3">{t('events.discoverSoon')}</AppText>
          {state === 'loading' && <Skeleton height={72} />}
          {state === 'error' && <ErrorState message={t('events.listFailed')} onRetry={() => void load()} />}
          {state === 'ready' && rides.length > 0 && <AppText variant="label" tone="text2">{t('events.hosting')}</AppText>}
        </View>
      }
      ListEmptyComponent={state === 'ready' ? <EmptyState icon="convoy" title={t('events.emptyTitle')} body={t('events.emptyBody')} /> : undefined}
      renderItem={({ item }) => (
        <Pressable
          testID={`hosted-${item.id}`}
          accessibilityRole="button"
          accessibilityLabel={`${item.title}, ${formatWhen(item.startsAt)}, ${t(`events.status.${item.status}`)}`}
          onPress={() => {
            if (item.status === 'draft' && uid) {
              useCreateRide.getState().open(uid);
              useCreateRide.getState().set({ ...item, id: item.id, skipRoute: !item.route && !!item.dest });
              router.push('/event/create/basics');
            } else router.push(`/event/manage/${item.id}`);
          }}
        >
          <Card>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <View style={{ flex: 1, gap: space[1] }}>
                <AppText variant="label">{item.title}</AppText>
                <AppText variant="caption" tone="text2">{formatWhen(item.startsAt)}{item.meet ? ` · ${item.meet.label}` : ''}</AppText>
                <View style={{ flexDirection: 'row' }}>
                  <StatusPill tone={statusTone(item.status)} icon={item.status === 'cancelled' ? 'error' : item.status === 'live' ? 'live' : item.status === 'draft' ? 'info' : 'check'} label={t(`events.status.${item.status}`)} />
                </View>
              </View>
              <Icon name="chevron" size={18} color={c.text3} />
            </View>
          </Card>
        </Pressable>
      )}
    />
  );
}
