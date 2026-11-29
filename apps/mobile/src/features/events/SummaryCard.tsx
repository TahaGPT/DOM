/** Persistent summary shown on wizard steps 2–4 (F4.1): what you've chosen so far, so nothing has to be remembered. */
import type { TFunction } from 'i18next';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Card, Icon } from '@/design/components';
import { formatWhen } from './editDiff';
import { formatKm } from './routing';
import type { EventDraft } from './types';

export function summaryLine(d: EventDraft, t: TFunction): string {
  const parts = [formatWhen(d.startsAt), d.title.trim() || t('events.create.untitled')];
  if (d.meet) parts.push(t('events.summary.meet', { place: d.meet.label }));
  if (d.route) parts.push(formatKm(d.route.distanceM));
  return parts.join(' · ');
}

export function SummaryCard({ draft }: { draft: EventDraft }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  return (
    <Card testID="event-summary-card">
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <Icon name="route" size={18} color={c.brandInk} />
        <AppText variant="caption" tone="text2" style={{ flex: 1 }} accessibilityLabel={t('events.summary.a11y', { summary: summaryLine(draft, t) })}>
          {summaryLine(draft, t)}
        </AppText>
      </View>
    </Card>
  );
}
