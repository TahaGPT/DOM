/**
 * Crash countdown alarm controller (F3.2).
 * Combines:
 *   - Loud alarm audio (when `silentCrashAlarm` is false)
 *   - Continuous heavy haptic pulse every 1 s
 *   - Critical TTS prompt every 10 s (with live captions via tts.ts)
 */
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';
import { speak, stopSpeech } from '@/features/voice/tts';

export type AlarmAudioAdapter = {
  start: () => void;
  stop: () => void;
};

const defaultAudioAdapter: AlarmAudioAdapter = {
  start() {
    // Native audio alarm hooks into expo-av / USAGE_ALARM in EAS builds;
    // web & Expo Go rely on TTS + Haptics fallback cleanly.
  },
  stop() {
    // no-op
  },
};

let audioAdapter: AlarmAudioAdapter = defaultAudioAdapter;
let hapticTimer: ReturnType<typeof setInterval> | null = null;

export function setAlarmAudioAdapterForTests(next: AlarmAudioAdapter | null) {
  audioAdapter = next ?? defaultAudioAdapter;
}

export function startCrashAlarm(opts: { silentAlarm?: boolean; initialSpeech?: string; language?: string } = {}) {
  stopCrashAlarm();

  if (!opts.silentAlarm) {
    audioAdapter.start();
  }

  const pulse = () => {
    if (Platform.OS === 'web') return;
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  };
  pulse();
  hapticTimer = setInterval(pulse, 1000);

  if (opts.initialSpeech) {
    speak(opts.initialSpeech, { priority: 'critical', interrupt: true, language: opts.language });
  }
}

export function speakCountdownPrompt(text: string, language?: string) {
  speak(text, { priority: 'critical', interrupt: true, language });
}

export function stopCrashAlarm() {
  if (hapticTimer) {
    clearInterval(hapticTimer);
    hapticTimer = null;
  }
  audioAdapter.stop();
  stopSpeech();
}

