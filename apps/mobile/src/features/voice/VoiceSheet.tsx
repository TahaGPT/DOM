/**
 * VoiceSheet (F2.4).
 *
 * Bottom 40% listening sheet triggered by the 72 dp Mic chip on RideMode HUD.
 * States: listening -> processing -> responding | clarifying | error.
 * Includes tappable suggestion chips (Status, Fuel, Mechanic, Regroup, I'm OK)
 * for noisy environments / accessibility.
 */
import { useCallback, useEffect, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { haptic } from '@/design/haptics';
import { AppText, Chip, Icon } from '@/design/components';
import { parseVoiceCommand, type VoiceIntent } from './grammar';
import { getRecognizer, LISTEN_TIMEOUT_MS, subscribeInjectedVoice } from './recognizer';
import { speak } from './tts';
import { useVoiceSettings } from './settingsStore';

export type VoiceSheetState = 'listening' | 'processing' | 'responding' | 'clarifying' | 'error';

export type VoiceSheetProps = {
  visible: boolean;
  onClose: () => void;
  onIntent: (intent: VoiceIntent) => void;
  /** Optional raw phrase handler for active confirmation prompts (e.g. "yes, send"). */
  onRawUtterance?: (phrase: string) => boolean;
};

const SUGGESTION_CHIPS = [
  { id: 'status', labelKey: 'voice.chips.status', phrase: 'status' },
  { id: 'fuel', labelKey: 'voice.chips.fuel', phrase: 'find fuel' },
  { id: 'mechanic', labelKey: 'voice.chips.mechanic', phrase: 'find mechanic' },
  { id: 'regroup', labelKey: 'voice.chips.regroup', phrase: 'regroup' },
  { id: 'im_ok', labelKey: 'voice.chips.imOk', phrase: "I'm OK" },
] as const;

function VoiceSheetBody({ onClose, onIntent, onRawUtterance }: Omit<VoiceSheetProps, 'visible'>) {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const language = useVoiceSettings((s) => s.language);

  const [state, setState] = useState<VoiceSheetState>('listening');
  const [heardText, setHeardText] = useState<string | null>(null);

  const processPhrase = useCallback(
    (phrase: string, confidence = 1) => {
      setState('processing');
      setHeardText(phrase);

      if (onRawUtterance?.(phrase)) {
        setState('responding');
        return;
      }

      const parsed = parseVoiceCommand(phrase, confidence);
      if (parsed.intent === 'clarify') {
        haptic.warning();
        setState('clarifying');
        speak(t('voice.clarifyPrompt'), { priority: 'high', language });
        return;
      }

      haptic.success();
      setState('responding');
      onIntent(parsed);
    },
    [language, onIntent, onRawUtterance, t],
  );

  useEffect(() => {
    haptic.light();

    const recognizer = getRecognizer();
    let cancelled = false;

    const unsubInject = subscribeInjectedVoice((phrase) => {
      if (!cancelled) processPhrase(phrase, 1);
    });

    recognizer
      .requestPermission()
      .then((granted) => {
        if (!granted || cancelled) return null;
        return recognizer.listen({ language, timeoutMs: LISTEN_TIMEOUT_MS });
      })
      .then((res) => {
        if (cancelled || !res) return;
        processPhrase(res.transcript, res.confidence);
      })
      .catch(() => {
        if (!cancelled) {
          haptic.error();
          setState('error');
        }
      });

    return () => {
      cancelled = true;
      unsubInject();
      recognizer.stop();
    };
  }, [language, processPhrase]);

  const statusText =
    state === 'listening'
      ? t('voice.listening')
      : state === 'processing'
        ? t('voice.processing')
        : state === 'responding'
          ? t('voice.responding')
          : state === 'clarifying'
            ? t('voice.clarifyPrompt')
            : t('voice.micError');

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={[styles.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={styles.dismissArea} onPress={onClose} accessibilityLabel={t('common.close')} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: c.surface,
              borderTopColor: c.borderStrong,
              padding: space[4],
              gap: space[3],
            },
          ]}
          testID="voice-sheet"
          accessibilityRole="dialog"
        >
          <View style={styles.header}>
            <View style={[styles.micBadge, { backgroundColor: c.brand }]}>
              <Icon name="live" size={24} color={c.onBrand} />
            </View>
            <AppText
              variant="h2"
              style={styles.flex}
              accessibilityLiveRegion="polite"
              testID="voice-sheet-status"
            >
              {statusText}
            </AppText>
            <Pressable onPress={onClose} hitSlop={12} accessibilityLabel={t('common.close')} testID="voice-sheet-close">
              <Icon name="close" size={22} color={c.text2} />
            </Pressable>
          </View>

          {heardText ? (
            <AppText variant="caption" tone="text2" testID="voice-heard-text">
              {`"${heardText}"`}
            </AppText>
          ) : null}

          <View style={[styles.chipsRow, { gap: space[2] }]} testID="voice-suggestion-chips">
            {SUGGESTION_CHIPS.map((chip) => (
              <Chip
                key={chip.id}
                label={t(chip.labelKey)}
                onPress={() => processPhrase(chip.phrase, 1)}
                testID={`voice-chip-${chip.id}`}
              />
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function VoiceSheet({ visible, ...rest }: VoiceSheetProps) {
  if (!visible) return null;
  return <VoiceSheetBody {...rest} />;
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    minHeight: '40%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  micBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
});
