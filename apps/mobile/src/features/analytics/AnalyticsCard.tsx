/**
 * "Ride analytics" on a ride (F7.5): max lean left and right, the corners, hard brakes and accelerations, and a smoothness score.
 * Every number is marked ≈ and the card says it is an estimate from the GPS track. A ride without enough detail, or recorded
 * before this existed, says so instead of showing numbers. The framing is smoothness, not speed: there is no ranking anywhere.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, SectionHeader, StatusPill } from '@/design/components';
import type { PointEvent, RideAnalytics } from './types';

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
export const TOP_CORNERS = 5;

export function hardBrakeMarks(a: RideAnalytics | null, label: string): { lat: number; lng: number; label: string }[] {
  return (a?.quality !== 'unavailable' ? (a?.hardBrakes ?? []) : []).map((e) => ({ lat: e.lat, lng: e.lng, label }));
}

export function AnalyticsCard({ analytics }: { analytics: RideAnalytics | null }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const [how, setHow] = useState(false);

  if (!analytics) {
    return (
      <Card testID="analytics-card" style={{ gap: space[2] }}>
        <AppText variant="h2" accessibilityRole="header">{t('analytics.title')}</AppText>
        <AppText variant="body" tone="text2" testID="analytics-none">{t('analytics.noData')}</AppText>
      </Card>
    );
  }
  if (analytics.quality === 'unavailable') {
    return (
      <Card testID="analytics-card" style={{ gap: space[2] }}>
        <AppText variant="h2" accessibilityRole="header">{t('analytics.title')}</AppText>
        <AppText variant="body" tone="text2" testID="analytics-unavailable">{t('analytics.unavailable')}</AppText>
      </Card>
    );
  }

  const top = [...analytics.corners].sort((x, y) => y.leanDeg - x.leanDeg).slice(0, TOP_CORNERS);
  const eventLine = (key: 'analytics.brakeLine' | 'analytics.accelLine', e: PointEvent) => t(key, { time: mmss(e.atS), from: e.startKmh, delta: Math.abs(e.deltaKmh), s: Math.round(e.durationS) });
  const s = analytics.smoothness;
  const none = t('analytics.none');

  return (
    <Card testID="analytics-card" style={{ gap: space[3] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="h2" accessibilityRole="header">{t('analytics.title')}</AppText>
        <StatusPill tone="neutral" icon="info" label={t('analytics.estimate')} />
      </View>
      {analytics.quality === 'limited' && <StatusPill testID="analytics-limited" tone="caution" icon="alert" label={t('analytics.limited')} />}

      <View style={{ gap: space[1] }}>
        <AppText variant="label">{t('analytics.maxLean')}</AppText>
        <AppText variant="body" testID="analytics-lean">
          {t('analytics.maxLeanLine', { l: analytics.maxLeanL != null ? `≈ ${analytics.maxLeanL}°` : none, r: analytics.maxLeanR != null ? `≈ ${analytics.maxLeanR}°` : none })}
        </AppText>
      </View>

      {s ? (
        <View style={{ gap: space[1] }}>
          <AppText variant="label">{t('analytics.smoothness')}</AppText>
          <AppText variant="h2" testID="analytics-smoothness">{t('analytics.score', { score: s.score })}</AppText>
          <Button testID="analytics-how-toggle" label={how ? t('analytics.hideHow') : t('analytics.how')} variant="ghost" size="md" onPress={() => setHow((v) => !v)} />
          {how && <AppText variant="caption" tone="text2" testID="analytics-how">{t('analytics.howBody', { brake: s.brakePenalty, accel: s.accelPenalty, harsh: s.harshPenalty })}</AppText>}
        </View>
      ) : (
        <AppText variant="caption" tone="text2" testID="analytics-noscore">{t('analytics.noScore')}</AppText>
      )}

      <SectionHeader title={t('analytics.brakesTitle', { count: analytics.hardBrakes.length })} />
      {analytics.hardBrakes.length === 0 ? <AppText variant="body" tone="text2">{t('analytics.noBrakes')}</AppText> : analytics.hardBrakes.slice(0, 8).map((e, i) => <AppText key={`b${i}`} variant="body" testID={`analytics-brake-${i}`}>{eventLine('analytics.brakeLine', e)}</AppText>)}

      <SectionHeader title={t('analytics.accelsTitle', { count: analytics.hardAccels.length })} />
      {analytics.hardAccels.length === 0 ? <AppText variant="body" tone="text2">{t('analytics.noAccels')}</AppText> : analytics.hardAccels.slice(0, 8).map((e, i) => <AppText key={`a${i}`} variant="body" testID={`analytics-accel-${i}`}>{eventLine('analytics.accelLine', e)}</AppText>)}

      <SectionHeader title={t('analytics.cornersTitle', { count: analytics.corners.length })} />
      {top.length === 0 ? <AppText variant="body" tone="text2" testID="analytics-no-corners">{t('analytics.noCorners')}</AppText> : top.map((c, i) => (
        <AppText key={`c${i}`} variant="body" testID={`analytics-corner-${i}`}>
          {t('analytics.cornerLine', { n: i + 1, lean: c.leanDeg, dir: t(c.direction === 'L' ? 'analytics.left' : 'analytics.right'), entry: c.entryKmh, s: c.durationS, time: mmss(c.atS) })}
        </AppText>
      ))}

      <AppText variant="caption" tone="text3" testID="analytics-note">{t('analytics.note')}</AppText>
    </Card>
  );
}
