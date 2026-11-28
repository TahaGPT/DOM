/**
 * RideMode HUD screen (F2.2 + F2.3 gestures).
 *
 * Full-screen, no tab bar, true-black background (OLED-friendly, distinct mode look).
 * 3-panel horizontal pager: Stats (default) · Convoy · Map (placeholder until F2.5/F4.5).
 * Keeps screen awake (expo-keep-awake) while mounted.
 * Sun mode toggle via long-press on status strip.
 * Rain lock: when enabled, non-designated areas use pointerEvents="none";
 *   only GestureLayer (F2.3), SOS hold and Stop hold accept presses.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useKeepAwake } from 'expo-keep-awake';
import { useTheme } from '@/design/theme';
import { playSignature } from '@/design/haptics';
import { AppText, SosButton } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { StatusStrip } from '@/features/ridemode/StatusStrip';
import { HudStats } from '@/features/ridemode/HudStats';
import { ConvoyBar, type ConvoyViewModel } from '@/features/ridemode/ConvoyBar';
import { AlertProvider, useAlertLayer } from '@/features/ridemode/AlertLayer';
import { HintChips } from '@/features/ridemode/HintChips';
import { StopHold } from '@/features/ridemode/StopHold';
import { GestureLayer } from '@/features/ridemode/gestures/GestureLayer';
import { createQuickFindController, defaultPlacesNearby } from '@/features/ridemode/gestures/QuickFind';
import { createRegroupController } from '@/features/ridemode/gestures/Regroup';
import { UndoBar } from '@/features/ridemode/gestures/UndoBar';
import { speakConfirmation } from '@/features/ridemode/gestures/speech';
import type { GestureContext } from '@/features/ridemode/gestures/actions';

const PANEL_COUNT = 3;

function MapPanel() {
  const { t } = useTranslation('common');
  return (
    <View style={[styles.panel, styles.centre]}>
      <AppText variant="label" tone="text3">{t('ridemode.mapComingSoon')}</AppText>
    </View>
  );
}

const SOLO_CONVOY: ConvoyViewModel = { mode: 'solo' };

export type RideModeHudProps = {
  initialRainLock?: boolean;
};

function RideModeHudInner({ initialRainLock = false }: RideModeHudProps) {
  const { colors: c, setRideSun, name: themeName } = useTheme();
  const { t } = useTranslation('common');
  const { showAlert } = useAlertLayer();
  const activeBike = useActiveBike();

  const stats = useRideStore((s) => s.stats);
  const lastFix = useRideStore((s) => s.lastFix);

  const [activePanel, setActivePanel] = useState(0);
  const [rainLock] = useState(initialRainLock);
  const [touchSeq, setTouchSeq] = useState(0);
  const [undoVisible, setUndoVisible] = useState(false);

  const fuelType = activeBike?.fuelType;

  const quickFind = useMemo(
    () =>
      createQuickFindController({
        placesNearby: defaultPlacesNearby,
        getFuelType: () => fuelType,
        speak: speakConfirmation,
        playConfirmHaptic: () => playSignature('confirm'),
        onNavigate: (poi) => {
          const url = `https://maps.google.com/?daddr=${poi.lat},${poi.lng}`;
          Linking.openURL(url).catch(() => {});
        },
        onStateChange: (pending) => {
          if (pending) {
            showAlert({
              level: 'info',
              text: t('gestures.quickFindBanner', { name: pending.name, dist: pending.distanceKm.toFixed(1) }),
              speak: false,
              haptic: false,
              ttl: 5000,
            });
          }
        },
        t: (k, o) => String(t(k as never, o as never)),
      }),
    [fuelType, showAlert, t],
  );

  const regroup = useMemo(
    () =>
      createRegroupController({
        isGroupRide: () => useRideStore.getState().mode === 'group',
        sendBroadcast: () => {
          // Wired to Realtime channel in F4.5
        },
        playGroupPingHaptic: () => playSignature('groupPing'),
        speak: speakConfirmation,
        onUndoStateChange: setUndoVisible,
        t,
      }),
    [t],
  );

  useEffect(() => {
    return () => {
      quickFind.dispose();
      regroup.dispose();
    };
  }, [quickFind, regroup]);

  const handleTouch = useCallback(() => {
    setTouchSeq((n) => n + 1);
  }, []);

  const handleSunToggle = useCallback(() => {
    setRideSun(themeName !== 'sun');
  }, [setRideSun, themeName]);

  const handleSosSend = useCallback(() => {
    router.push('/(tabs)/sos' as never);
  }, []);

  const gestureCtx = useMemo<GestureContext>(
    () => ({
      speak: speakConfirmation,
      t: (k, o) => String(t(k as never, o as never)),
      switchPanel: (delta) => {
        setActivePanel((p) => (p + delta + PANEL_COUNT) % PANEL_COUNT);
      },
      triggerQuickFind: () => {
        void quickFind.trigger();
      },
      triggerRegroup: () => {
        regroup.send();
      },
      speakStatus: () => {
        const speedKmh = Math.round((lastFix?.speed ?? 0) * 3.6);
        const distKm = (stats.distanceM / 1000).toFixed(1);
        speakConfirmation(t('gestures.statusSpoken', { speed: speedKmh, km: distKm }));
      },
    }),
    [lastFix?.speed, quickFind, regroup, stats.distanceM, t],
  );

  return (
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
          <UndoBar visible={undoVisible} onUndo={() => regroup.undo()} />

          <GestureLayer ctx={gestureCtx}>
            {/* Non-designated top/middle content — disabled when rainLock is active */}
            <View
              style={styles.flex}
              pointerEvents={rainLock ? 'none' : 'auto'}
              testID="hud-non-designated"
            >
              <StatusStrip onLongPress={handleSunToggle} />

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

              <HintChips touchSeq={touchSeq} />
            </View>
          </GestureLayer>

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
  );
}

export function RideModeHud(props: RideModeHudProps) {
  return (
    <AlertProvider>
      <RideModeHudInner {...props} />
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
