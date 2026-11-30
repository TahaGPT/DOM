/**
 * Convoy (F4.4): everyone sharing, as a list in words (role, distance from me, how old the position is) with the same
 * riders on a map. Only riders who share can see it: you receive positions only while you send yours.
 */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { haversineMeters } from '@dom/engine/geo';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, EmptyState, ErrorState, Skeleton, StatusPill, useToast } from '@/design/components';
import { convoy } from '@/features/convoy';
import { useCurrentLocation } from '@/sim/sensors';
import { useSession } from '@/features/auth/session';
import { isSharing, useConvoy } from '@/features/convoy/convoyStore';
import { ConvoyJoin } from '@/features/convoy/ConvoyJoin';
import { ConvoyMap, type MapRider } from '@/features/convoy/ConvoyMap';
import { isStale, positionAgeMs } from '@/features/convoy/subscriber';
import { getEvent } from '@/features/events/api';
import { fetchLobby, type LobbyRider } from '@/features/events/lobby';
import { roleBadge } from '@/features/events/LobbyView';
import { formatKm } from '@/features/events/routing';
import type { EventRecord } from '@/features/events/types';
import { Header } from '@/features/shell/Header';

const REFRESH_MS = 15_000;

export default function ConvoyScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const uid = useSession((s) => s.userId);
  const toast = useToast();
  const sharing = useConvoy((s) => isSharing(s) && s.eventId === id);
  const sharers = useConvoy((s) => s.sharers);
  const positions = useConvoy((s) => s.riders);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [riders, setRiders] = useState<LobbyRider[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'missing'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const mine = useCurrentLocation();
  const valid = !!id && /^[0-9a-f-]{36}$/i.test(id);

  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 1_000);
    const refresh = setInterval(() => setAttempt((n) => n + 1), REFRESH_MS);
    return () => {
      clearInterval(clock);
      clearInterval(refresh);
    };
  }, []);

  useEffect(() => {
    if (!id || !valid) return;
    let alive = true;
    Promise.all([getEvent(id), fetchLobby(id)])
      .then(([ev, list]) => {
        if (!alive) return;
        if (!ev) return setState('missing');
        setEvent(ev);
        setRiders(list);
        setState('ready');
      })
      .catch(() => alive && setState((s) => (s === 'ready' ? s : 'error')));
    return () => {
      alive = false;
    };
  }, [id, valid, attempt]);

  const me = mine.latest;
  const name = (r: LobbyRider) => r.displayName ?? t('events.manage.rider');
  const others = riders.filter((r) => r.userId !== uid);
  const ageText = (ms: number) => (ms < 60_000 ? t('convoy.ageSeconds', { n: Math.round(ms / 1000) }) : t('convoy.ageMinutes', { n: Math.round(ms / 60_000) }));

  const mapRiders: MapRider[] = [
    ...(me ? [{ id: 'me', lat: me.lat, lng: me.lng, label: t('events.lobby.you'), me: true, stale: false }] : []),
    ...others.flatMap((r) => {
      const p = positions[r.userId];
      const badge = roleBadge(r.role);
      return p ? [{ id: r.userId, lat: p.lat, lng: p.lng, label: badge ? `${badge} ${name(r)}` : name(r), me: false, stale: isStale(p, now) }] : [];
    }),
  ];

  const shown = valid ? state : 'missing';
  const checkedIn = riders.filter((r) => r.checkedInAt).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="convoy-screen">
      <Header title={t('convoy.title')} showBack />
      {shown === 'loading' && <View style={{ padding: space[4], gap: space[3] }}><Skeleton height={200} /></View>}
      {shown === 'error' && <ErrorState message={t('events.manage.loadFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />}
      {shown === 'missing' && <EmptyState icon="alert" title={t('event.missingTitle')} body={t('event.missingBody')} actionLabel={t('event.goToRides')} onAction={() => router.replace('/(tabs)/rides')} />}
      {shown === 'ready' && event && (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}>
          <AppText variant="h2" accessibilityRole="header">{event.title}</AppText>
          {event.status !== 'live' ? (
            <AppText variant="body" tone="text2" testID="convoy-not-live">{t(event.status === 'published' ? 'convoy.notStarted' : 'convoy.rideOver')}</AppText>
          ) : (
            <ConvoyJoin eventId={event.id} rideTitle={event.title} checkedIn={checkedIn} onConvoyScreen />
          )}
          {sharing && (
            <>
              {mine.status === 'permission-denied' && <StatusPill tone="sos" icon="error" label={t('convoy.locationOff')} />}
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Button testID="ping-regroup" label={t('convoy.ping.sendRegroup')} variant="secondary" onPress={() => toast.show({ message: t(convoy.sendPing('regroup') ? 'convoy.ping.sentRegroup' : 'convoy.ping.notSent'), tone: 'info' })} />
                <Button testID="ping-pulling-over" label={t('convoy.ping.sendPullingOver')} variant="secondary" onPress={() => toast.show({ message: t(convoy.sendPing('pulling_over') ? 'convoy.ping.sentPullingOver' : 'convoy.ping.notSent'), tone: 'info' })} />
              </View>
              <ConvoyMap riders={mapRiders} fallbackCenter={event.meet ?? { lat: 33.6844, lng: 73.0479 }} />
              <View style={{ gap: space[2] }} testID="convoy-list">
                <AppText variant="label" tone="text2" accessibilityLiveRegion="polite">{t('convoy.sharingCount', { n: sharers.length })}</AppText>
                {others.length === 0 && <AppText variant="body" tone="text2">{t('convoy.alone')}</AppText>}
                {others.map((r) => {
                  const p = positions[r.userId];
                  const isOn = sharers.includes(r.userId);
                  const badge = roleBadge(r.role);
                  const detail = !isOn
                    ? t('convoy.rider.notSharing')
                    : !p
                      ? t('convoy.rider.waiting')
                      : [
                          me ? t('convoy.rider.distance', { distance: formatKm(haversineMeters(me, p)) }) : null,
                          isStale(p, now) ? t('convoy.rider.lastSeen', { age: ageText(positionAgeMs(p, now)) }) : t('convoy.rider.updated', { age: ageText(positionAgeMs(p, now)) }),
                          p.battery !== null ? t('convoy.rider.battery', { n: p.battery }) : null,
                        ].filter(Boolean).join(' · ');
                  return (
                    <Card key={r.userId} testID={`convoy-rider-${r.userId}`}>
                      <View style={{ gap: space[1] }}>
                        <AppText variant="label">{badge ? `${badge} · ${name(r)}` : name(r)}</AppText>
                        <AppText variant="caption" tone={isOn && p && isStale(p, now) ? 'cautionInk' : 'text2'}>{detail}</AppText>
                      </View>
                    </Card>
                  );
                })}
              </View>
            </>
          )}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
