/**
 * One ride in the feed (F7.1): who → route → three stats → one Rev button. Rev is the only social action (no comments).
 * The Rev button shows an icon, the count and the word "Rev", and its state is read out; the colour is never the only signal.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Avatar, Button, Card, Divider, MetricCell, useOptionalToast } from '@/design/components';
import { formatDuration } from '@/features/activity/totals';
import { agoOf, kmText } from './format';
import { RouteDrawing } from './RouteDrawing';
import { setRev } from './api';
import { toggleRev } from './revs';
import type { RideCard } from './types';

export function useAgoText() {
  const { t } = useTranslation();
  return (iso: string): string => {
    const a = agoOf(iso);
    if (a.unit === 'now') return t('social.ago.now');
    if (a.unit === 'date') return new Date(iso).toLocaleDateString();
    return t(`social.ago.${a.unit}`, { count: a.count });
  };
}

export function FeedCard({ card, onChange, send = setRev }: { card: RideCard; onChange?: (c: RideCard) => void; send?: typeof setRev }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useOptionalToast();
  const ago = useAgoText();
  const [state, setState] = useState({ revved: card.revved, revCount: card.revCount });
  const [busy, setBusy] = useState(false);
  const title = card.title?.trim() || t('social.untitled');

  async function onRev() {
    if (busy) return;
    setBusy(true);
    await toggleRev(
      state,
      (s) => { setState(s); onChange?.({ ...card, ...s }); },
      (on) => send(card.id, on),
      () => toast?.show({ message: t('social.revFailed'), tone: 'error' }),
    );
    setBusy(false);
  }

  const summary = t('social.cardLabel', { name: card.name, title, distance: kmText(card.distanceM), time: formatDuration(card.movingS), revs: t('social.revsCount', { count: state.revCount }) });

  return (
    <Card testID={`feed-card-${card.id}`}>
      <View style={{ gap: space[3] }}>
        <View style={styles.headerRow}>
          <Avatar name={card.name} size={40} />
          <View style={styles.headerMeta}>
            <AppText variant="label" onPress={() => router.push({ pathname: '/rider/[id]', params: { id: card.userId } })} accessibilityRole="link" testID={`feed-name-${card.id}`}>{card.name}</AppText>
            <AppText variant="caption" tone="text2">{ago(card.startedAt)}</AppText>
          </View>
        </View>
        {/* one spoken summary of the ride; the name link and the Rev button stay separate so a screen reader can reach them */}
        <View accessible accessibilityLabel={summary} testID={`feed-summary-${card.id}`} style={{ gap: space[3] }}>
          <AppText variant="h2" accessibilityRole="header">{title}</AppText>
          {card.route && <RouteDrawing route={card.route} accessibilityLabel={t('social.routeLabel', { name: card.name })} />}
          <View style={styles.statRow}>
            <MetricCell label={t('social.distance')} value={kmText(card.distanceM)} />
            <MetricCell label={t('social.time')} value={formatDuration(card.movingS)} />
            <MetricCell label={t('social.avgSpeed')} value={`${Math.round(card.avgKmh)} km/h`} />
          </View>
        </View>
        <Divider />
        <View style={styles.footerRow}>
          <AppText variant="caption" tone="text2" testID={`rev-count-${card.id}`}>{t('social.revsCount', { count: state.revCount })}</AppText>
          {card.isMine ? null : (
            <Button
              testID={`rev-${card.id}`}
              label={state.revved ? t('social.revved') : t('social.rev')}
              icon="bike"
              variant={state.revved ? 'primary' : 'secondary'}
              size="md"
              pill
              accessibilityHint={state.revved ? t('social.revvedHint', { name: card.name }) : t('social.revHint', { name: card.name })}
              onPress={onRev}
            />
          )}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerMeta: { flex: 1, gap: 2 },
  statRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  footerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 40 },
});
