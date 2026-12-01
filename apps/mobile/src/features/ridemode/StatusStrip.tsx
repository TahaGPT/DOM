/**
 * StatusStrip (F2.2).
 * Shows: ● REC + elapsed, GPS accuracy pill, battery%, sharing pill slot, SIMULATION badge.
 *
 * HCI: status is always colour + icon + label (never colour alone, Week 2).
 * Long-press toggles Sun mode (via ThemeProvider.setRideSun).
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, View, type GestureResponderEvent } from 'react-native';
import * as Battery from 'expo-battery';
import { useTranslation } from 'react-i18next';
import { colors as tokenColors } from '@dom/tokens';
import { useTheme } from '@/design/theme';
import { AppText, Icon } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';
import { LivePill } from '@/features/convoy/LivePill';

function formatElapsed(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function gpsColor(acc: number, isDark: boolean): string {
  if (acc <= 10) return isDark ? tokenColors.dark.ok : tokenColors.sun.ok;
  if (acc <= 30) return isDark ? tokenColors.dark.caution : tokenColors.sun.caution;
  return isDark ? tokenColors.dark.sos : tokenColors.sun.sos;
}

function gpsLabel(acc: number): string {
  if (acc <= 10) return 'GPS';
  if (acc <= 30) return `~${Math.round(acc)}m`;
  return `${Math.round(acc)}m`;
}

export type StatusStripProps = {
  onLongPress?: (layout: { x: number; y: number }) => void;
};

export function StatusStrip({ onLongPress }: StatusStripProps) {
  const { t } = useTranslation('common');
  const { colors: c, name: themeName, space } = useTheme();
  // one selector per value: a selector that builds a new object on every call makes zustand 5 re-render forever
  const stats = useRideStore((s) => s.stats);
  const lastFix = useRideStore((s) => s.lastFix);
  const simulated = useRideStore((s) => s.simulated);

  const [battPct, setBattPct] = useState<number | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return; // no battery API in the browser build
    let sub: Battery.Subscription | null = null;
    Battery.getBatteryLevelAsync()
      .then((lvl) => setBattPct(Math.round(lvl * 100)))
      .catch(() => {});
    sub = Battery.addBatteryLevelListener(({ batteryLevel }) => {
      setBattPct(Math.round(batteryLevel * 100));
    });
    return () => sub?.remove();
  }, []);

  const acc = lastFix?.acc ?? 999;
  const isDark = themeName === 'dark';

  const handleLongPress = (e: GestureResponderEvent) => {
    if (!onLongPress) return;
    onLongPress({ x: e.nativeEvent.pageX ?? 0, y: e.nativeEvent.pageY ?? 0 });
  };

  return (
    <View>
    <Pressable
      onLongPress={handleLongPress}
      delayLongPress={600}
      accessibilityLabel={t('ridemode.sunMode')}
      accessibilityHint={t('ridemode.sunModeHint')}
      testID="status-strip"
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingHorizontal: space[4],
          paddingVertical: space[2],
          gap: space[3],
          backgroundColor: c.surface,
        }}
      >
        {/* REC dot + elapsed */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[1] }}>
          <AppText variant="caption" style={{ color: tokenColors.dark.sos }}>
            {'●'}
          </AppText>
          <AppText variant="caption" tone="text1" testID="strip-elapsed">
            {`REC ${formatElapsed(stats.elapsedMs)}`}
          </AppText>
        </View>

        <View style={{ flex: 1 }} />

        {/* GPS accuracy */}
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}
          accessibilityLabel={`GPS accuracy ${Math.round(acc)} metres`}
        >
          <Icon
            name={acc <= 10 ? 'check' : acc <= 30 ? 'alert' : 'error'}
            size={12}
            color={gpsColor(acc, isDark)}
          />
          <AppText variant="caption" style={{ color: gpsColor(acc, isDark) }} testID="strip-gps">
            {gpsLabel(acc)}
          </AppText>
        </View>

        {/* Battery */}
        {battPct !== null && (
          <AppText variant="caption" tone="text2" testID="strip-battery">
            {`🔋 ${battPct}%`}
          </AppText>
        )}

        {/* SIMULATION badge — dev only */}
        {process.env.EXPO_PUBLIC_APP_ENV !== 'prod' && simulated && (
          <View
            style={{
              backgroundColor: tokenColors.dark.caution,
              borderRadius: 4,
              paddingHorizontal: 6,
              paddingVertical: 2,
            }}
            testID="sim-badge"
            accessibilityLabel="Simulation mode"
          >
            <AppText variant="caption" style={{ color: tokenColors.dark.onCaution }}>
              {t('ridemode.simBadge')}
            </AppText>
          </View>
        )}
      </View>
    </Pressable>
    <LivePill />
    </View>
  );
}
