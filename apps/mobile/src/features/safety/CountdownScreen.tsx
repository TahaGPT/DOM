/**
 * Full-screen 30 s crash countdown (F3.2):
 *   - Caution yellow header + icon
 *   - Large HUD countdown + progress bar
 *   - Live-region caption updated every second
 *   - Whole bottom half (>= 50% of screen) is the "I'M OK" target (tap or 1 s hold cancels)
 *   - Secondary "Send help now" button skips remaining countdown
 */
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { colors } from '@dom/tokens';
import { AppText, Button, Icon } from '@/design/components';
import { useTheme } from '@/design/theme';
import { speak } from '@/features/voice/tts';
import { speakCountdownPrompt, startCrashAlarm, stopCrashAlarm } from './alarm';
import { COUNTDOWN_SECONDS, useIncidentStore } from './incidentStore';

export type CountdownScreenProps = {
  onCancelled?: () => void;
  onDispatched?: (incidentId: string) => void;
  silentAlarm?: boolean;
};

export function CountdownScreen({
  onCancelled,
  onDispatched,
  silentAlarm = false,
}: CountdownScreenProps) {
  const { t, i18n } = useTranslation();
  const { colors: c, space } = useTheme();
  const active = useIncidentStore((s) => s.active);
  const cancelCountdown = useIncidentStore((s) => s.cancelCountdown);
  const sendNow = useIncidentStore((s) => s.sendNow);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSpokenRef = useRef<number | null>(null);

  const seconds = active?.secondsRemaining ?? COUNTDOWN_SECONDS;
  const phase = active?.phase ?? 'countdown';
  const incidentId = active?.id ?? null;

  useEffect(() => {
    startCrashAlarm({
      silentAlarm,
      initialSpeech: t('sos.countdown.voicePrompt', { seconds: COUNTDOWN_SECONDS }),
      language: i18n.language,
    });
    lastSpokenRef.current = COUNTDOWN_SECONDS;
    return () => {
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      stopCrashAlarm();
    };
  }, [i18n.language, silentAlarm, t]);

  useEffect(() => {
    if (phase !== 'countdown') return;
    if (
      (seconds === 20 || seconds === 10) &&
      lastSpokenRef.current !== seconds
    ) {
      lastSpokenRef.current = seconds;
      speakCountdownPrompt(t('sos.countdown.voicePrompt', { seconds }), i18n.language);
    }
  }, [i18n.language, phase, seconds, t]);

  useEffect(() => {
    if (
      incidentId &&
      (phase === 'dispatching' || phase === 'dispatched')
    ) {
      stopCrashAlarm();
      onDispatched?.(incidentId);
    }
  }, [incidentId, onDispatched, phase]);

  const handleCancel = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    stopCrashAlarm();
    cancelCountdown();
    speak(t('sos.countdown.cancelledVoice'), { priority: 'high', interrupt: true, language: i18n.language });
    onCancelled?.();
  };

  const handleHoldStart = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      handleCancel();
    }, 1000);
  };

  const handleHoldEnd = () => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  };

  const progressPct = Math.max(0, Math.min(100, (seconds / COUNTDOWN_SECONDS) * 100));

  return (
    <SafeAreaView
      style={[styles.root, { backgroundColor: c.bg }]}
      edges={['top', 'bottom']}
      testID="sos-countdown-screen"
    >
      {/* Top half: Caution header + huge countdown + live caption */}
      <View style={[styles.topHalf, { padding: space[4], gap: space[3] }]}>
        <View style={[styles.headerPill, { backgroundColor: c.caution }]}>
          <Icon name="alert" size={22} color={colors.dark.bg} />
          <AppText variant="h2" style={{ color: colors.dark.bg }} testID="sos-countdown-title">
            {t('sos.countdown.detected')}
          </AppText>
        </View>

        <AppText
          variant="hudXl"
          style={{ color: c.text1, textAlign: 'center' }}
          testID="sos-countdown-number"
        >
          {String(seconds)}
        </AppText>

        <View
          style={[styles.progressTrack, { backgroundColor: c.surface2 }]}
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: COUNTDOWN_SECONDS, now: seconds }}
        >
          <View
            style={[
              styles.progressFill,
              { backgroundColor: c.caution, width: `${progressPct}%` },
            ]}
          />
        </View>

        <View accessibilityLiveRegion="polite">
          <AppText
            variant="body"
            tone="text2"
            style={{ textAlign: 'center' }}
            testID="sos-countdown-caption"
          >
            {t('sos.countdown.caption', { seconds })}
          </AppText>
        </View>
      </View>

      {/* Bottom half (>= 50% of screen): I'M OK target */}
      <View style={[styles.bottomHalf, { paddingHorizontal: space[4], paddingBottom: space[4], gap: space[3] }]}>
        <Pressable
          testID="sos-im-ok"
          accessibilityRole="button"
          accessibilityLabel={t('sos.countdown.imOk')}
          accessibilityHint={t('sos.countdown.imOkHint')}
          onPress={handleCancel}
          onPressIn={handleHoldStart}
          onPressOut={handleHoldEnd}
          style={[styles.okTarget, { backgroundColor: c.ok }]}
        >
          <Icon name="check" size={36} color={colors.dark.bg} />
          <AppText variant="display" style={{ color: colors.dark.bg }}>
            {t('sos.countdown.imOk')}
          </AppText>
          <AppText variant="body" style={{ color: colors.dark.bg }}>
            {t('sos.countdown.imOkHint')}
          </AppText>
        </Pressable>

        <Button
          testID="sos-send-now"
          label={t('sos.countdown.sendNow')}
          variant="secondary"
          fullWidth
          onPress={() => void sendNow()}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topHalf: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  progressTrack: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  bottomHalf: {
    flex: 1.2,
    justifyContent: 'space-between',
  },
  okTarget: {
    flex: 1,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 20,
  },
});

