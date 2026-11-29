/**
 * Persistent collapsed summary card (F4.1):
 *   Shown at the top of Steps 2–4:
 *   "Sat 07:00 · Murree Breakfast Run · Meet: Shell Zero Point · 62 km"
 */
import { View } from 'react-native';
import { AppText, Card } from '@/design/components';
import { useTheme } from '@/design/theme';
import type { EventDraft } from './createStore';

export function formatSummaryLine(draft: EventDraft): string {
  const d = new Date(draft.startsAtIso);
  const day = Number.isNaN(d.getTime())
    ? 'TBD'
    : d.toLocaleDateString(undefined, { weekday: 'short' });
  const hh = Number.isNaN(d.getTime()) ? '--' : String(d.getHours()).padStart(2, '0');
  const mm = Number.isNaN(d.getTime()) ? '--' : String(d.getMinutes()).padStart(2, '0');
  const timePart = `${day} ${hh}:${mm}`;

  const titlePart = draft.title.trim() || 'Untitled ride';
  const meetPart = draft.meetName.trim() ? `Meet: ${draft.meetName.trim()}` : null;
  const distPart =
    typeof draft.distanceM === 'number' && draft.distanceM > 0 && !draft.skipRoute
      ? `${Math.round(draft.distanceM / 1000)} km`
      : null;

  return [timePart, titlePart, meetPart, distPart].filter(Boolean).join(' · ');
}

export function SummaryCard({ draft }: { draft: EventDraft }) {
  const { space } = useTheme();
  return (
    <Card testID="event-summary-card">
      <View style={{ gap: space[1] }}>
        <AppText variant="caption" tone="brandInk" numberOfLines={2} testID="event-summary-line">
          {formatSummaryLine(draft)}
        </AppText>
      </View>
    </Card>
  );
}
