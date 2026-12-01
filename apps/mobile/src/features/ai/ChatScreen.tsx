/**
 * Chat with the bike assistant (F6.4). One question at a time with tappable answers; dangerous symptoms are answered at once by
 * the safety rules on the phone; the conversation is kept on this phone; typing is locked while the bike moves; and every
 * failure keeps the conversation and leaves a non-AI way forward.
 */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { type ServiceType } from '@dom/engine/maintenance';
import { useTheme } from '@/design/theme';
import { blockedBy } from '@/design/components/Button';
import { AppText, Button, Card, Chip, Dialog, Skeleton, StatusPill, TextField, useToast } from '@/design/components';
import type { Bike } from '@/features/garage/api';
import { readAllMaintenance } from '@/features/maintenance/api';
import { useBikeOdometer } from '@/features/maintenance/useBikeOdometer';
import { useCurrentLocation } from '@/sim/sensors';
import { addSuggestedReminder, suggestedType } from './actions';
import { askAssistant } from './api';
import { AssessmentCard } from './AssessmentCard';
import { localAssessment } from './localAssessment';
import { detectRedFlags } from './safety';
import { clearThread, getThread, newThreadId, replyToText, saveThread, toModelMessages } from './threadStore';
import type { Reply, Thread, ThreadMessage } from './types';

/** the same rule the quick messages and add-spot use: typing is for when the bike is stopped */
export const MAX_CHAT_KMH = 5;
type Failure = { kind: 'limit'; resetsOn: string | null; limit: number | null } | { kind: 'unavailable' | 'offline' | 'bad_output' };

export function ChatScreen({ bike, locale }: { bike: Bike; locale: 'en' | 'ur' }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const { latest } = useCurrentLocation();
  const odo = useBikeOdometer(bike);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [thread, setThread] = useState<Thread>(() => getThread(bike.id) ?? { id: newThreadId(), messages: [], updatedAt: 0 });
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [confirmType, setConfirmType] = useState<ServiceType | null>(null);

  const moving = latest ? Math.max(0, latest.speed) * 3.6 >= MAX_CHAT_KMH : false;
  const bikeName = bike.nickname || `${bike.make} ${bike.model}`;
  const tt = (k: string) => String(t(k as never));

  useEffect(() => {
    scroller.current?.scrollToEnd({ animated: true });
  }, [thread.messages.length, busy]);

  const commit = (next: Thread) => {
    setThread(next);
    saveThread(bike.id, next);
  };

  const ask = async (messages: ThreadMessage[], base: Thread) => {
    setBusy(true);
    setFailure(null);
    const recent = readAllMaintenance().records.filter((r) => r.bikeId === bike.id).sort((a, b) => (a.doneOn < b.doneOn ? 1 : -1)).slice(0, 3).map((r) => ({ type: r.type, doneOn: r.doneOn }));
    const result = await askAssistant({
      bike: { make: bike.make, model: bike.model, engineCc: bike.engineCc, odometerKm: odo, recentServices: recent },
      messages: toModelMessages(messages),
      newThread: !base.counted,
      locale,
    });
    setBusy(false);
    if (result.ok) {
      commit({ ...base, messages: [...messages, { role: 'assistant', content: replyToText(result.reply), reply: result.reply }], counted: true });
    } else {
      // the server counts a conversation once it has been reached; no signal or a used-up limit does not count
      if (result.kind === 'unavailable' || result.kind === 'bad_output') commit({ ...base, messages, counted: true });
      setFailure(result);
    }
  };

  const send = async (raw: string) => {
    const content = raw.trim();
    if (!content || busy || moving) return;
    setText('');
    const messages: ThreadMessage[] = [...thread.messages, { role: 'user', content }];
    const withUser = { ...thread, messages };
    commit(withUser);
    // dangerous symptoms never wait for the network, the limit or the model
    const flags = detectRedFlags(messages.filter((m) => m.role === 'user').map((m) => m.content).join(' . '));
    if (flags.length > 0) {
      const reply = localAssessment(flags, tt);
      commit({ ...withUser, messages: [...messages, { role: 'assistant', content: replyToText(reply), reply }] });
      setFailure(null);
      return;
    }
    await ask(messages, withUser);
  };

  const retry = () => void ask(thread.messages, thread);
  const startOver = () => {
    clearThread(bike.id);
    setThread({ id: newThreadId(), messages: [], updatedAt: 0 });
    setFailure(null);
  };

  const last = thread.messages[thread.messages.length - 1];
  const waitingForRider = last?.role === 'assistant' && last.reply?.type === 'question';

  const confirmReminder = async () => {
    const type = confirmType;
    setConfirmType(null);
    if (!type) return;
    try {
      const ok = await addSuggestedReminder(bike, type, odo);
      toast.show({ message: ok ? t('ai.reminderAdded') : t('ai.reminderNone'), tone: ok ? 'success' : 'info' });
    } catch {
      toast.show({ message: t('ai.errors.unavailable'), tone: 'error' });
    }
  };

  const failureText = failure?.kind === 'limit' ? null : failure ? t(`ai.errors.${failure.kind}`) : null;

  return (
    <View style={{ flex: 1 }} testID="ai-chat">
      <ScrollView ref={scroller} contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[6] }} keyboardShouldPersistTaps="handled">
        <StatusPill tone="neutral" icon="bike" label={t('ai.bikeChip', { bike: bikeName, km: Math.round(odo).toLocaleString() })} testID="ai-bike-chip" />
        {thread.messages.length === 0 && <AppText variant="body" tone="text2" testID="ai-intro">{t('ai.intro')}</AppText>}

        {thread.messages.map((m, i) =>
          m.role === 'user' ? (
            <Card key={i} variant="raised" testID={`msg-user-${i}`}>
              <AppText variant="caption" tone="text3">{t('ai.you')}</AppText>
              <AppText variant="body">{m.content}</AppText>
            </Card>
          ) : m.reply?.type === 'assessment' ? (
            <AssessmentCard
              key={i}
              reply={m.reply}
              reminderLabel={suggestedType(m.reply.reminder_type) ? t(`maintenance.types.${suggestedType(m.reply.reminder_type)}`).toLowerCase() : null}
              onFind={(p) => router.push({ pathname: '/(tabs)/nearby', params: { category: p } })}
              onHelp={() => router.push('/sos/help-circle' as never)}
              onReminder={() => setConfirmType(suggestedType((m.reply as Reply & { reminder_type: never }).reminder_type))}
            />
          ) : (
            <Card key={i} testID={`msg-assistant-${i}`} style={{ gap: space[2] }}>
              <AppText variant="caption" tone="text3">{t('ai.assistant')}</AppText>
              <AppText variant="body">{m.content}</AppText>
              {i === thread.messages.length - 1 && m.reply?.type === 'question' && (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                  {m.reply.options.map((o) => (
                    <Chip key={o} testID={`opt-${o}`} label={o} onPress={() => void send(o)} />
                  ))}
                </View>
              )}
            </Card>
          ),
        )}

        {busy && (
          <View style={{ gap: space[2] }} testID="ai-thinking" accessibilityLiveRegion="polite" accessibilityLabel={t('ai.thinking')}>
            <AppText variant="caption" tone="text2">{t('ai.thinking')}</AppText>
            <Skeleton height={64} />
          </View>
        )}

        {failure?.kind === 'limit' && (
          <Card testID="ai-limit" style={{ gap: space[1] }}>
            <AppText variant="h2">{t('ai.limit.title')}</AppText>
            <AppText variant="body" tone="text2">{failure.resetsOn && failure.limit ? t('ai.limit.body', { limit: failure.limit, date: failure.resetsOn }) : t('ai.limit.bodyNoDate')}</AppText>
          </Card>
        )}
        {failure && (
          <Card testID="ai-fallback" style={{ gap: space[2] }}>
            {failureText && <AppText variant="body" testID="ai-error">{failureText}</AppText>}
            {failure.kind !== 'limit' && <Button testID="ai-retry" label={t('ai.errors.retry')} variant="secondary" onPress={retry} />}
            <AppText variant="label">{t('ai.fallback.title')}</AppText>
            <Button testID="fallback-find" label={t('ai.fallback.findMechanic')} icon="mechanic" fullWidth onPress={() => router.push({ pathname: '/(tabs)/nearby', params: { category: 'mechanic' } })} />
            <AppText variant="label" tone="text2">{t('ai.fallback.checklistTitle')}</AppText>
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <AppText key={n} variant="body" testID={`check-${n}`}>{`• ${tt(`ai.fallback.c${n}`)}`}</AppText>
            ))}
          </Card>
        )}
      </ScrollView>

      <View style={{ padding: space[3], gap: space[2] }}>
        {moving && <StatusPill testID="ai-moving" tone="caution" icon="alert" label={t('ai.moving')} />}
        {!moving && waitingForRider && <AppText variant="caption" tone="text3">{t('ai.orTypeAnswer')}</AppText>}
        <TextField testID="ai-input" label={t('ai.placeholder')} value={text} onChangeText={setText} maxLength={500} editable={!moving && !busy} multiline />
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <View style={{ flex: 1 }}>
            <Button testID="ai-send" label={t('ai.send')} fullWidth {...blockedBy(moving ? t('ai.locked') : busy ? t('ai.thinking') : text.trim() === '' ? t('ai.placeholder') : null)} onPress={() => void send(text)} />
          </View>
          {thread.messages.length > 0 && <Button testID="ai-reset" label={t('ai.newChat')} variant="ghost" onPress={startOver} />}
        </View>
        <AppText variant="caption" tone="text3" testID="ai-privacy">{t('ai.privacy')}</AppText>
      </View>

      <Dialog
        testID="reminder-dialog"
        visible={confirmType != null}
        title={t('ai.reminderConfirmTitle')}
        body={t('ai.reminderConfirmBody', { type: confirmType ? t(`maintenance.types.${confirmType}`).toLowerCase() : '' })}
        confirmLabel={t('ai.reminderConfirm')}
        cancelLabel={t('ai.reminderCancel')}
        onCancel={() => setConfirmType(null)}
        onConfirm={() => void confirmReminder()}
      />
    </View>
  );
}


