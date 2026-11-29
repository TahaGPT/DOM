/**
 * EventPreview (F4.1, shared with F4.2 detail page):
 *   Renders the ride event card exactly as attendees will see it.
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Card, Divider } from '@/design/components';
import { useTheme } from '@/design/theme';
import type { EventDraft } from './createStore';

export function EventPreview({ draft }: { draft: EventDraft }) {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();

  const coverBg =
    draft.coverPreset === 'sunset'
      ? c.brand
      : draft.coverPreset === 'canyon'
        ? c.caution
        : draft.coverPreset === 'city'
          ? c.surface3
          : c.surface2;
  const coverTextTone =
    draft.coverPreset === 'sunset' || draft.coverPreset === 'canyon' ? 'onBrand' : 'text1';

  const startsDate = new Date(draft.startsAtIso);
  const dateLabel = Number.isNaN(startsDate.getTime())
    ? draft.startsAtIso
    : startsDate.toLocaleString(undefined, {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      });

  const distKm =
    typeof draft.distanceM === 'number' && draft.distanceM > 0 && !draft.skipRoute
      ? `${(draft.distanceM / 1000).toFixed(1)} km`
      : null;
  const durMin =
    typeof draft.durationS === 'number' && draft.durationS > 0 && !draft.skipRoute
      ? `${Math.round(draft.durationS / 60)} min`
      : null;

  return (
    <Card testID="event-preview-card">
      <View style={{ gap: space[3] }}>
        <View
          style={{
            backgroundColor: coverBg,
            borderRadius: radius.md,
            padding: space[4],
            gap: space[1],
          }}
        >
          <AppText variant="caption" tone={coverTextTone}>
            {dateLabel}
          </AppText>
          <AppText variant="h1" tone={coverTextTone}>
            {draft.title.trim() || t('events.untitled')}
          </AppText>
        </View>

        <View style={{ gap: space[1] }}>
          <AppText variant="caption" tone="text3">
            {t('events.meetLabel')}
          </AppText>
          <AppText variant="body">
            {draft.meetName.trim() || t('events.meetUnset')}
          </AppText>
        </View>

        {draft.destName.trim() ? (
          <View style={{ gap: space[1] }}>
            <AppText variant="caption" tone="text3">
              {t('events.destLabel')}
            </AppText>
            <AppText variant="body">
              {draft.destName.trim()}
              {distKm ? ` · ${distKm}` : ''}
              {durMin ? ` · ${durMin}` : ''}
            </AppText>
          </View>
        ) : null}

        <Divider />

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[3] }}>
          <View>
            <AppText variant="caption" tone="text3">
              {t('events.paceLabel')}
            </AppText>
            <AppText variant="label">{t(`events.pace.${draft.pace}`)}</AppText>
          </View>
          <View>
            <AppText variant="caption" tone="text3">
              {t('events.bikeClassLabel')}
            </AppText>
            <AppText variant="label">{t(`events.bikeClass.${draft.bikeClass}`)}</AppText>
          </View>
          <View>
            <AppText variant="caption" tone="text3">
              {t('events.capacityLabel')}
            </AppText>
            <AppText variant="label">
              {draft.capacity ? String(draft.capacity) : t('events.noLimit')}
            </AppText>
          </View>
          <View>
            <AppText variant="caption" tone="text3">
              {t('events.visibilityLabel')}
            </AppText>
            <AppText variant="label">{t(`events.visibility.${draft.visibility}`)}</AppText>
          </View>
        </View>

        {draft.rules.trim() ? (
          <>
            <Divider />
            <View style={{ gap: space[1] }}>
              <AppText variant="caption" tone="text3">
                {t('events.rulesLabel')}
              </AppText>
              <AppText variant="body" tone="text2">
                {draft.rules.trim()}
              </AppText>
            </View>
          </>
        ) : null}
      </View>
    </Card>
  );
}
