/**
 * The Wrapped story (F7.5): six cards, one fact each, moved with Next / Back buttons (no auto-advance, no timing to beat, works
 * with a screen reader). The share text is plain: the same facts, no speed, no ranking.
 */
import { useState } from 'react';
import { Share, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, HudNumber, blockedBy } from '@/design/components';
import type { Wrapped } from './wrapped';

export const CARDS = 6;

export function shareTextOf(w: Wrapped, t: (k: string, o?: Record<string, unknown>) => string): string {
  return t('wrapped.shareText', { year: w.year, km: w.km, rides: w.rides, hours: w.hours, days: w.activeDays });
}

export function WrappedStory({ wrapped: w }: { wrapped: Wrapped }) {
  const { t, i18n } = useTranslation();
  const { space } = useTheme();
  const [i, setI] = useState(0);
  const dayText = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString(i18n.language === 'ur' ? 'ur-PK' : 'en-GB', { day: 'numeric', month: 'long' });

  const card = (() => {
    switch (i) {
      case 0: return { big: String(w.year), unit: '', line: t('wrapped.c0', { year: w.year }) };
      case 1: return { big: String(Math.round(w.km)), unit: 'km', line: t('wrapped.c1', { avg: w.avgKmPerRide }) };
      case 2: return { big: String(w.rides), unit: t('wrapped.ridesUnit', { count: w.rides }), line: t('wrapped.c2', { hours: w.hours, days: w.activeDays }) };
      case 3: return w.longest ? { big: String(Math.round(w.longest.km)), unit: 'km', line: t('wrapped.c3', { date: dayText(w.longest.day) }) } : { big: '–', unit: '', line: t('wrapped.c3none') };
      case 4: return w.busiestMonth ? { big: t(`wrapped.months.${w.busiestMonth.month}`), unit: '', line: t('wrapped.c4', { km: Math.round(w.busiestMonth.km) }) } : { big: '–', unit: '', line: t('wrapped.c4none') };
      default: return { big: String(w.longestStreak), unit: t('wrapped.daysUnit', { count: w.longestStreak }), line: t('wrapped.c5') };
    }
  })();
  const last = i === CARDS - 1;

  return (
    <View style={{ gap: space[4] }} testID="wrapped-story">
      <Card variant="glow" testID={`wrapped-card-${i}`} accessibilityLabel={`${card.big} ${card.unit}. ${card.line}`} style={{ minHeight: 280, justifyContent: 'center', alignItems: 'center', gap: space[3] }}>
        <HudNumber value={card.big} unit={card.unit || undefined} size="l" accessibilityLabel={`${card.big} ${card.unit}`} />
        <AppText variant="body" align="center" testID="wrapped-line">{card.line}</AppText>
      </Card>
      <AppText variant="caption" tone="text2" align="center" testID="wrapped-progress">{t('wrapped.progress', { n: i + 1, total: CARDS })}</AppText>
      <View style={{ flexDirection: 'row', gap: space[3] }}>
        <View style={{ flex: 1 }}><Button testID="wrapped-back" label={t('wrapped.back')} variant="secondary" fullWidth {...blockedBy(i === 0 ? t('wrapped.atStart') : null)} onPress={() => setI((n) => Math.max(0, n - 1))} /></View>
        <View style={{ flex: 1 }}>{last ? <Button testID="wrapped-share" label={t('wrapped.share')} icon="route" fullWidth onPress={() => void Share.share({ message: shareTextOf(w, t as never) }).catch(() => {})} /> : <Button testID="wrapped-next" label={t('wrapped.next')} fullWidth onPress={() => setI((n) => Math.min(CARDS - 1, n + 1))} />}</View>
      </View>
      {last && <AppText variant="caption" tone="text2" align="center">{t('wrapped.rideSafe')}</AppText>}
    </View>
  );
}
