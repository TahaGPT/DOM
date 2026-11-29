/**
 * F4.1 Organiser Manage Screen (/event/manage/[id]):
 *   - Tabs: Attendees · Updates · Settings
 *   - Post update (stationary-gated < 5 km/h) → fans out push notifications
 *   - Edit key fields (time / meet point / rules) → auto-posts system update
 *   - Cancel ride (danger confirmation naming attendee count)
 */
import { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  AppText,
  Button,
  Card,
  Dialog,
  Divider,
  EmptyState,
  SegmentedControl,
  TextField,
  useToast,
} from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { locationHub } from '@/sim/sensors';
import {
  cancelEvent,
  fetchEventForManage,
  postEventUpdate,
  setEventLifecycleStatus,
  updatePublishedEvent,
  type EventAttendeeItem,
  type EventUpdateItem,
  type HostedEvent,
} from '@/features/events/api';

type ManageTab = 'attendees' | 'updates' | 'settings';

export default function EventManageScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();

  const [tab, setTab] = useState<ManageTab>('updates');
  const [loading, setLoading] = useState(Boolean(id));
  const [event, setEvent] = useState<HostedEvent | null>(null);
  const [updates, setUpdates] = useState<EventUpdateItem[]>([]);
  const [attendees, setAttendees] = useState<EventAttendeeItem[]>([]);

  const [updateText, setUpdateText] = useState('');
  const [posting, setPosting] = useState(false);
  const [isMoving, setIsMoving] = useState(false);

  const [editMeetName, setEditMeetName] = useState('');
  const [editTimeHHMM, setEditTimeHHMM] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmCancel, setConfirmCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState('');

  const load = useCallback(
    () => (id ? fetchEventForManage(id) : Promise.resolve(null)),
    [id],
  );
  const applyLoadedData = useCallback((res: Awaited<ReturnType<typeof fetchEventForManage>> | null) => {
    if (!res) return;
    setEvent(res.event);
    setUpdates(res.updates);
    setAttendees(res.attendees);
    if (res.event) {
      setEditMeetName(res.event.meetName ?? '');
      const d = new Date(res.event.startsAt);
      const hh = String(d.getHours()).padStart(2, '0');
      const mm = String(d.getMinutes()).padStart(2, '0');
      setEditTimeHHMM(`${hh}:${mm}`);
    }
  }, []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    void load()
      .then((res) => {
        if (!cancelled) applyLoadedData(res);
      })
      .catch(() => {
        if (cancelled) return;
        setEvent(null);
        setUpdates([]);
        setAttendees([]);
        toast.show({ message: t('events.updateError'), tone: 'error' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [id, load, applyLoadedData, t, toast]);

  useEffect(() => {
    const unsub = locationHub.subscribe((fix) => {
      const kmh = (fix.speed ?? 0) * 3.6;
      setIsMoving(kmh >= 5);
    });
    return () => unsub();
  }, []);

  const goingCount = attendees.filter((a) => a.status === 'going' || a.status === 'maybe').length;

  const handlePostUpdate = async () => {
    if (!event || !updateText.trim() || isMoving) return;
    setPosting(true);
    try {
      const created = await postEventUpdate(event.id, event.title, updateText, 'host');
      setUpdates((prev) => [created, ...prev]);
      setUpdateText('');
      toast.show({ message: t('events.updatePosted'), tone: 'success' });
    } catch {
      toast.show({ message: t('events.updateError'), tone: 'error' });
    } finally {
      setPosting(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!event) return;
    setSavingEdit(true);
    try {
      const base = new Date(event.startsAt);
      const [hhRaw, mmRaw] = editTimeHHMM.split(':');
      const hh = Number(hhRaw);
      const mm = Number(mmRaw);
      let nextIso = event.startsAt;
      if (Number.isFinite(hh) && Number.isFinite(mm)) {
        const updatedDate = new Date(base);
        updatedDate.setHours(hh, mm, 0, 0);
        nextIso = updatedDate.toISOString();
      }
      await updatePublishedEvent(event, {
        startsAt: nextIso,
        meetName: editMeetName,
      });
      applyLoadedData(await load());
      toast.show({ message: t('events.savedEdit'), tone: 'success' });
    } catch {
      toast.show({ message: t('events.updateError'), tone: 'error' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (!event) return;
    setConfirmCancel(false);
    try {
      await cancelEvent(event, cancelReason);
      toast.show({ message: t('events.cancelledToast'), tone: 'info' });
      router.replace('/(tabs)/rides');
    } catch {
      toast.show({ message: t('events.updateError'), tone: 'error' });
    }
  };

  if (!loading && !event) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-manage-empty">
        <Header title={t('events.manageTitle')} showBack />
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="alert"
            title={t('event.missingTitle')}
            body={t('event.missingBody')}
            actionLabel={t('event.goToRides')}
            onAction={() => router.replace('/(tabs)/rides')}
          />
        </View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-manage-screen">
      <Header title={event?.title ?? t('events.manageTitle')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <SegmentedControl
          accessibilityLabel={t('events.manageTabsLabel')}
          value={tab}
          onChange={(v) => setTab(v as ManageTab)}
          options={[
            { value: 'attendees', label: t('events.tabAttendees', { count: attendees.length }) },
            { value: 'updates', label: t('events.tabUpdates') },
            { value: 'settings', label: t('events.tabSettings') },
          ]}
        />

        {tab === 'attendees' ? (
          <Card>
            {attendees.length === 0 ? (
              <AppText variant="body" tone="text2">
                {t('events.noAttendees')}
              </AppText>
            ) : (
              <View style={{ gap: space[2] }}>
                {attendees.map((a, idx) => (
                  <View key={a.id}>
                    {idx > 0 ? <Divider /> : null}
                    <View style={{ paddingVertical: space[2], flexDirection: 'row', justifyContent: 'space-between' }}>
                      <AppText variant="body">{a.userId.slice(0, 8)}</AppText>
                      <AppText variant="caption" tone="brandInk">
                        {a.status}
                      </AppText>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </Card>
        ) : null}

        {tab === 'updates' ? (
          <View style={{ gap: space[3] }}>
            <Card>
              <View style={{ gap: space[3] }}>
                <TextField
                  testID="event-update-input"
                  label={t('events.postUpdateLabel')}
                  placeholder={t('events.postUpdatePlaceholder')}
                  value={updateText}
                  onChangeText={setUpdateText}
                  multiline
                  maxLength={500}
                />
                {isMoving ? (
                  <Button
                    testID="event-post-update-btn"
                    label={t('events.postUpdateBtn')}
                    variant="primary"
                    fullWidth
                    disabled
                    disabledReason={t('events.stationaryOnly')}
                    onPress={() => {}}
                  />
                ) : (
                  <Button
                    testID="event-post-update-btn"
                    label={t('events.postUpdateBtn')}
                    variant="primary"
                    fullWidth
                    loading={posting}
                    onPress={handlePostUpdate}
                  />
                )}
              </View>
            </Card>

            {updates.map((u) => (
              <Card key={u.id} testID={`event-update-${u.id}`}>
                <View style={{ gap: 4 }}>
                  <AppText variant="caption" tone={u.kind === 'system' ? 'cautionInk' : 'brandInk'}>
                    {u.kind === 'system' ? t('events.systemUpdateBadge') : t('events.hostUpdateBadge')}
                    {' · '}
                    {new Date(u.createdAt).toLocaleString()}
                  </AppText>
                  <AppText variant="body">{u.body}</AppText>
                </View>
              </Card>
            ))}
          </View>
        ) : null}

        {tab === 'settings' && event ? (
          <View style={{ gap: space[3] }}>
            <Card>
              <View style={{ gap: space[3] }}>
                <TextField
                  testID="event-edit-time-input"
                  label={t('events.timeLabel')}
                  value={editTimeHHMM}
                  onChangeText={setEditTimeHHMM}
                />
                <TextField
                  testID="event-edit-meet-input"
                  label={t('events.meetNameLabel')}
                  value={editMeetName}
                  onChangeText={setEditMeetName}
                />
                <Button
                  testID="event-save-edit-btn"
                  label={t('events.saveEditBtn')}
                  variant="primary"
                  fullWidth
                  loading={savingEdit}
                  onPress={handleSaveEdit}
                />
              </View>
            </Card>

            {event.status === 'published' ? (
              <Button
                label={t('events.startRideBtn')}
                variant="secondary"
                fullWidth
                onPress={async () => {
                  await setEventLifecycleStatus(event.id, 'active');
                  await load();
                }}
              />
            ) : null}

            {event.status === 'active' ? (
              <Button
                label={t('events.endRideBtn')}
                variant="secondary"
                fullWidth
                onPress={async () => {
                  await setEventLifecycleStatus(event.id, 'ended');
                  await load();
                }}
              />
            ) : null}

            <Card>
              <View style={{ gap: space[3] }}>
                <TextField
                  testID="event-cancel-reason-input"
                  label={t('events.cancelReasonLabel')}
                  placeholder={t('events.cancelReasonPlaceholder')}
                  value={cancelReason}
                  onChangeText={setCancelReason}
                />
                <Button
                  testID="event-cancel-btn"
                  label={t('events.cancelRideBtn')}
                  variant="ghost"
                  fullWidth
                  onPress={() => setConfirmCancel(true)}
                />
              </View>
            </Card>
          </View>
        ) : null}
      </ScrollView>

      <Dialog
        visible={confirmCancel}
        title={t('events.cancelConfirmTitle')}
        body={t('events.cancelConfirmBody', { count: goingCount })}
        confirmLabel={t('events.cancelConfirmAction')}
        cancelLabel={t('events.cancelKeepAction')}
        destructive
        onConfirm={handleConfirmCancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </SafeAreaView>
  );
}
