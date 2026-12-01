/**
 * What the assistant (or the safety rules) concluded (F6.4). Urgency is words + icon + colour. "Stop riding" is a banner that
 * comes first and offers nothing to try at home. Possible causes are always "areas to check", never a diagnosis.
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill } from '@/design/components';
import type { AssessmentReply } from './types';

const ICON = { check_soon: 'clock', inspect_before_riding: 'alert', stop_now: 'sos' } as const;
const TONE = { check_soon: 'caution', inspect_before_riding: 'caution', stop_now: 'sos' } as const;

export function AssessmentCard({ reply, reminderLabel, onFind, onHelp, onReminder }: {
  reply: AssessmentReply;
  /** the maintenance item the assistant suggests a reminder for (already translated), or null */
  reminderLabel: string | null;
  onFind: (provider: 'tyre' | 'mechanic') => void;
  onHelp: () => void;
  onReminder: () => void;
}) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const stop = reply.urgency === 'stop_now';
  return (
    <Card testID="assessment-card" style={{ gap: space[3], borderColor: stop ? c.sos : c.border }}>
      <StatusPill testID="urgency" tone={TONE[reply.urgency]} icon={ICON[reply.urgency]} label={t(`ai.urgency.${reply.urgency}`)} />
      {stop && (
        <View testID="safety-banner" accessibilityRole="alert" style={{ gap: space[1] }}>
          <AppText variant="h2">{t('ai.stopTitle')}</AppText>
          <AppText variant="body" tone="text2">{t('ai.stopBody')}</AppText>
        </View>
      )}
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('ai.areas')}</AppText>
        {reply.areas.map((a, i) => (
          <View key={a.title} testID={`area-${i}`} style={{ gap: 2 }}>
            <AppText variant="body">{`${i + 1}. ${a.title}`}</AppText>
            <AppText variant="caption" tone="text2">{a.why}</AppText>
          </View>
        ))}
      </View>
      {!stop && reply.self_checks.length > 0 && (
        <View style={{ gap: space[1] }} testID="self-checks">
          <AppText variant="label" tone="text2">{t('ai.selfChecks')}</AppText>
          {reply.self_checks.map((s) => (
            <AppText key={s} variant="body">{`• ${s}`}</AppText>
          ))}
        </View>
      )}
      {reply.provider_type !== 'none' && (
        <View style={{ gap: space[2] }}>
          <AppText variant="label" tone="text2">{t('ai.whoToSee')}</AppText>
          <AppText variant="body">{reply.provider_type === 'tyre' ? t('ai.tyreShop') : t('ai.mechanic')}</AppText>
          <Button testID="find-nearby" label={t('ai.findNearby')} icon="location" fullWidth onPress={() => onFind(reply.provider_type as 'tyre' | 'mechanic')} />
        </View>
      )}
      {stop && <Button testID="get-help" label={t('ai.callHelp')} variant="secondary" fullWidth onPress={onHelp} />}
      {reminderLabel && !stop && <Button testID="suggest-reminder" label={t('ai.reminderOffer', { type: reminderLabel })} variant="secondary" fullWidth onPress={onReminder} />}
      {reply.source === 'rules' && <AppText variant="caption" tone="text3" testID="rules-note">{t('ai.rulesNote')}</AppText>}
      <AppText variant="caption" tone="text3" testID="ai-disclaimer">{t('ai.disclaimer')}</AppText>
    </Card>
  );
}
