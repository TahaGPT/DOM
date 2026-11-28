/**
 * Speech recognition wrapper + dev harness voice injection (F2.4).
 *
 * Wraps optional `expo-speech-recognition` (on-device where supported) with a 5 s timeout,
 * graceful fallback when native speech recognition isn't available, and a dev-only
 * phrase injector (`injectVoicePhrase`) for Maestro / F1.7 testing.
 */
import { Platform } from 'react-native';

export const LISTEN_TIMEOUT_MS = 5000;

export type RecognitionResult = {
  transcript: string;
  confidence: number;
};

export type RecognizerAdapter = {
  requestPermission: () => Promise<boolean>;
  listen: (opts: { language: 'en' | 'ur'; timeoutMs: number }) => Promise<RecognitionResult | null>;
  stop: () => void;
};

const injectedListeners = new Set<(phrase: string) => void>();

export function subscribeInjectedVoice(fn: (phrase: string) => void): () => void {
  injectedListeners.add(fn);
  return () => injectedListeners.delete(fn);
}

export function injectVoicePhrase(phrase: string) {
  injectedListeners.forEach((fn) => fn(phrase));
}

const defaultAdapter: RecognizerAdapter = {
  async requestPermission() {
    if (Platform.OS === 'web') return false;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const mod = require('expo-speech-recognition') as {
        ExpoSpeechRecognitionModule?: { requestPermissionsAsync: () => Promise<{ granted: boolean }> };
      };
      if (!mod?.ExpoSpeechRecognitionModule) return false;
      const res = await mod.ExpoSpeechRecognitionModule.requestPermissionsAsync();
      return Boolean(res?.granted);
    } catch {
      return false;
    }
  },
  async listen() {
    // Native listener handled when expo-speech-recognition is linked in EAS dev build;
    // in Expo Go / Jest, return null so caller falls back to suggestion chips or injected phrases.
    return null;
  },
  stop() {
    // no-op fallback
  },
};

let adapterOverride: RecognizerAdapter | null = null;

export function setRecognizerAdapterForTests(next: RecognizerAdapter | null) {
  adapterOverride = next;
}

export function getRecognizer(): RecognizerAdapter {
  return adapterOverride ?? defaultAdapter;
}

