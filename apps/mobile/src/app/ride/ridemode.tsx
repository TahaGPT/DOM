/**
 * RideMode HUD screen (F2.2).
 *
 * Full-screen, no tab bar, true-black background (OLED-friendly, distinct mode look).
 * 3-panel horizontal pager: Stats (default) · Convoy · Map (placeholder until F2.5/F4.5).
 * Keeps screen awake (expo-keep-awake) while mounted.
 * Sun mode toggle via long-press on status strip.
 * Rain lock: when enabled, non-designated areas use pointerEvents="none";
 *   only SOS hold and Stop hold accept presses (plus GestureDetector in F2.3).
 *
 * HCI: Mode clarity — no tab bar, black HUD, orange accent; glanceable in half a second (§3).
 */
import { useCallback, useState } from 'react';
import { Platform, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useKeepAwake } from 'expo-keep-awake';
import { useTheme } from '@/design/theme';
import { AppText, SosButton } from '@/design/components';
import { StatusStrip } from '@/features/ridemode/StatusStrip';
import { HudStats } from '@/features/ridemode/HudStats';
import { ConvoyBar, type ConvoyViewModel } from '@/features/ridemode/ConvoyBar';
import { AlertProvider } from '@/features/ridemode/AlertLayer';
import { HintChips } from '@/features/ridemode/HintChips';
import { StopHold } from '@/features/ridemode/StopHold';

/** Thin placeholder for the map panel (MapLibre introduced in F2.5). */
function MapPanel() {
  const { t } = useTranslation('common');
  return (
    <View style={[styles.panel, styles.centre]}>
      <AppText variant="label" tone="text3">{t('ridemode.mapComingSoon')}</AppText>
    </View>
  );
}

/** Solo convoy placeholder. Real data injected in F4.5. */
const SOLO_CONVOY: ConvoyViewModel = { mode: 'solo' };

export type RideModeHudProps = {
  initialRainLock?: boolean;
};

export function RideModeHud({ initialRainLock = false }: RideModeHudProps) {
  const { colors: c, setRideSun, name: themeName } = useTheme();
  const { t } = useTranslation('common');

  const [activePanel, setActivePanel] = useState(0);
  const [rainLock] = useState(initialRainLock);
  const [touchSeq, setTouchSeq] = useState(0);

  const handleTouch = useCallback(() => {
    setTouchSeq((n) => n + 1);
  }, []);

  const handleSunToggle = useCallback(() => {
    setRideSun(themeName !== 'sun');
  }, [setRideSun, themeName]);

  const handleSosSend = useCallback(() => {
    // F3.3 will own the full SOS flow; stub: navigate to emergency screen
    router.push('/(tabs)/sos' as never);
  }, []);

  return (
    <AlertProvider>
      <TouchableWithoutFeedback onPress={handleTouch}>
        <View
          style={[styles.root, { backgroundColor: c.bg }]}
          pointerEvents={rainLock ? 'box-none' : 'auto'}
          testID="ridemode-screen"
        >
          <SafeAreaView
            style={styles.safe}
            edges={['top', 'bottom']}
            pointerEvents={rainLock ? 'box-none' : 'auto'}
          >
            {/* Non-designated top/middle content — disabled when rainLock is active */}
            <View
              style={styles.flex}
              pointerEvents={rainLock ? 'none' : 'auto'}
              testID="hud-non-designated"
            >
              {/* Status strip (top) */}
              <StatusStrip onLongPress={handleSunToggle} />

              {/* Panel tabs */}
              <View style={[styles.tabRow, { borderBottomColor: c.border }]}>
                {(['ridemode.panelStats', 'ridemode.panelConvoy', 'ridemode.panelMap'] as const).map(
                  (key, i) => (
                    <AppText
                      key={key}
                      variant="caption"
                      onPress={() => setActivePanel(i)}
                      style={[
                        styles.tabLabel,
                        {
                          color: activePanel === i ? c.brand : c.text3,
                          borderBottomWidth: activePanel === i ? 2 : 0,
                          borderBottomColor: c.brand,
                        },
                      ]}
                      testID={`panel-tab-${i}`}
                    >
                      {t(key)}
                    </AppText>
                  ),
                )}
              </View>

              {/* Panels */}
              <View style={styles.panelArea}>
                {activePanel === 0 && (
                  <View style={styles.panel} testID="stats-panel">
                    <HudStats />
                    <ConvoyBar convoy={SOLO_CONVOY} />
                  </View>
                )}
                {activePanel === 1 && (
                  <View style={styles.panel} testID="convoy-panel">
                    <ConvoyBar convoy={SOLO_CONVOY} />
                  </View>
                )}
                {activePanel === 2 && <MapPanel />}
              </View>

              {/* Hint chips */}
              <HintChips touchSeq={touchSeq} />
            </View>

            {/* Bottom action row: SOS | (spacer) | Stop — always interactive even in rainLock */}
            <View
              style={[styles.bottomRow, { paddingHorizontal: 24, paddingBottom: 8 }]}
              pointerEvents="box-none"
            >
              <SosButton variant="ride" onHoldComplete={handleSosSend} testID="sos-button" />
              <View style={styles.flex} pointerEvents="none" />
              <StopHold />
            </View>
          </SafeAreaView>
        </View>
      </TouchableWithoutFeedback>
    </AlertProvider>
  );
}

export default function RideModeScreen() {
  if (Platform.OS !== 'web') {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useKeepAwake();
  }
  return <RideModeHud />;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  tabRow: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tabLabel: {
    flex: 1,
    textAlign: 'center',
    paddingVertical: 8,
  },
  panelArea: { flex: 1 },
  panel: { flex: 1, padding: 16, gap: 16 },
  centre: { alignItems: 'center', justifyContent: 'center' },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingTop: 8,
  },
  flex: { flex: 1 },
});
