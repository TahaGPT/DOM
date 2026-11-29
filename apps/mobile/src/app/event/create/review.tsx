/**
 * F4.1 Step 4 — Review & Publish:
 *   - SummaryCard + full EventPreview
 *   - Publish disabled with listed reasons until title, time & meeting point are valid
 *   - Clear host-limit explanation if HOST_LIMIT_EVENTS is returned (no dark pattern)
 *   - Closure screen: "Your ride is live ✓" + Share sheet + Manage button
 */
import { useState } from 'react';
import { ScrollView, Share, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, EmptyState, useToast } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { SummaryCard } from '@/features/events/SummaryCard';
import { EventPreview } from '@/features/events/EventPreview';
import { canPublishDraft, useEventCreateStore } from '@/features/events/createStore';
import { publishEvent, saveServerDraft, type HostedEvent } from '@/features/events/api';

export default function EventCreateReviewScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const draft = useEventCreateStore((s) => s.draft);
  const resetDraft = useEventCreateStore((s) => s.resetDraft);
  const patchDraft = useEventCreateStore((s) => s.patchDraft);

  const [busy, setBusy] = useState(false);
  const [limitHit, setLimitHit] = useState(false);
  const [published, setPublished] = useState<HostedEvent | null>(null);

  const publishCheck = canPublishDraft(draft);

  const handlePublish = async () => {
    if (!publishCheck.ok) return;
    setBusy(true);
    setLimitHit(false);
    try {
      const ev = await publishEvent(draft);
      resetDraft();
      setPublished(ev);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes('HOST_LIMIT_EVENTS')) {
        setLimitHit(true);
      } else {
        toast.show({ message: t('events.publishError'), tone: 'error' });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDraft = async () => {
    setBusy(true);
    try {
      const saved = await saveServerDraft(draft);
      patchDraft({ serverId: saved.id, shareCode: saved.shareCode });
      toast.show({ message: t('events.draftSaved'), tone: 'success' });
      router.replace('/(tabs)/rides');
    } catch {
      toast.show({ message: t('events.draftSavedLocal'), tone: 'info' });
      router.replace('/(tabs)/rides');
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async () => {
    if (!published) return;
    const url = `https://dom.app/r/${published.shareCode}`;
    await Share.share({
      message: t('events.shareMessage', { title: published.title, url }),
      url,
    });
  };

  if (published) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-published-screen">
        <Header title={t('events.liveTitle')} />
        <View style={{ flex: 1, padding: space[4], justifyContent: 'center', gap: space[4] }}>
          <EmptyState
            icon="check"
            title={t('events.liveHeading')}
            body={t('events.liveBody', { code: published.shareCode })}
          />
          <Button
            testID="event-share-btn"
            label={t('events.shareBtn')}
            variant="primary"
            fullWidth
            onPress={handleShare}
          />
          <Button
            testID="event-manage-btn"
            label={t('events.manageBtn')}
            variant="secondary"
            fullWidth
            onPress={() => router.replace(`/event/manage/${published.id}`)}
          />
          <Button
            label={t('events.doneBtn')}
            variant="ghost"
            fullWidth
            onPress={() => router.replace('/(tabs)/rides')}
          />
        </View>
      </SafeAreaView>
    );
  }
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-create-review">
      <Header title={t('events.step4Title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <SummaryCard draft={draft} />
        <EventPreview draft={draft} />

        {limitHit ? (
          <Card testID="event-host-limit-card">
            <View style={{ gap: space[2] }}>
              <AppText variant="label" tone="cautionInk">
                {t('events.hostLimitTitle')}
              </AppText>
              <AppText variant="body" tone="text2">
                {t('events.hostLimitBody')}
              </AppText>
            </View>
          </Card>
        ) : null}

        {publishCheck.ok ? (
          <Button
            testID="event-publish-btn"
            label={t('events.publishBtn')}
            variant="primary"
            fullWidth
            loading={busy}
            onPress={handlePublish}
          />
        ) : (
          <View style={{ gap: space[2] }}>
            <Button
              testID="event-publish-btn"
              label={t('events.publishBtn')}
              variant="primary"
              fullWidth
              disabled
              disabledReason={t(publishCheck.reasons[0] ?? 'events.completeRequired')}
              onPress={() => {}}
            />
            <AppText variant="caption" tone="text3" testID="event-publish-reasons">
              {publishCheck.reasons.map((reason) => t(reason)).join(' · ')}
            </AppText>
          </View>
        )}

        <Button
          testID="event-save-draft-btn"
          label={t('events.saveDraftBtn')}
          variant="secondary"
          fullWidth
          loading={busy}
          onPress={handleSaveDraft}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
