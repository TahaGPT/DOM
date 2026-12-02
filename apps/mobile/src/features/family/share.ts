/** Sending a message from the rider's own phone (F7.7). The rider sees who it goes to and presses send: consent is visible. */
import { Share } from 'react-native';
import * as SMS from 'expo-sms';
import type { Recipient } from './types';

/** Opens the messages app addressed to everyone, with the text filled in. Falls back to the share sheet where texting is unavailable. */
export async function sendFromMyPhone(recipients: Recipient[], body: string): Promise<'composer' | 'share' | 'failed'> {
  try {
    if (await SMS.isAvailableAsync()) {
      await SMS.sendSMSAsync(recipients.map((r) => r.phone), body);
      return 'composer';
    }
  } catch {
    // fall through to the share sheet
  }
  try {
    await Share.share({ message: body });
    return 'share';
  } catch {
    return 'failed';
  }
}
