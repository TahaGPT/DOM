/** The ride page as attendees will see it (F4.1 review step; reused by the F4.2 detail page). */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Chip, Icon, StatusPill } from '@/design/components';
import { Cover } from './covers';
import { formatWhen } from './editDiff';
import { formatDuration, formatKm } from './routing';
import type { EventDraft, EventStatus } from './types';

export function EventPreview({ draft, status }: { draft: EventDraft; status?: EventStatus }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  return (
    <View style={{ gap: space[3] }} testID="event-preview">
      <Cover preset={draft.coverPreset} path={draft.coverPath} testID="event-cover" />
      {status === 'cancelled' && <StatusPill tone="sos" icon="error" label={t('events.status.cancelled')} />}
      {status === 'live' && <StatusPill tone="ok" icon="live" label={t('events.status.live')} />}
      <AppText variant="h1" accessibilityRole="header">
        {draft.title.trim() || t('events.create.untitled')}
      </AppText>
      <Row icon="calendar" text={formatWhen(draft.startsAt)} />
      {draft.meet && <Row icon="location" text={t('events.preview.meet', { place: draft.meet.label })} />}
      {draft.dest && <Row icon="route" text={t('events.preview.dest', { place: draft.dest.label })} />}
      {draft.route && (
        <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
          <Chip label={formatKm(draft.route.distanceM)} icon="route" />
          <Chip label={formatDuration(draft.route.durationS)} icon="bike" />
        </View>
      )}
      {!draft.route && draft.meet && <AppText variant="caption" tone="text3">{t('events.preview.noRoute')}</AppText>}
      <Card>
        <View style={{ gap: space[2] }}>
          <AppText variant="label">{t(`events.pace.${draft.pace}`)}</AppText>
          <AppText variant="caption" tone="text2">{t(`events.paceHelp.${draft.pace}`)}</AppText>
          <AppText variant="caption" tone="text2">
            {t(`events.bikeClass.${draft.bikeClass}`)} · {draft.capacity ? t('events.preview.capacity', { n: draft.capacity }) : t('events.preview.noLimit')}
          </AppText>
          <AppText variant="caption" tone="text2">
            {t(`events.visibility.${draft.visibility}`)}
            {draft.approvalRequired ? ` · ${t('events.preview.approval')}` : ''}
          </AppText>
        </View>
      </Card>
      {draft.rules.trim() ? (
        <Card>
          <View style={{ gap: space[1] }}>
            <AppText variant="label">{t('events.preview.rules')}</AppText>
            <AppText variant="body" tone="text2">{draft.rules.trim()}</AppText>
          </View>
        </Card>
      ) : null}
    </View>
  );

  function Row({ icon, text }: { icon: 'calendar' | 'location' | 'route'; text: string }) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Icon name={icon} size={18} color={c.text2} />
        <AppText variant="body" tone="text2" style={{ flex: 1 }}>{text}</AppText>
      </View>
    );
  }
}
