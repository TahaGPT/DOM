/**
 * Group rides in the Rides tab (F4.1 + F4.2): Discover (filters as chips with a visible count, search, join by code)
 * and My rides (Hosting · Going · Past, plus your drafts).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, blockedBy, EmptyState, ErrorState, Icon, SegmentedControl, Skeleton, StatusPill, TextField } from '@/design/components';
import { isSupabaseConfigured } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { bestKnownLocation } from '@/features/safety/incidentContext';
import { fetchBikes } from '@/features/garage/api';
import { listHosted } from './api';
import { useCreateRide } from './createStore';
import { classesForCc, discover, groupMyRides, myRides, type DiscoverItem, type MyRide } from './discover';
import { formatWhen } from './editDiff';
import { formatKm } from './routing';
import type { EventRecord, Pace } from './types';

type View_ = 'discover' | 'mine';
const PACES: (Pace | null)[] = [null, 'chill', 'steady', 'spirited'];

export function GroupRides() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const uid = useSession((s) => s.userId);
  const [view, setView] = useState<View_>('discover');

  const create = () => {
    if (uid) useCreateRide.getState().open(uid);
    router.push('/event/create/basics');
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: space[3], paddingTop: space[3], gap: space[3] }}>
        <Button testID="create-ride" label={t('events.create.cta')} icon="add" size="lg" fullWidth onPress={create} />
        <SegmentedControl<View_>
          testID="group-view"
          accessibilityLabel={t('events.groupRides')}
          value={view}
          onChange={setView}
          options={[
            { value: 'discover', label: t('events.discover.title') },
            { value: 'mine', label: t('events.mine.title') },
          ]}
        />
      </View>
      {view === 'discover' ? <Discover /> : <Mine />}
    </View>
  );
}

function RideCard({ e, right, testID }: { e: EventRecord; right?: string; testID: string }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={`${e.title}, ${formatWhen(e.startsAt)}${e.meet ? `, ${e.meet.label}` : ''}${right ? `, ${right}` : ''}`} onPress={() => router.push(`/event/${e.id}`)}>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <View style={{ flex: 1, gap: space[1] }}>
            <AppText variant="label">{e.title}</AppText>
            <AppText variant="caption" tone="text2">
              {formatWhen(e.startsAt)}
              {e.meet ? ` · ${e.meet.label}` : ''}
            </AppText>
            <AppText variant="caption" tone="text3">
              {[t(`events.pace.${e.pace}`), e.route ? formatKm(e.route.distanceM) : null, right].filter(Boolean).join(' · ')}
            </AppText>
          </View>
          <Icon name="chevron" size={18} color={c.text3} />
        </View>
      </Card>
    </Pressable>
  );
}

function Discover() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const uid = useSession((s) => s.userId);
  const [weekend, setWeekend] = useState(false);
  const [nearMe, setNearMe] = useState(true);
  const [myBike, setMyBike] = useState(false);
  const [pace, setPace] = useState<Pace | null>(null);
  const [query, setQuery] = useState('');
  const [code, setCode] = useState('');
  const [cc, setCc] = useState<number | null>(null);
  const [items, setItems] = useState<DiscoverItem[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [here] = useState(() => bestKnownLocation());

  useEffect(() => {
    if (!uid || !isSupabaseConfigured()) return;
    fetchBikes()
      .then((b) => setCc((b.find((x) => x.isPrimary) ?? b[0])?.engineCc ?? null))
      .catch(() => {});
  }, [uid]);

  const filters = useMemo(
    () => ({ near: nearMe ? here : null, radiusKm: 100, thisWeekend: weekend, pace, bikeClasses: myBike ? classesForCc(cc) : null, query }),
    [nearMe, here, weekend, pace, myBike, cc, query],
  );

  useEffect(() => {
    if (!uid || !isSupabaseConfigured()) return;
    let alive = true;
    const timer = setTimeout(() => {
      discover(filters)
        .then((r) => {
          if (!alive) return;
          setItems(r);
          setState('ready');
        })
        .catch(() => alive && setState('error'));
    }, 300);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [filters, uid, attempt]);

  const cleanCode = code.trim().toUpperCase();
  const codeValid = /^[A-Z2-9]{6}$/.test(cleanCode);
  const nextPace = () => setPace(PACES[(PACES.indexOf(pace) + 1) % PACES.length] ?? null);

  return (
    <FlatList
      data={state === 'ready' ? items : []}
      keyExtractor={(r) => r.event.id}
      contentContainerStyle={{ padding: space[3], gap: space[3] }}
      keyboardShouldPersistTaps="handled"
      ListHeaderComponent={
        <View style={{ gap: space[3] }}>
          <View style={{ flexDirection: 'row', gap: space[2], alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <TextField testID="join-code" label={t('events.discover.codeLabel')} value={code} onChangeText={(v) => setCode(v.toUpperCase())} maxLength={6} autoCapitalize="characters" autoCorrect={false} />
            </View>
            <View style={{ paddingBottom: space[5] }}>
              <Button testID="join-code-go" label={t('events.discover.open')} variant="secondary" onPress={() => router.push(`/event/by-code/${cleanCode}`)} {...blockedBy(codeValid ? null : t('events.discover.codeHelp'))} />
            </View>
          </View>
          <TextField testID="discover-search" label={t('events.discover.search')} value={query} onChangeText={setQuery} autoCorrect={false} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            <Chip testID="f-weekend" label={t('events.discover.weekend')} selected={weekend} onPress={() => setWeekend((v) => !v)} />
            <Chip testID="f-near" label={t('events.discover.near')} selected={nearMe && !!here} onPress={() => setNearMe((v) => !v)} />
            <Chip testID="f-bike" label={t('events.discover.myBike')} selected={myBike} onPress={() => setMyBike((v) => !v)} />
            <Chip testID="f-pace" label={pace ? t(`events.pace.${pace}`) : t('events.discover.anyPace')} selected={pace !== null} onPress={nextPace} />
          </View>
          {nearMe && !here && <AppText variant="caption" tone="text3">{t('events.discover.noLocation')}</AppText>}
          {state === 'loading' && <Skeleton height={72} />}
          {state === 'error' && <ErrorState message={t('events.listFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />}
          {state === 'ready' && (
            <AppText variant="label" tone="text2" accessibilityLiveRegion="polite" testID="discover-count">
              {t('events.discover.count', { count: items.length })}
            </AppText>
          )}
        </View>
      }
      ListEmptyComponent={state === 'ready' ? <EmptyState icon="convoy" title={t('events.discover.emptyTitle')} body={t('events.discover.emptyBody')} /> : undefined}
      renderItem={({ item }) => (
        <RideCard
          testID={`discover-${item.event.id}`}
          e={item.event}
          right={[t('events.discover.going', { count: item.going }), item.distanceM !== null ? t('events.discover.away', { km: Math.round(item.distanceM / 1000) }) : null].filter(Boolean).join(' · ')}
        />
      )}
    />
  );
}

function Mine() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const uid = useSession((s) => s.userId);
  const [rides, setRides] = useState<MyRide[]>([]);
  const [drafts, setDrafts] = useState<EventRecord[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);

  useFocusEffect(
    useCallback(() => {
      if (!uid || !isSupabaseConfigured() || attempt < 0) return; // attempt: bumped by "Try again" to reload
      let alive = true;
      Promise.all([myRides(), listHosted()])
        .then(([r, hosted]) => {
          if (!alive) return;
          setRides(r);
          setDrafts(hosted.filter((h) => h.status === 'draft'));
          setState('ready');
        })
        .catch(() => alive && setState('error'));
      return () => {
        alive = false;
      };
    }, [uid, attempt]),
  );

  const g = groupMyRides(rides);
  const section = (key: string, list: MyRide[]) =>
    list.length === 0 ? null : (
      <View style={{ gap: space[2] }} key={key}>
        <AppText variant="label" tone="text2">{t(`events.mine.${key}`)}</AppText>
        {list.map((r) => (
          <RideCard key={r.event.id} testID={`mine-${r.event.id}`} e={r.event} right={r.myRole === 'lead' ? t('events.discover.going', { count: r.going }) : t(`events.rsvp.${r.myStatus}`)} />
        ))}
      </View>
    );

  if (state === 'loading') return <View style={{ padding: space[3] }}><Skeleton height={72} /></View>;
  if (state === 'error') return <ErrorState message={t('events.listFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />;
  const empty = rides.length === 0 && drafts.length === 0;
  return (
    <ScrollView contentContainerStyle={{ padding: space[3], gap: space[4] }}>
      {empty ? (
          <EmptyState icon="convoy" title={t('events.emptyTitle')} body={t('events.emptyBody')} />
        ) : (
          <View style={{ gap: space[4] }} testID="my-rides">
            {drafts.length > 0 && (
              <View style={{ gap: space[2] }}>
                <AppText variant="label" tone="text2">{t('events.mine.drafts')}</AppText>
                {drafts.map((d) => (
                  <Pressable
                    key={d.id}
                    testID={`draft-${d.id}`}
                    accessibilityRole="button"
                    onPress={() => {
                      if (!uid) return;
                      useCreateRide.getState().open(uid);
                      useCreateRide.getState().set({ ...d, id: d.id, skipRoute: !d.route && !!d.dest });
                      router.push('/event/create/basics');
                    }}
                  >
                    <Card>
                      <AppText variant="label">{d.title}</AppText>
                      <View style={{ flexDirection: 'row' }}>
                        <StatusPill tone="neutral" icon="info" label={t('events.status.draft')} />
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </View>
            )}
            {section('hosting', g.hosting)}
            {section('going', g.going)}
            {section('past', g.past)}
          </View>
        )}
    </ScrollView>
  );
}
