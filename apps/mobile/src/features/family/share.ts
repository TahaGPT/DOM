/**
 * Sending a message from the rider's own phone (F7.7). Beacon messages go on WhatsApp: the rider sees who it goes to and presses
 * send, so DOM needs no messaging service and the server never sees a phone number.
 */
import { Linking, Share } from 'react-native';
import { whatsappLink } from './messages';
import type { Recipient } from './types';

/** Opens a WhatsApp chat with this person and the text already written. */
export async function openWhatsApp(to: Recipient, body: string): Promise<boolean> {
  try {
    await Linking.openURL(whatsappLink(to.phone, body));
    return true;
  } catch {
    return false;
  }
}

/** The phone's share sheet: for sending to a WhatsApp group, or any other app. */
export async function shareText(body: string): Promise<boolean> {
  try {
    await Share.share({ message: body });
    return true;
  } catch {
    return false;
  }
}
