/**
 * Strava-inspired 2-column Bento row (Weekly Goal SVG Ring + Best Ride / All-Time)
 * and M–S Weekly Riding Log Bubble Strip derived purely from local/merged ride activities.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '@/design/theme';
import { AppText, Card, Icon } from '@/design/components';
import type { LocalActivitySummary } from '@/features/ride/rideStorage';
import { km, periodTotals } from './rideStats';

const DAY_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'] as const;
const PKT_MS = 5 * 3600_000;
const DAY_MS = 86_400_000;
const WEEKLY_RIDE_GOAL = 4;

type DayBubble = { label: string; distanceM: number; rides: number };

function weekDays(rides: LocalActivitySummary[], nowMs: number): DayBubble[] {
  const pkt = new Date(nowMs + PKT_MS);
  const sinceMon = (pkt.getUTCDay() + 6) % 7;
  const monStart = Date.UTC(pkt.getUTCFullYear(), pkt.getUTCMonth(), pkt.getUTCDate() - sinceMon);
  const days: DayBubble[] = DAY_LETTERS.map((label) => ({ label, distanceM: 0, rides: 0 }));

  for (const r of rides) {
    if (r.simulated) continue;
    const t = new Date(r.startedAt).getTime() + PKT_MS;
    const idx = Math.floor((t - monStart) / DAY_MS);
    if (idx >= 0 && idx < 7) {
      days[idx]!.distanceM += r.distanceM;
      days[idx]!.rides += 1;
    }
  }
  return days;
}

export function WeeklyBentoCards({ rides, now }: { rides: LocalActivitySummary[]; now?: number }) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [started] = useState(() => Date.now());
  const clock = now ?? started;

  const period = useMemo(() => periodTotals(rides, clock), [rides, clock]);
  const days = useMemo(() => weekDays(rides, clock), [rides, clock]);
  const maxDayM = useMemo(() => Math.max(...days.map((d) => d.distanceM), 1), [days]);

  const weekRides = period.week.rides;
  const progress = Math.min(1, weekRides / WEEKLY_RIDE_GOAL);
  const ringR = 22;
  const circ = 2 * Math.PI * ringR;
  const strokeDashoffset = circ * (1 - progress);

  return (
    <View style={{ gap: space[3] }}>
      {/* Strava 2-column Bento row: Goals ring + All-Time / Longest */}
      <View style={styles.bentoRow}>
        <Card
          onPress={() => router.push('/you/stats')}
          style={[styles.bentoCard, { gap: space[2] }]}
          testID="bento-goal-card"
        >
          <View style={styles.bentoTop}>
            <AppText variant="label" tone="text1">{t('stats.thisWeek')}</AppText>
            <Icon name="chevron" size={16} color={c.text3} />
          </View>
          <View style={styles.ringWrap}>
            <Svg width={56} height={56}>
              <Circle cx={28} cy={28} r={ringR} stroke={c.surface3} strokeWidth={4} fill="none" />
              <Circle
                cx={28}
                cy={28}
                r={ringR}
                stroke={weekRides > 0 ? c.ok : c.chart1}
                strokeWidth={4}
                fill="none"
                strokeDasharray={`${circ} ${circ}`}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                transform="rotate(-90 28 28)"
              />
            </Svg>
            <View style={styles.ringIcon} pointerEvents="none">
              <Icon name="bike" size={18} color={c.text1} />
            </View>
          </View>
          <View>
            <AppText variant="h2" style={styles.tabular}>{t('stats.km', { n: km(period.week.distanceM) })}</AppText>
            <AppText variant="caption" tone="text2">
              {`${weekRides}/${WEEKLY_RIDE_GOAL} ${t('stats.rides').toLowerCase()}`}
            </AppText>
          </View>
        </Card>

        <Card
          ambient
          onPress={() => router.push('/you/stats')}
          style={[styles.bentoCard, { gap: space[2] }]}
          testID="bento-best-card"
        >
          <View style={styles.bentoTop}>
            <AppText variant="label" tone="text1">{t('stats.allTime')}</AppText>
            <Icon name="chevron" size={16} color={c.text3} />
          </View>
          <View style={{ gap: 2 }}>
            <AppText variant="h1" tone="brandInk" style={styles.tabular}>
              {String(km(period.allTime.distanceM))}
            </AppText>
            <AppText variant="caption" tone="text2">{`km · ${t('stats.ridesN', { count: period.allTime.rides })}`}</AppText>
          </View>
          <View style={{ gap: 1 }}>
            <AppText variant="caption" tone="text3">{t('stats.longest')}</AppText>
            <AppText variant="label" tone="text1" style={styles.tabular}>
              {t('stats.km', { n: km(period.longestM) })}
            </AppText>
          </View>
        </Card>
      </View>

      {/* Strava Weekly Log M–S bubble strip */}
      <Card onPress={() => router.push('/(tabs)/rides')} style={{ gap: space[3] }} testID="bento-week-log">
        <View style={styles.bentoTop}>
          <AppText variant="label" tone="text1">{t('stats.thisWeek')}</AppText>
          <View style={styles.logTotal}>
            <AppText variant="caption" tone="text2" style={styles.tabular}>
              {t('stats.km', { n: km(period.week.distanceM) })}
            </AppText>
            <Icon name="chevron" size={16} color={c.text3} />
          </View>
        </View>
        <View style={styles.daysRow}>
          {days.map((d, idx) => {
            const active = d.distanceM > 0;
            const ratio = active ? d.distanceM / maxDayM : 0;
            const diameter = active ? Math.round(26 + ratio * 16) : 10;
            return (
              <View key={`${d.label}-${idx}`} style={styles.dayCol}>
                <AppText variant="caption" tone={active ? 'text1' : 'text3'}>
                  {d.label}
                </AppText>
                <View style={styles.bubbleSlot}>
                  <View
                    style={[
                      styles.bubble,
                      {
                        width: diameter,
                        height: diameter,
                        borderRadius: diameter / 2,
                        backgroundColor: active ? c.brand : c.surface3,
                        opacity: active ? 0.94 : 0.65,
                      },
                    ]}
                  >
                    {active && diameter >= 30 ? (
                      <AppText variant="caption" tone="onBrand" style={styles.bubbleKm}>
                        {km(d.distanceM)}
                      </AppText>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          })}
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  bentoRow: { flexDirection: 'row', gap: 12 },
  bentoCard: { flex: 1, justifyContent: 'space-between', minHeight: 152 },
  bentoTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  ringWrap: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  ringIcon: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  logTotal: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  daysRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  bubbleSlot: { height: 44, alignItems: 'center', justifyContent: 'center' },
  bubble: { alignItems: 'center', justifyContent: 'center' },
  bubbleKm: { fontSize: 10, fontWeight: '700' },
  tabular: { fontVariant: ['tabular-nums'] },
});
