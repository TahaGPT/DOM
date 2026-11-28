/**
 * Speech feedback helper (F2.3).
 * Uses expo-speech for spoken confirmations; fails soft in tests/web.
 */
import * as Speech from 'expo-speech';
import { Platform } from 'react-native';

export function speakConfirmation(text: string, language?: string) {
  if (!text || Platform.OS === 'web') return;
  try {
    Speech.speak(text, language ? { language } : undefined);
  } catch {
    // Fail soft if TTS engine is unavailable
  }
}

