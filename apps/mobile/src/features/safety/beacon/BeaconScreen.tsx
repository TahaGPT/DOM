/**
 * BeaconScreen (F3.7): Roadside visibility beacon & get-safe checklist.
 *   - First use shows a photosensitivity warning: "This screen flashes. [Continue] [Use steady light instead]".
 *   - Steady light preference is remembered in `kv`; Reduce Motion defaults to steady light.
 *   - Slow <= 3 Hz orange/white flash pattern (or steady orange).
 *   - 4-item get-safe checklist overlaid in a readable non-flashing card.
 *   - Torch & tone toggles (graceful fallback if torch unavailable).
 *   - Keep-awake + full brightness while active; 20-minute auto-dim; restores previous brightness on Stop/unmount.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, ScrollView, View } from 'react-native';
import * as Battery from 'expo-battery';
import * as Brightness from 'expo-brightness';
import * as KeepAwake from 'expo-keep-awake';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { kv } from '@/lib/kv';
import { AppText, Button, Card, Dialog, Icon, PressableX } from '@/design/components';
import { useTheme } from '@/design/theme';
import {
  AUTO_DIM_MINUTES,
  AUTO_DIM_MS,
  GET_SAFE_CHECKLIST,
  buildFlashPattern,
  formatBatteryLine,
  type ChecklistKey,
  type FlashPhase,
} from './flashPattern';

const STEADY_PREF_KEY = 'beacon.steadyMode';
const WARNING_ACK_KEY = 'beacon.warningAck';

export type BeaconHardwareDeps = {
  getBrightness: () => Promise<number>;
  setBrightness: (v: number) => Promise<void>;
  activateKeepAwake: () => Promise<void>;
  deactivateKeepAwake: () => Promise<void>;
  getBatteryPct: () => Promise<number | null>;
  isTorchSupported: () => Promise<boolean>;
  setTorch: (on: boolean) => Promise<void>;
  setTone: (on: boolean) => Promise<void>;
  isReduceMotionEnabled: () => Promise<boolean>;
};

export const defaultBeaconHardwareDeps: BeaconHardwareDeps = {
  async getBrightness() {
    try {
      return await Brightness.getBrightnessAsync();
    } catch {
      return 0.5;
    }
  },
  async setBrightness(v: number) {
    try {
      await Brightness.setBrightnessAsync(v);
    } catch {
      // Brightness API unsupported in web/test
    }
  },
  async activateKeepAwake() {
    try {
      await KeepAwake.activateKeepAwakeAsync('dom-beacon');
    } catch {
      // Ignore in test/web
    }
  },
  async deactivateKeepAwake() {
    try {
      await KeepAwake.deactivateKeepAwake('dom-beacon');
    } catch {
      // Ignore
    }
  },
  async getBatteryPct() {
    try {
      const level = await Battery.getBatteryLevelAsync();
      return level >= 0 ? Math.round(level * 100) : null;
    } catch {
      return null;
    }
  },
  async isTorchSupported() {
    // Requires expo-camera dev build; gracefully report unsupported when not wired
    return false;
  },
  async setTorch() {
    // No-op when torch hardware adapter is not attached
  },
  async setTone() {
    // No-op when audio tone adapter is not attached
  },
  async isReduceMotionEnabled() {
    try {
      return await AccessibilityInfo.isReduceMotionEnabled();
    } catch {
      return false;
    }
  },
};

export type BeaconScreenProps = {
  hw?: BeaconHardwareDeps;
  onStop?: () => void;
};

export function BeaconScreen({ hw = defaultBeaconHardwareDeps, onStop }: BeaconScreenProps) {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();

  const [steady, setSteady] = useState<boolean>(() => kv.get(STEADY_PREF_KEY) === '1');
  const [showWarning, setShowWarning] = useState<boolean>(() => kv.get(WARNING_ACK_KEY) !== '1');
  const [flashPhase, setFlashPhase] = useState<FlashPhase>('orange');
  const [torchSupported, setTorchSupported] = useState<boolean>(true);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [toneOn, setToneOn] = useState<boolean>(false);
  const [batteryPct, setBatteryPct] = useState<number | null>(null);
  const [dimmed, setDimmed] = useState<boolean>(false);
  const [checked, setChecked] = useState<Record<ChecklistKey, boolean>>({
    offCarriageway: false,
    checkPillion: false,
    hazardLights: false,
    behindBarrier: false,
  });

  const prevBrightnessRef = useRef<number | null>(null);

  // Save previous brightness, set max brightness, activate keep-awake, read battery & torch support
  useEffect(() => {
    let mounted = true;
    void (async () => {
      const [prevB, bat, torchOk, reduceMotion] = await Promise.all([
        hw.getBrightness(),
        hw.getBatteryPct(),
        hw.isTorchSupported(),
        hw.isReduceMotionEnabled(),
      ]);
      if (!mounted) return;
      prevBrightnessRef.current = prevB;
      setBatteryPct(bat);
      setTorchSupported(torchOk);
      if (reduceMotion && kv.get(WARNING_ACK_KEY) !== '1') {
        setSteady(true);
      }
      await hw.activateKeepAwake();
      await hw.setBrightness(1.0);
    })();

    const dimTimer = setTimeout(() => {
      if (!mounted) return;
      setDimmed(true);
      void hw.setBrightness(0.35);
    }, AUTO_DIM_MS);

    return () => {
      mounted = false;
      clearTimeout(dimTimer);
      void hw.setTorch(false);
      void hw.setTone(false);
      void hw.deactivateKeepAwake();
      if (prevBrightnessRef.current !== null) {
        void hw.setBrightness(prevBrightnessRef.current);
      }
    };
  }, [hw]);

  // Flash pattern loop (<= 3 Hz)
  useEffect(() => {
    if (showWarning || steady) return;
    const steps = buildFlashPattern(false);
    let idx = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      const step = steps[idx % steps.length]!;
      setFlashPhase(step.phase);
      idx += 1;
      timer = setTimeout(tick, step.durationMs);
    };
    tick();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [showWarning, steady]);

  const handleToggleChecklist = useCallback((key: ChecklistKey) => {
    setChecked((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleContinueFlashing = useCallback(() => {
    kv.set(WARNING_ACK_KEY, '1');
    kv.set(STEADY_PREF_KEY, '0');
    setSteady(false);
    setShowWarning(false);
  }, []);

  const handleUseSteady = useCallback(() => {
    kv.set(WARNING_ACK_KEY, '1');
    kv.set(STEADY_PREF_KEY, '1');
    setSteady(true);
    setShowWarning(false);
  }, []);

  const handleToggleTorch = useCallback(async () => {
    if (!torchSupported) return;
    const next = !torchOn;
    setTorchOn(next);
    await hw.setTorch(next);
  }, [torchSupported, torchOn, hw]);

  const handleToggleTone = useCallback(async () => {
    const next = !toneOn;
    setToneOn(next);
    await hw.setTone(next);
  }, [toneOn, hw]);

  const handleStop = useCallback(async () => {
    await hw.setTorch(false);
    await hw.setTone(false);
    await hw.deactivateKeepAwake();
    if (prevBrightnessRef.current !== null) {
      await hw.setBrightness(prevBrightnessRef.current);
    }
    if (onStop) {
      onStop();
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)' as never);
    }
  }, [hw, onStop]);

  // Flashing surface colour: brand orange vs high-visibility white
  const effectivePhase: FlashPhase = showWarning || steady ? 'steady' : flashPhase;
  const flashBg =
    effectivePhase === 'white'
      ? c.onBrand
      : c.brand;

  return (
    <SafeAreaView
      testID="beacon-screen"
      style={{ flex: 1, backgroundColor: flashBg }}
      edges={['top', 'bottom']}
    >
      {/* First-use photosensitivity warning */}
      <Dialog
        visible={showWarning}
        title={t('beacon.warningTitle')}
        body={t('beacon.warningBody')}
        confirmLabel={t('beacon.warningContinue')}
        onConfirm={handleContinueFlashing}
        cancelLabel={t('beacon.warningSteady')}
        onCancel={handleUseSteady}
      />

      <ScrollView
        contentContainerStyle={{
          padding: space[4],
          gap: space[3],
          flexGrow: 1,
          justifyContent: 'space-between',
        }}
      >
        {/* Top status strip */}
        <Card testID="beacon-battery-card">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}>
            <AppText variant="label">
              {dimmed
                ? t('beacon.dimmedStatus')
                : formatBatteryLine(batteryPct, AUTO_DIM_MINUTES)}
            </AppText>
            <AppText variant="caption" tone="text2">
              {steady ? t('beacon.modeSteady') : t('beacon.modeFlashing')}
            </AppText>
          </View>
        </Card>

        {/* Get-safe 4-item checklist (never flashes) */}
        <Card testID="beacon-checklist">
          <View style={{ gap: space[2] }}>
            <AppText variant="h2" accessibilityRole="header">
              {t('beacon.checklistTitle')}
            </AppText>
            {GET_SAFE_CHECKLIST.map((key) => {
              const isChecked = checked[key];
              return (
                <PressableX
                  key={key}
                  testID={`checklist-${key}`}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: isChecked }}
                  onPress={() => handleToggleChecklist(key)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: space[3],
                    paddingVertical: space[2],
                    paddingHorizontal: space[2],
                    borderRadius: radius.sm,
                    backgroundColor: isChecked ? c.surface2 : c.surface,
                    minHeight: 52,
                  }}
                >
                  <Icon
                    name={isChecked ? 'safe' : 'check'}
                    size={22}
                    color={isChecked ? c.okInk : c.text3}
                  />
                  <AppText
                    variant="body"
                    tone={isChecked ? 'text2' : 'text1'}
                    style={{
                      flex: 1,
                      textDecorationLine: isChecked ? 'line-through' : 'none',
                    }}
                  >
                    {t(`beacon.checklist.${key}`)}
                  </AppText>
                </PressableX>
              );
            })}
          </View>
        </Card>

        {/* Controls + 72 dp Stop button */}
        <Card>
          <View style={{ gap: space[3] }}>
            {!torchSupported ? (
              <AppText variant="caption" tone="text2" testID="torch-unsupported-note">
                {t('beacon.torchUnsupported')}
              </AppText>
            ) : null}

            <View style={{ flexDirection: 'row', gap: space[2] }}>
              {torchSupported ? (
                <View style={{ flex: 1 }}>
                  <Button
                    testID="beacon-torch-toggle"
                    label={torchOn ? t('beacon.torchOff') : t('beacon.torchOn')}
                    variant={torchOn ? 'primary' : 'secondary'}
                    fullWidth
                    onPress={() => void handleToggleTorch()}
                  />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <Button
                  testID="beacon-tone-toggle"
                  label={toneOn ? t('beacon.toneOff') : t('beacon.toneOn')}
                  variant={toneOn ? 'primary' : 'secondary'}
                  fullWidth
                  onPress={() => void handleToggleTone()}
                />
              </View>
            </View>

            <PressableX
              testID="beacon-stop-button"
              accessibilityRole="button"
              accessibilityLabel={t('beacon.stop')}
              onPress={() => void handleStop()}
              style={{
                minHeight: 72,
                borderRadius: radius.md,
                backgroundColor: c.sos,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: space[4],
              }}
            >
              <AppText variant="h2" style={{ color: c.onSos }}>
                {t('beacon.stop')}
              </AppText>
            </PressableX>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

