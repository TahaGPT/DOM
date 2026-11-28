/**
 * HudStats (F2.2) — central stats panel of the RideMode HUD.
 *
 * Shows: speed (hud.xl, 140pt), distance (hud.l), moving time (hud.l).
 * Updates at most 1 Hz through throttling.
 *
 * HCI: ≤ 3 info zones; one huge number; single accessible summary (Divided attention, Week 2).
 * Text on orange/brand background uses onBrand (black) token — ESLint enforced.
 */
import { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { HudNumber, AppText } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';
import type { RideStats } from '@dom/engine/ride';

function formatMovingTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function HudStats() {
  const { t } = useTranslation('common');
  const { space } = useTheme();

  const liveStats = useRideStore((s) => s.stats);
  const liveSpeed = useRideStore((s) => s.lastFix?.speed ?? 0); // m/s

  // Throttle to 1 Hz
  const [stats, setStats] = useState<RideStats>(liveStats);
  const [speedKmh, setSpeedKmh] = useState(() => Math.round(liveSpeed * 3.6));
  const lastUpdate = useRef(0);

  useEffect(() => {
    const now = Date.now();
    if (now - lastUpdate.current >= 1000) {
      lastUpdate.current = now;
      setStats(liveStats);
      setSpeedKmh(Math.round(liveSpeed * 3.6));
    }
  }, [liveStats, liveSpeed]);

  const distKm = (stats.distanceM / 1000).toFixed(1);
  const movingTime = formatMovingTime(stats.movingMs);

  // Single accessible summary label for screen readers (spec §7, test §9)
  const a11yLabel = `${t('ridemode.speedSummary', { speed: speedKmh })}, ${t('ridemode.distanceSummary', { km: distKm })}, ${t('ridemode.timeSummary', { time: movingTime })}`;

  return (
    <View
      style={[styles.root, { gap: space[4] }]}
      accessible
      accessibilityLabel={a11yLabel}
      importantForAccessibility="yes"
      testID="hud-stats"
    >
      {/* Speed — biggest element, 140pt */}
      <HudNumber
        value={String(speedKmh)}
        unit={t('ridemode.speed')}
        size="xl"
        accessibilityLabel="" /* parent handles a11y */
      />

      {/* Distance + Moving time row */}
      <View
        style={[styles.row, { gap: space[6] }]}
        importantForAccessibility="no-hide-descendants"
      >
        <View style={styles.col}>
          <HudNumber value={distKm} unit="km" size="l" accessibilityLabel="" />
          <AppText variant="caption" tone="text2">
            {t('ridemode.distance')}
          </AppText>
        </View>
        <View style={styles.col}>
          <HudNumber value={movingTime} size="l" accessibilityLabel="" />
          <AppText variant="caption" tone="text2">
            {t('ridemode.movingTime')}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', flex: 1, justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center' },
  col: { alignItems: 'center' },
});

