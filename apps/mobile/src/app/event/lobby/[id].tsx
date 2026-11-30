/**
 * Ride-day lobby (F4.3). Riders check in automatically at the meeting point (or by scanning the host's QR); the host
 * sees who's missing, gives Lead/Sweep, shows the QR and starts the ride. The list refreshes every 10 s while open.
 */
import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Dialog, EmptyState, ErrorState, Skeleton, StatusPill, useToast, blockedBy } from '@/design/components';
import { haptic } from '@/design/haptics';
import { useSession } from '@/features/auth/session';
import { ConvoyJoin } from '@/features/convoy/ConvoyJoin';
import { getEvent } from '@/features/events/api';
import { CheckinQr } from '@/features/events/CheckinQr';
import { formatWhen } from '@/features/events/editDiff';
import { useGeofenceCheckIn } from '@/features/events/geofence';
import {
  canStartNow, checkIn, classifyLobbyError, estimateEtaMin, fetchLobby, lobbyOpen, notHereNames, removeRider, setOnTheWay, setRideRole, startRide,
  type CheckInProof, type LobbyRider,
} from '@/features/events/lobby';
import { LobbyView, type RiderAction } from '@/features/events/LobbyView';
import { QrScanner } from '@/features/events/QrScanner';
import { checkScan } from '@/features/events/qr';
import { formatKm } from '@/features/events/routing';
import type { EventRecord } from '@/features/events/types';
import { Header } from '@/features/shell/Header';

const POLL_MS = 10_000;
const ETA_CHOICES = [5, 10, 20, 30];

export default function RideLobby() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const uid = useSession((s) => s.userId);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [riders, setRiders] = useState<LobbyRider[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'missing'>('loading');
  const [stale, setStale] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [attempt, setAttempt] = useState(0);
  const [showQr, setShowQr] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [confirmStart, setConfirmStart] = useState(false);
  const [toRemove, setToRemove] = useState<LobbyRider | null>(null);
  const [starting, setStarting] = useState(false);
  const valid = !!id && /^[0-9a-f-]{36}$/i.test(id);

  const refresh = useCallback(() => setAttempt((n) => n + 1), []);

  useFocusEffect(
    useCallback(() => {
      const timer = setInterval(refresh, POLL_MS);
      return () => clearInterval(timer);
    }, [refresh]),
  );

  useEffect(() => {
    if (!id || !valid) return;
    let alive = true;
    Promise.all([getEvent(id), fetchLobby(id)])
      .then(([ev, list]) => {
        if (!alive) return;
        if (!ev) return setState('missing');
        setEvent(ev);
        setRiders(list);
        setNow(Date.now());
        setStale(false);
        setState('ready');
      })
      .catch(() => {
        if (!alive) return;
        // keep showing the last list, and say it may be old
        setStale(true);
        setState((s) => (s === 'ready' ? s : 'error'));
      });
    return () => {
      alive = false;
    };
  }, [id, valid, attempt]);

  const me = riders.find((r) => r.userId === uid) ?? null;
  const isHost = !!event && event.hostId === uid;
  const open = !!event && lobbyOpen(event, now);
  const meet = event?.meet ?? null;

  const fail = useCallback((e: unknown) => toast.show({ message: t(`events.lobbyErrors.${classifyLobbyError(e)}`), tone: 'error' }), [toast, t]);

  const arrive = useCallback(
    async (proof: CheckInProof) => {
      if (!id) return;
      await checkIn(id, proof);
      haptic.success();
      toast.show({ message: t('events.lobby.checkedInAt', { place: meet?.label ?? '' }), tone: 'success' });
      setScanning(false);
      refresh();
    },
    [id, meet?.label, toast, t, refresh],
  );

  const watching = open && !!me && !me.checkedInAt;
  const geo = useGeofenceCheckIn({
    watching,
    armed: watching,
    meet,
    onEnter: (pos) => arrive({ method: 'geofence', lat: pos.lat, lng: pos.lng }),
  });

  const onScan = (text: string) => {
    if (!id) return;
    const verdict = checkScan(text, id);
    if (verdict !== 'send') return toast.show({ message: t(`events.lobbyErrors.${verdict}`), tone: 'error' });
    void arrive({ method: 'qr', token: text.trim() }).catch(fail);
  };

  const run = (p: Promise<unknown>) => void p.then(refresh).catch(fail);

  const onAction = (r: LobbyRider, a: RiderAction) => {
    if (!id) return;
    if (a.kind === 'role') run(setRideRole(id, r.userId, a.role));
    else if (a.kind === 'here') run(checkIn(id, { method: 'manual', userId: r.userId }));
    else setToRemove(r);
  };

  const doStart = async () => {
    if (!id) return;
    setConfirmStart(false);
    setStarting(true);
    try {
      await startRide(id);
      toast.show({ message: t('events.lobby.started'), tone: 'success' });
      refresh();
    } catch (e) {
      fail(e);
    } finally {
      setStarting(false);
    }
  };

  const missing = notHereNames(riders.filter((r) => r.userId !== event?.hostId), t('events.manage.rider'));
  const etaMin = geo.distanceM !== null ? estimateEtaMin(geo.distanceM) : null;
  const shown = valid ? state : 'missing';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="ride-lobby">
      <Header title={t('events.lobby.title')} showBack />
      {shown === 'loading' && (
        <View style={{ padding: space[4], gap: space[3] }}>
          <Skeleton height={96} />
          <Skeleton height={160} />
        </View>
      )}
      {shown === 'error' && <ErrorState message={t('events.manage.loadFailed')} onRetry={() => { setState('loading'); refresh(); }} />}
      {shown === 'missing' && <EmptyState icon="alert" title={t('event.missingTitle')} body={t('event.missingBody')} actionLabel={t('event.goToRides')} onAction={() => router.replace('/(tabs)/rides')} />}
      {shown === 'ready' && event && (
        <>
          <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }}>
            <View style={{ gap: space[1] }}>
              <AppText variant="h2" accessibilityRole="header">{event.title}</AppText>
              <AppText variant="caption" tone="text2">{formatWhen(event.startsAt)}</AppText>
            </View>
            {stale && <StatusPill tone="caution" icon="offline" label={t('events.lobby.stale')} />}
            {event.status === 'live' && <StatusPill testID="ride-live" tone="live" icon="convoy" label={t('events.lobby.live')} />}

            {meet && (
              <Card testID="lobby-meet">
                <View style={{ gap: space[2] }}>
                  <AppText variant="label">{meet.label}</AppText>
                  {/* location is only read while this rider still needs checking in */}
                  {watching && (
                    <AppText variant="body" testID="distance" accessibilityLiveRegion="polite">
                      {geo.blocked
                        ? t('events.lobby.distanceUnknown')
                        : geo.distanceM !== null && etaMin !== null
                          ? t('events.lobby.distance', { distance: formatKm(geo.distanceM), n: etaMin })
                          : t('events.lobby.distanceFinding')}
                    </AppText>
                  )}
                  <Button testID="directions" label={t('events.page.directions')} icon="route" variant="secondary" onPress={() => void Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${meet.lat},${meet.lng}&travelmode=driving`)} />
                </View>
              </Card>
            )}

            {!open && event.status !== 'ended' && event.status !== 'cancelled' && <AppText variant="body" tone="text2" testID="lobby-closed">{t('events.lobby.opensLater')}</AppText>}
            {(event.status === 'ended' || event.status === 'cancelled') && <AppText variant="body" tone="text2">{t(`events.status.${event.status}`)}</AppText>}

            {open && me && !me.checkedInAt && (
              <Card testID="my-checkin">
                <View style={{ gap: space[2] }}>
                  <AppText variant="body">{t(isHost ? 'events.lobby.autoHelpHost' : 'events.lobby.autoHelp')}</AppText>
                  {!isHost && <Button testID="scan-qr" label={t('events.lobby.scan')} variant="secondary" onPress={() => setScanning((v) => !v)} />}
                  <AppText variant="label">{me.onTheWayEta ? t('events.lobby.youOnTheWay') : t('events.lobby.onMyWayAsk')}</AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                    {(etaMin !== null && !ETA_CHOICES.includes(etaMin) ? [etaMin, ...ETA_CHOICES] : ETA_CHOICES).map((n) => (
                      <Button key={n} testID={`eta-${n}`} label={t('events.lobby.etaButton', { n })} variant="secondary" onPress={() => run(setOnTheWay(event.id, n))} />
                    ))}
                    {me.onTheWayEta && <Button testID="eta-clear" label={t('events.lobby.notComingYet')} variant="ghost" onPress={() => run(setOnTheWay(event.id, null))} />}
                  </View>
                </View>
              </Card>
            )}
            {open && me?.checkedInAt && <StatusPill testID="checked-in" tone="ok" icon="check" label={t('events.lobby.checkedIn')} />}
            {scanning && <QrScanner onScan={onScan} onClose={() => setScanning(false)} />}
            {open && event.status === 'live' && me?.checkedInAt && (
              <ConvoyJoin eventId={event.id} rideTitle={event.title} checkedIn={riders.filter((r) => r.checkedInAt).length} offerOnce />
            )}

            {open && isHost && <Button testID="show-qr" label={t(showQr ? 'events.lobby.hideQr' : 'events.lobby.showQr')} variant="secondary" fullWidth onPress={() => setShowQr((v) => !v)} />}
            {open && isHost && showQr && <CheckinQr eventId={event.id} />}

            <LobbyView riders={riders} isHost={isHost && open} myId={uid} hostId={event.hostId} onAction={onAction} now={now} />
          </ScrollView>

          {isHost && event.status === 'published' && (
            <View style={{ padding: space[4], borderTopWidth: 1, borderTopColor: c.border }}>
              <Button
                testID="start-ride"
                label={t('events.manage.start')}
                size="lg"
                fullWidth
                loading={starting}
                onPress={() => (missing.length ? setConfirmStart(true) : void doStart())}
                {...blockedBy(canStartNow(event, now) ? null : t('events.lobby.startTooEarly'))}
              />
            </View>
          )}
        </>
      )}
      <Dialog
        testID="start-dialog"
        visible={confirmStart}
        title={t('events.lobby.startTitle', { count: missing.length })}
        body={t('events.lobby.notHereYet', { names: missing.join(', ') })}
        confirmLabel={t('events.lobby.startAnyway')}
        cancelLabel={t('events.lobby.wait')}
        onCancel={() => setConfirmStart(false)}
        onConfirm={() => void doStart()}
      />
      <Dialog
        testID="remove-dialog"
        visible={!!toRemove}
        destructive
        title={t('events.lobby.removeTitle', { name: toRemove?.displayName ?? t('events.manage.rider') })}
        body={t('events.lobby.removeBody')}
        confirmLabel={t('events.lobby.removeConfirm')}
        cancelLabel={t('events.manage.keep')}
        onCancel={() => setToRemove(null)}
        onConfirm={() => {
          const r = toRemove;
          setToRemove(null);
          if (r && id) run(removeRider(id, r.userId));
        }}
      />
    </SafeAreaView>
  );
}
