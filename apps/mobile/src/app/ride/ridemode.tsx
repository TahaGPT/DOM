/**
 * RideMode HUD screen (F2.2 + F2.3 gestures + F2.4 voice).
 *
 * Full-screen, no tab bar, true-black background (OLED-friendly, distinct mode look).
 * 3-panel horizontal pager: Stats (default) · Convoy · Map (placeholder until F2.5/F4.5).
 * Keeps screen awake (expo-keep-awake) while mounted.
 * Sun mode toggle via long-press on status strip.
 * Rain lock: when enabled, non-designated areas use pointerEvents="none";
 *   only GestureLayer (F2.3), Mic chip (F2.4), SOS hold and Stop hold accept presses.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, TouchableWithoutFeedback, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useKeepAwake } from 'expo-keep-awake';
import { useTheme } from '@/design/theme';
import { haptic, playSignature } from '@/design/haptics';
import { AppText, Card, Icon, MetricCell, SosButton, StatusPill } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';
import { stopLocationTask } from '@/features/ride/locationTask';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { buildIncidentContext } from '@/features/safety/incidentContext';
import { useIncidentStore } from '@/features/safety/incidentStore';
import { StatusStrip } from '@/features/ridemode/StatusStrip';
import { HudStats } from '@/features/ridemode/HudStats';
import { ConvoyBar } from '@/features/ridemode/ConvoyBar';
import { AlertProvider, useAlertLayer } from '@/features/ridemode/AlertLayer';
import { HintChips } from '@/features/ridemode/HintChips';
import { StopHold } from '@/features/ridemode/StopHold';
import { GestureLayer } from '@/features/ridemode/gestures/GestureLayer';
import { createQuickFindController, defaultPlacesNearby } from '@/features/ridemode/gestures/QuickFind';
import { createRegroupController } from '@/features/ridemode/gestures/Regroup';
import { convoy } from '@/features/convoy';
import { deliverAlert, pingText } from '@/features/convoy/alertDelivery';
import { isSharing, useConvoy } from '@/features/convoy/convoyStore';
import { useConvoyEngine } from '@/features/convoy/useConvoyEngine';
import { QuickMessageBar } from '@/features/convoy/quickMessages/QuickMessageBar';
import { useQuickMessages } from '@/features/convoy/quickMessages/useQuickMessages';
import { UndoBar } from '@/features/ridemode/gestures/UndoBar';
import type { GestureContext } from '@/features/ridemode/gestures/actions';
import { speak } from '@/features/voice/tts';
import { composeSpokenStatus } from '@/features/voice/statusComposer';
import { createConfirmationController } from '@/features/voice/confirmations';
import { useVoiceSettings } from '@/features/voice/settingsStore';
import { VoiceSheet } from '@/features/voice/VoiceSheet';
import type { VoiceIntent } from '@/features/voice/grammar';
import { readCachedForecast } from '@/features/weather/weatherApi';
import { voiceWeatherAlert } from '@/features/weather/riskChips';
import { crashService } from '@/features/safety/crashService';

const PANEL_COUNT = 3;

function MapPanel({
  lastFix,
  distanceM,
  movingMs,
}: {
  lastFix: { lat: number; lng: number; acc: number } | null;
  distanceM: number;
  movingMs: number;
}) {
  const { t } = useTranslation('common');
  const { space } = useTheme();
  const totalSec = Math.floor(movingMs / 1000);
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return (
    <View style={[styles.panel, styles.centre]}>
      <Card style={{ width: '100%', gap: space[3] }}>
        <StatusPill
          tone={lastFix ? 'ok' : 'caution'}
          icon={lastFix ? 'check' : 'location'}
          label={
            lastFix
              ? t('ride.gpsReady', { accuracy: Math.round(lastFix.acc) })
              : t('ride.gpsSearching', { accuracy: '—' })
          }
        />
        {lastFix ? (
          <AppText variant="label" tone="text2" style={{ fontVariant: ['tabular-nums'] }}>
            {`${lastFix.lat.toFixed(4)}°, ${lastFix.lng.toFixed(4)}°`}
          </AppText>
        ) : null}
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space[3] }}>
          <MetricCell label={t('summary.distance')} value={(distanceM / 1000).toFixed(2)} unit="km" />
          <MetricCell label={t('summary.movingTime')} value={`${min}:${String(sec).padStart(2, '0')}`} />
        </View>
      </Card>
    </View>
  );
}


export type RideModeHudProps = {
  initialRainLock?: boolean;
};

function RideModeHudInner({ initialRainLock = false }: RideModeHudProps) {
  const { colors: c, setRideSun, name: themeName } = useTheme();
  const { t } = useTranslation('common');
  const { showAlert, dismissAlert } = useAlertLayer();
  const activeBike = useActiveBike();
  const voiceSettings = useVoiceSettings();

  const stats = useRideStore((s) => s.stats);
  const lastFix = useRideStore((s) => s.lastFix);
  const mode = useRideStore((s) => s.mode);
  const stopRide = useRideStore((s) => s.stopRide);
  const rainLockPreferred = useRideStore((s) => s.rainLockPreferred);

  const [activePanel, setActivePanel] = useState(0);
  const [rainLock] = useState(() => initialRainLock || Boolean(rainLockPreferred));
  const [touchSeq, setTouchSeq] = useState(0);
  const [undoVisible, setUndoVisible] = useState(false);
  const [voiceOpen, setVoiceOpen] = useState(false);

  const fuelType = activeBike?.fuelType;

  const speakWithPrefs = useCallback(
    (text: string, priority: 'critical' | 'high' | 'normal' = 'normal') => {
      if (!voiceSettings.enabled && priority !== 'critical') return;
      speak(text, { priority, language: voiceSettings.language, rate: voiceSettings.rate });
    },
    [voiceSettings.enabled, voiceSettings.language, voiceSettings.rate],
  );

  const quickFind = useMemo(
    () =>
      createQuickFindController({
        placesNearby: defaultPlacesNearby,
        getFuelType: () => fuelType,
        speak: (text) => speakWithPrefs(text, 'high'),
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
    [fuelType, showAlert, speakWithPrefs, t],
  );

  const regroup = useMemo(
    () =>
      createRegroupController({
        isGroupRide: () => useRideStore.getState().mode === 'group' || isSharing(useConvoy.getState()),
        sendBroadcast: (payload) => void convoy.sendPing(payload.kind),
        playGroupPingHaptic: () => playSignature('groupPing'),
        speak: (text) => speakWithPrefs(text, 'high'),
        onUndoStateChange: setUndoVisible,
        t,
      }),
    [speakWithPrefs, t],
  );

  // F4.5: convoy engine alerts and pings from the group
  const convoyVm = useConvoyEngine({
    scope: voiceSettings.gapAlertScope,
    onAlert: (e) =>
      deliverAlert(e, { t: (k, o) => String(t(k as never, o as never)), showAlert, speak: (text, priority) => speakWithPrefs(text, priority), audible: voiceSettings.enabled }),
    onQuick: (m, name) => {
      const tt = (k: string, o?: Record<string, unknown>) => String(t(k as never, o as never));
      if (m.retract) return dismissAlert(`quick-${m.id}`);
      const who = name || tt('events.manage.rider');
      const what = m.phrase ? tt(`convoy.quick.phrases.${m.phrase}`) : (m.text ?? '');
      showAlert({ id: `quick-${m.id}`, level: 'info', text: `${who}: ${what}${m.to === 'lead' ? ` (${tt('convoy.quick.toYou')})` : ''}`, speak: false, haptic: false, ttl: 5000 });
      if (voiceSettings.enabled) speakWithPrefs(tt('convoy.quick.says', { name: who, phrase: what }), 'normal');
      playSignature('groupPing');
    },
    onPing: (kind, name) => {
      const text = pingText(kind, name, (k, o) => String(t(k as never, o as never)));
      showAlert({ level: 'gap', text, speak: false, haptic: false, ttl: 8000 });
      if (voiceSettings.enabled) speakWithPrefs(text, 'high');
      playSignature('groupPing');
    },
  });
  // F4.6: quick messages (send bar when stopped, voice any time, 5 s undo)
  const quick = useQuickMessages();
  const sharingNow = useConvoy(isSharing);
  const speedKmh = lastFix && lastFix.speed >= 0 ? lastFix.speed * 3.6 : null;
  const sendQuick = useCallback(
    (input: Parameters<typeof quick.send>[0]) => {
      if (!isSharing(useConvoy.getState())) {
        speakWithPrefs(t('gestures.notInGroup'), 'high');
        return;
      }
      const r = quick.send(input);
      const word = input.phrase ? String(t(`convoy.quick.phrases.${input.phrase}` as never)) : String(input.text ?? '');
      if (r === 'sent') {
        playSignature('confirm');
        speakWithPrefs(String(t(input.to === 'lead' ? 'convoy.quick.sentLead' : 'convoy.quick.sentAll', { phrase: word } as never)), 'normal');
      } else {
        speakWithPrefs(String(t(`convoy.quick.errors.${r}` as never)), 'high');
      }
    },
    [quick, speakWithPrefs, t],
  );

  const handleSosSend = useCallback(() => {
    void useIncidentStore
      .getState()
      .dispatchNow(buildIncidentContext('manual'))
      .then((id) => {
        if (id) router.push(`/sos/status/${id}` as never);
      });
  }, []);

  const confirmations = useMemo(
    () =>
      createConfirmationController({
        speak: (text) => speakWithPrefs(text, 'critical'),
        onConfirm: async (action) => {
          if (action === 'sos') {
            handleSosSend();
          } else if (action === 'stop_ride') {
            await stopLocationTask();
            stopRide();
            router.replace('/(tabs)/ride');
          }
        },
        t: (k) => String(t(k as never)),
      }),
    [handleSosSend, speakWithPrefs, stopRide, t],
  );

  useEffect(() => {
    return () => {
      quickFind.dispose();
      regroup.dispose();
      confirmations.dispose();
    };
  }, [confirmations, quickFind, regroup]);

  const handleTouch = useCallback(() => {
    setTouchSeq((n) => n + 1);
    crashService.recordScreenTouch();
  }, []);

  const handleSunToggle = useCallback(() => {
    setRideSun(themeName !== 'sun');
  }, [setRideSun, themeName]);

  const speakStatus = useCallback(() => {
    const weatherAlert = voiceWeatherAlert(readCachedForecast(), voiceSettings.language);
    const statusText = composeSpokenStatus({
      speedKmh: (lastFix?.speed ?? 0) * 3.6,
      distanceKm: stats.distanceM / 1000,
      mode,
      weatherAlert,
      language: voiceSettings.language,
    });
    speakWithPrefs(statusText, 'high');
  }, [lastFix?.speed, mode, speakWithPrefs, stats.distanceM, voiceSettings.language]);

  const gestureCtx = useMemo<GestureContext>(
    () => ({
      speak: (text) => speakWithPrefs(text),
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
      speakStatus,
    }),
    [quickFind, regroup, speakStatus, speakWithPrefs, t],
  );

  const handleVoiceIntent = useCallback(
    (intent: VoiceIntent) => {
      switch (intent.intent) {
        case 'status':
          speakStatus();
          setVoiceOpen(false);
          break;
        case 'find':
          void quickFind.trigger();
          setVoiceOpen(false);
          break;
        case 'regroup':
          regroup.send();
          setVoiceOpen(false);
          break;
        case 'im_ok':
          speakWithPrefs(t('voice.imOkAck'), 'high');
          setVoiceOpen(false);
          break;
        case 'sos':
          confirmations.request('sos');
          break;
        case 'stop_ride':
          confirmations.request('stop_ride');
          break;
        case 'quick_msg':
          sendQuick({ phrase: intent.phrase, to: intent.to });
          setVoiceOpen(false);
          break;
        case 'cancel':
          // "cancel" takes back a message sent in the last 5 s
          if (quick.undo()) speakWithPrefs(String(t('convoy.quick.retracted')), 'high');
          setVoiceOpen(false);
          break;
        default:
          break;
      }
    },
    [confirmations, quick, quickFind, regroup, sendQuick, speakStatus, speakWithPrefs, t],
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
          <UndoBar
            idPrefix="quick"
            visible={!!quick.undoMsg}
            label={quick.undoMsg ? String(t(quick.undoMsg.to === 'lead' ? 'convoy.quick.sentLead' : 'convoy.quick.sentAll', { phrase: quick.undoMsg.phrase ? String(t(`convoy.quick.phrases.${quick.undoMsg.phrase}` as never)) : (quick.undoMsg.text ?? '') } as never)) : undefined}
            onUndo={() => quick.undo()}
          />

          <GestureLayer ctx={gestureCtx}>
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
                    <ConvoyBar convoy={convoyVm} />
                  </View>
                )}
                {activePanel === 1 && (
                  <View style={styles.panel} testID="convoy-panel">
                    <ConvoyBar convoy={convoyVm} />
                    {sharingNow && <QuickMessageBar speedKmh={speedKmh} onSend={sendQuick} />}
                  </View>
                )}
                {activePanel === 2 && (
                  <MapPanel
                    lastFix={lastFix ? { lat: lastFix.lat, lng: lastFix.lng, acc: lastFix.acc } : null}
                    distanceM={stats.distanceM}
                    movingMs={stats.movingMs}
                  />
                )}
              </View>

              <HintChips touchSeq={touchSeq} />
            </View>
          </GestureLayer>

          {/* Bottom action row: SOS | Mic (72 dp) | Stop */}
          <View
            style={[styles.bottomRow, { paddingHorizontal: 24, paddingBottom: 8 }]}
            pointerEvents="box-none"
          >
            <SosButton variant="ride" onHoldComplete={handleSosSend} testID="sos-button" />
            <View style={styles.flex} pointerEvents="none" />
            <Pressable
              onPress={() => {
                haptic.light();
                setVoiceOpen(true);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('voice.micButton')}
              testID="mic-chip"
              style={[
                styles.micChip,
                { backgroundColor: c.surface2, borderColor: c.borderStrong },
              ]}
            >
              <Icon name="live" size={24} color={c.brandInk} />
              <AppText variant="caption" tone="text1">
                {t('voice.micShort')}
              </AppText>
            </Pressable>
            <View style={styles.flex} pointerEvents="none" />
            <StopHold />
          </View>

          <VoiceSheet
            visible={voiceOpen}
            onClose={() => setVoiceOpen(false)}
            onIntent={handleVoiceIntent}
            onRawUtterance={(phrase) => confirmations.handleUtterance(phrase)}
          />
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
  micChip: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  flex: { flex: 1 },
});
