/**
 * Manage a hosted ride (F4.1): Attendees · Updates · Settings. Posting an update notifies everyone going or maybe;
 * edits that move the time/meeting point/route post a system update automatically; cancelling names its effect.
 */
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Dialog, EmptyState, ErrorState, ListItem, SegmentedControl, Skeleton, StatusPill, TextField, useToast, blockedBy } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';
import { Header } from '@/features/shell/Header';
import { cancelRide, classifyEventError, getEvent, listAttendees, listUpdates, postUpdate, setLive, shareLink, toDraft } from '@/features/events/api';
import { useCreateRide } from '@/features/events/createStore';
import { decide } from '@/features/events/rsvp';
import { formatWhen } from '@/features/events/editDiff';
import { EventPreview } from '@/features/events/EventPreview';
import type { Attendee, EventRecord, EventUpdate } from '@/features/events/types';

type Tab = 'attendees' | 'updates' | 'settings';
const MOVING_KMH = 10;

export default function ManageRide() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const speedKmh = useRideStore((s) => (s.lastFix && s.lastFix.speed > 0 ? s.lastFix.speed * 3.6 : 0));
  const [tab, setTab] = useState<Tab>('updates');
  const [event, setEvent] = useState<EventRecord | null>(null);
  const [updates, setUpdates] = useState<EventUpdate[]>([]);
  const [attendees, setAttendees] = useState<Attendee[]>([]);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'missing'>('loading');
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [reason, setReason] = useState('');

  const [attempt, setAttempt] = useState(0);
  /** reload after a change (re-runs the effect below) */
  const reload = useCallback(async () => setAttempt((n) => n + 1), []);

  useEffect(() => {
    if (!id) return;
    let alive = true;
    Promise.all([getEvent(id), listUpdates(id), listAttendees(id)])
      .then(([ev, u, a]) => {
        if (!alive) return;
        if (!ev) return setState('missing');
        setEvent(ev);
        setUpdates(u);
        setAttendees(a);
        setState('ready');
      })
      .catch(() => alive && setState('error'));
    return () => {
      alive = false;
    };
  }, [id, attempt]);

  const going = attendees.filter((a) => a.status === 'going' || a.status === 'maybe');
  const pending = attendees.filter((a) => a.status === 'pending');
  const waitlisted = attendees.filter((a) => a.status === 'waitlist');
  const [deciding, setDeciding] = useState<string | null>(null);
  const onDecide = async (userId: string, approve: boolean) => {
    if (!event) return;
    setDeciding(userId);
    try {
      const result = await decide(event.id, userId, approve);
      toast.show({ message: t(`events.manage.decided.${result}`), tone: 'success' });
      await reload();
    } catch (e) {
      toast.show({ message: t(`events.errors.${classifyEventError(e)}`), tone: 'error' });
    } finally {
      setDeciding(null);
    }
  };
  const notifyCount = going.filter((a) => a.userId !== event?.hostId).length;

  const post = async () => {
    if (!event || !text.trim()) return;
    setPosting(true);
    try {
      const { notified } = await postUpdate(event.id, text);
      setText('');
      toast.show({ message: t(notified ? 'events.manage.posted' : 'events.manage.postedNotNotified'), tone: 'success' });
      setUpdates(await listUpdates(event.id));
    } catch (e) {
      toast.show({ message: t(`events.errors.${classifyEventError(e)}`), tone: 'error' });
    } finally {
      setPosting(false);
    }
  };

  const doCancel = async () => {
    if (!event) return;
    setConfirmCancel(false);
    try {
      await cancelRide(event.id, reason);
      toast.show({ message: t('events.manage.cancelled'), tone: 'success' });
      await reload();
    } catch (e) {
      toast.show({ message: t(`events.errors.${classifyEventError(e)}`), tone: 'error' });
    }
  };

  const toggleLive = async (live: boolean) => {
    if (!event) return;
    try {
      await setLive(event.id, live);
      await reload();
    } catch (e) {
      toast.show({ message: t(`events.errors.${classifyEventError(e)}`), tone: 'error' });
    }
  };

  const edit = () => {
    if (!event) return;
    useCreateRide.getState().startEdit(event, toDraft(event));
    router.push('/event/create/basics');
  };

  const active = event && (event.status === 'published' || event.status === 'live');

  return (
    <SafeAreaView style={{ flex: 1 }} edges={['top']} testID="manage-ride">
      <Header title={t('events.manage.title')} showBack />
      {state === 'loading' && (
        <View style={{ padding: space[4], gap: space[3] }}>
          <Skeleton height={140} />
          <Skeleton height={24} />
        </View>
      )}
      {state === 'error' && <ErrorState message={t('events.manage.loadFailed')} onRetry={() => { setState('loading'); setAttempt((n) => n + 1); }} />}
      {state === 'missing' && <EmptyState icon="alert" title={t('event.missingTitle')} body={t('event.missingBody')} />}
      {state === 'ready' && event && (
        <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
          <View style={{ gap: space[1] }}>
            <AppText variant="h2" accessibilityRole="header">{event.title}</AppText>
            <AppText variant="caption" tone="text2">{formatWhen(event.startsAt)} · {t(`events.status.${event.status}`)} · {t('events.manage.code', { code: event.shareCode })}</AppText>
          </View>
          <SegmentedControl<Tab>
            testID="manage-tabs"
            accessibilityLabel={t('events.manage.title')}
            value={tab}
            onChange={setTab}
            options={[
              { value: 'attendees', label: t('events.manage.attendees', { n: going.length }) },
              { value: 'updates', label: t('events.manage.updates') },
              { value: 'settings', label: t('events.manage.settings') },
            ]}
          />

          {tab === 'attendees' && (
            <View style={{ gap: space[3] }}>
              {pending.length > 0 && (
                <View style={{ gap: space[2] }} testID="pending-list">
                  <AppText variant="label">{t('events.manage.pending', { n: pending.length })}</AppText>
                  {pending.map((a) => (
                    <Card key={a.userId}>
                      <AppText variant="label">{a.displayName ?? t('events.manage.rider')}</AppText>
                      <View style={{ flexDirection: 'row', gap: space[2] }}>
                        <Button testID={`approve-${a.userId}`} label={t('events.manage.approve')} loading={deciding === a.userId} onPress={() => void onDecide(a.userId, true)} />
                        <Button testID={`decline-${a.userId}`} label={t('events.manage.decline')} variant="ghost" onPress={() => void onDecide(a.userId, false)} />
                      </View>
                    </Card>
                  ))}
                </View>
              )}
              {going.length <= 1 && pending.length === 0 ? (
                <EmptyState icon="convoy" title={t('events.manage.noAttendees')} body={t('events.manage.noAttendeesBody')} actionLabel={t('events.share.button')} onAction={() => void Share.share({ message: t('events.share.message', { title: event.title, code: event.shareCode, link: shareLink(event.shareCode) }) })} />
              ) : (
                <View testID="attendee-list">
                  {going.map((a) => (
                    <ListItem key={a.userId} title={a.displayName ?? t('events.manage.rider')} subtitle={`${t(`events.rsvp.${a.status}`)} · ${t(`events.role.${a.role}`)}`} />
                  ))}
                  {waitlisted.map((a, i) => (
                    <ListItem key={a.userId} title={a.displayName ?? t('events.manage.rider')} subtitle={t('events.rsvpBar.waitlist', { n: i + 1 })} />
                  ))}
                </View>
              )}
            </View>
          )}

          {tab === 'updates' && (
            <View style={{ gap: space[3] }}>
              {active && (
                <Card>
                  <View style={{ gap: space[2] }}>
                    <TextField testID="update-text" label={t('events.manage.postLabel')} helper={t('events.manage.postHelper', { n: notifyCount })} value={text} onChangeText={setText} maxLength={500} multiline />
                    <Button
                      testID="post-update"
                      label={t('events.manage.post')}
                      loading={posting}
                      onPress={() => void post()}
                      {...blockedBy(speedKmh > MOVING_KMH ? t('events.manage.stopToPost') : !text.trim() ? t('events.manage.writeFirst') : null)}
                    />
                  </View>
                </Card>
              )}
              {updates.length === 0 ? (
                <AppText variant="caption" tone="text3">{t('events.manage.noUpdates')}</AppText>
              ) : (
                updates.map((u) => (
                  <Card key={u.id} testID={`update-${u.id}`}>
                    <AppText variant="caption" tone="text3">{formatWhen(u.createdAt)}{u.kind === 'system' ? ` · ${t('events.manage.automatic')}` : ''}</AppText>
                    <AppText variant="body">{u.body}</AppText>
                  </Card>
                ))
              )}
            </View>
          )}

          {tab === 'settings' && (
            <View style={{ gap: space[3] }}>
              {event.status === 'cancelled' && <StatusPill tone="sos" icon="error" label={t('events.manage.wasCancelled', { reason: event.cancelReason ?? '—' })} />}
              {active && <Button testID="edit-ride" label={t('events.manage.edit')} variant="secondary" fullWidth icon="route" onPress={edit} />}
              {event.status === 'published' && <Button testID="start-ride" label={t('events.manage.start')} fullWidth onPress={() => void toggleLive(true)} />}
              {event.status === 'live' && <Button testID="end-ride" label={t('events.manage.end')} variant="secondary" fullWidth onPress={() => void toggleLive(false)} />}
              {active && <Button testID="share" label={t('events.share.button')} variant="secondary" fullWidth icon="convoy" onPress={() => void Share.share({ message: t('events.share.message', { title: event.title, code: event.shareCode, link: shareLink(event.shareCode) }) })} />}
              {active && <Button testID="cancel-ride" label={t('events.manage.cancel')} variant="danger" fullWidth onPress={() => setConfirmCancel(true)} />}
              <EventPreview draft={toDraft(event)} status={event.status} />
            </View>
          )}
        </ScrollView>
      )}
      <Dialog
        testID="cancel-dialog"
        visible={confirmCancel}
        destructive
        title={t('events.manage.cancelTitle')}
        body={t('events.manage.cancelBody')}
        confirmLabel={notifyCount > 0 ? t('events.manage.cancelConfirm', { n: notifyCount }) : t('events.manage.cancelConfirmNone')}
        cancelLabel={t('events.manage.keep')}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() => void doCancel()}
      >
        <TextField testID="cancel-reason" label={t('events.manage.reasonLabel')} value={reason} onChangeText={setReason} maxLength={300} />
      </Dialog>
    </SafeAreaView>
  );
}
