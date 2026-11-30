/**
 * Ride page (F4.2). Hierarchy follows the task: time + meeting point + RSVP state first, details later.
 * The sticky RSVP bar says the rider's state in words ("You're going ✓"), never by colour alone.
 */
import { useEffect, useState } from 'react';
import { Linking, ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, EmptyState, ErrorState, Icon, ListItem, Skeleton, useToast } from '@/design/components';
import { getSupabase } from '@/lib/supabase';
import { useSession } from '@/features/auth/session';
import { getEvent, listAttendees, listUpdates, toDraft } from '@/features/events/api';
import { addToCalendar, calendarPayload } from '@/features/events/calendar';
import { formatWhen } from '@/features/events/editDiff';
import { lobbyOpen } from '@/features/events/lobby';
import { EventPreview } from '@/features/events/EventPreview';
import { classifyRsvpError, fetchStats, rsvpBar, setRsvp, type RsvpChoice, type RsvpStats } from '@/features/events/rsvp';
import { shareUrl } from '@/features/events/share';
import type { Attendee, EventRecord, EventUpdate } from '@/features/events/types';
import { Header } from '@/features/shell/Header';

const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&travelmode=driving`;

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const uid = useSession((s) => s.userId);
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [stats, setStats] = useState<RsvpStats | null>(null);
  const [hostName, setHostName] = useState<string | null>(null);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [updates, setUpdates] = useState<EventUpdate[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<RsvpChoice | null>(null);
  const [queued, setQueued] = useState(false);
  const valid = !!id && /^[0-9a-f-]{36}$/i.test(id);

  useEffect(() => {
    if (!id || !valid) return;
    let alive = true;
    (async () => {
      const ev = await getEvent(id);
      if (!ev) return alive && setState('missing');
      const [s, host] = await Promise.all([
        fetchStats(id, ev.hostId, uid),
        getSupabase().from('public_profiles').select('display_name').eq('id', ev.hostId).maybeSingle(),
      ]);
      const inside = s.myStatus === 'host' || ['going', 'maybe', 'pending', 'waitlist'].includes(s.myStatus);
      const [a, u] = inside ? await Promise.all([listAttendees(id), listUpdates(id)]) : [[], []];
      if (!alive) return;
      setEvent(ev);
      setStats(s);
      setHostName((host.data as { display_name?: string } | null)?.display_name ?? null);
      setAttendees(a);
      setUpdates(u);
      setState('ready');
    })().catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, valid, uid, attempt]);

  const shown = valid ? state : 'missing';
  const bar = event && stats ? rsvpBar(event, stats, queued) : null;

  const act = async (choice: RsvpChoice) => {
    if (!event) return;
    setBusy(choice);
    try {
      const r = await setRsvp(event, choice);
      if (r.queued) {
        setQueued(true);
        toast.show({ message: t('events.rsvpBar.queued'), tone: 'info' });
      } else {
        toast.show({ message: t(`events.rsvpToast.${r.status}`, { n: r.waitlistPosition ?? 1 }), tone: 'success' });
        setAttempt((n) => n + 1);
      }
    } catch (e) {
      toast.show({ message: t(`events.rsvpErrors.${classifyRsvpError(e)}`), tone: 'error' });
    } finally {
      setBusy(null);
    }
  };

  const share = () => event && void Share.share({ message: t('events.share.message', { title: event.title, code: event.shareCode, link: shareUrl(event.shareCode) }) });
  const calendar = async () => {
    if (!event) return;
    const r = await addToCalendar(calendarPayload(event, shareUrl(event.shareCode))).catch(() => null);
    if (r === 'added') toast.show({ message: t('events.calendar.added'), tone: 'success' });
  };

  const going = attendees.filter((a) => a.status === 'going');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="event-screen">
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
      {shown === 'ready' && event && stats && bar && (
        <>
          <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[8] }}>
            {/* status first: when + where, then the rest of the page */}
            <View style={{ gap: space[2] }}>
              <AppText variant="h1" accessibilityRole="header">{event.title}</AppText>
              {hostName && <AppText variant="caption" tone="text2">{t('events.page.host', { name: hostName })}</AppText>}
            </View>
            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <Card style={{ flex: 1 }} testID="time-card">
                <Icon name="calendar" size={20} color={c.brandInk} />
                <AppText variant="label">{formatWhen(event.startsAt)}</AppText>
              </Card>
              {event.meet && (
                <Card style={{ flex: 1 }} testID="meet-card">
                  <Icon name="location" size={20} color={c.brandInk} />
                  <AppText variant="label" numberOfLines={2}>{event.meet.label}</AppText>
                </Card>
              )}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {event.meet && (
                <Button testID="directions" label={t('events.page.directions')} variant="secondary" icon="route" onPress={() => void Linking.openURL(directionsUrl(event.meet!.lat, event.meet!.lng))} />
              )}
              <Button testID="add-calendar" label={t('events.calendar.add')} variant="secondary" icon="calendar" onPress={() => void calendar()} />
              <Button testID="share" label={t('events.share.button')} variant="secondary" icon="convoy" onPress={share} />
            </View>

            {lobbyOpen(event) && ['host', 'going', 'maybe'].includes(stats.myStatus) && (
              <Button testID="open-lobby" label={t('events.lobby.open')} icon="location" fullWidth onPress={() => router.push(`/event/lobby/${event.id}`)} />
            )}

            {event.status === 'live' && ['host', 'going', 'maybe'].includes(stats.myStatus) && (
              <Button testID="open-convoy" label={t('convoy.open')} icon="convoy" variant="secondary" fullWidth onPress={() => router.push(`/event/convoy/${event.id}`)} />
            )}

            <AppText variant="label" tone="text2" testID="going-count">
              {t('events.page.counts', { going: stats.going, maybe: stats.maybe })}
              {stats.waitlist ? ` · ${t('events.page.waitlist', { n: stats.waitlist })}` : ''}
            </AppText>

            <EventPreview draft={toDraft(event)} status={event.status} />

            {going.length > 0 && (
              <View style={{ gap: space[1] }} testID="who-is-going">
                <AppText variant="label">{t('events.page.whoIsGoing')}</AppText>
                {going.map((a) => (
                  <ListItem key={a.userId} title={a.displayName ?? t('events.manage.rider')} subtitle={t(`events.role.${a.role}`)} />
                ))}
              </View>
            )}
            {updates.length > 0 && (
              <View style={{ gap: space[2] }} testID="page-updates">
                <AppText variant="label">{t('events.manage.updates')}</AppText>
                {updates.map((u) => (
                  <Card key={u.id}>
                    <AppText variant="caption" tone="text3">{formatWhen(u.createdAt)}</AppText>
                    <AppText variant="body">{u.body}</AppText>
                  </Card>
                ))}
              </View>
            )}
          </ScrollView>

          {/* sticky RSVP bar */}
          <View style={{ padding: space[4], gap: space[2], borderTopWidth: 1, borderTopColor: c.border, backgroundColor: c.bg }} testID="rsvp-bar">
            <AppText variant="label" accessibilityLiveRegion="polite" testID="rsvp-state">
              {t(`events.rsvpBar.${bar.stateKey}`, bar.params ?? {})}
            </AppText>
            {bar.stateKey === 'host' ? (
              <Button testID="open-manage" label={t('events.manage.open')} fullWidth onPress={() => router.push(`/event/manage/${event.id}`)} />
            ) : (
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                {bar.primary && (
                  <View style={{ flex: 1 }}>
                    <Button testID={`rsvp-${bar.primary}`} label={t(`events.rsvpAction.${bar.primary}`)} fullWidth size="lg" loading={busy === bar.primary} onPress={() => void act(bar.primary!)} />
                  </View>
                )}
                {bar.secondary && (
                  <View style={bar.primary ? { flexShrink: 0 } : { flex: 1 }}>
                    <Button testID={`rsvp-${bar.secondary}`} label={t(`events.rsvpAction.${bar.secondary}`)} variant={bar.secondary === 'leave' ? 'ghost' : 'secondary'} fullWidth={!bar.primary} size="lg" loading={busy === bar.secondary} onPress={() => void act(bar.secondary!)} />
                  </View>
                )}
              </View>
            )}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}
