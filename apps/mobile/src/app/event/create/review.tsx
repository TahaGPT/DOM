/** Create ride — Step 4 Review (F4.1): the page as riders will see it, then Publish (or Save changes when editing). */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, useToast, blockedBy } from '@/design/components';
import { classifyEventError, publish, saveDraft, savePublishedEdit } from '@/features/events/api';
import { publishReasons, useCreateRide } from '@/features/events/createStore';
import { EventPreview } from '@/features/events/EventPreview';
import { WizardFrame } from '@/features/events/WizardFrame';

export default function Review() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { draft, set, editing, reset } = useCreateRide();
  const [busy, setBusy] = useState<'publish' | 'draft' | null>(null);
  const reasons = publishReasons(draft);

  const fail = (e: unknown) => toast.show({ message: t(`events.errors.${classifyEventError(e)}`), tone: 'error' });

  const onPublish = async () => {
    setBusy('publish');
    try {
      if (editing) {
        const { notes, notified } = await savePublishedEdit(editing, draft);
        reset();
        toast.show({ message: notes.length ? t(notified ? 'events.manage.editNotified' : 'events.manage.editSavedNotNotified', { n: notes.length }) : t('events.manage.editSaved'), tone: 'success' });
        router.replace(`/event/manage/${editing.id}`);
      } else {
        const rec = await publish(draft);
        reset();
        router.replace({ pathname: '/event/create/done', params: { id: rec.id, code: rec.shareCode, title: rec.title } });
      }
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const onSaveDraft = async () => {
    setBusy('draft');
    try {
      set({ id: await saveDraft(draft) });
      toast.show({ message: t('events.create.draftSaved'), tone: 'success' });
    } catch (e) {
      fail(e);
    } finally {
      setBusy(null);
    }
  };

  const blocked = blockedBy(reasons.length ? reasons.map((r) => t(`events.create.reasons.${r}`)).join(' ') : null);

  return (
    <WizardFrame
      step={4}
      title={t('events.create.reviewTitle')}
      testID="create-review"
      footer={
        <View style={{ gap: space[2] }}>
          <Button testID="publish" label={editing ? t('events.create.saveChanges') : t('events.create.publish')} fullWidth size="lg" loading={busy === 'publish'} onPress={() => void onPublish()} {...blocked} />
          {!editing && (
            <Button testID="save-draft" label={t('events.create.saveDraft')} variant="ghost" fullWidth loading={busy === 'draft'} onPress={() => void onSaveDraft()} {...blockedBy(draft.meet ? null : t('events.create.reasons.meet'))} />
          )}
        </View>
      }
    >
      {reasons.length > 0 && (
        <Card testID="publish-reasons">
          <View style={{ gap: space[2] }}>
            <AppText variant="label">{t('events.create.beforePublish')}</AppText>
            {reasons.map((r) => (
              <View key={r} style={{ flexDirection: 'row', gap: space[2], alignItems: 'center' }}>
                <Icon name="alert" size={16} color={c.cautionInk} />
                <AppText variant="caption" tone="text1" style={{ flex: 1 }}>{t(`events.create.reasons.${r}`)}</AppText>
              </View>
            ))}
          </View>
        </Card>
      )}
      <EventPreview draft={draft} />
    </WizardFrame>
  );
}
