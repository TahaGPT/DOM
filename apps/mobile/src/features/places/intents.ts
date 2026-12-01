/** Call and Navigate links with fallbacks (F5.2). Pure URL builders + one opener, so tests need no phone. */
import { Linking, Platform } from 'react-native';

export const callUrl = (phone: string): string => `tel:${phone}`;

/** Ordered candidates: the first one the phone can open wins. Google Maps is asked for two-wheeler directions. */
export function navigationUrls(os: 'android' | 'ios' | 'web', lat: number, lng: number, walking = false): string[] {
  const dest = `${lat},${lng}`;
  const web = `https://www.google.com/maps/dir/?api=1&destination=${dest}&travelmode=${walking ? 'walking' : 'two-wheeler'}`;
  if (os === 'android') return [`google.navigation:q=${dest}&mode=${walking ? 'w' : 'l'}`, `geo:${dest}?q=${dest}`, web];
  if (os === 'ios') return [`comgooglemaps://?daddr=${dest}&directionsmode=${walking ? 'walking' : 'driving'}`, `https://maps.apple.com/?daddr=${dest}&dirflg=${walking ? 'w' : 'd'}`, web];
  return [web];
}

export async function openNavigation(lat: number, lng: number, os: 'android' | 'ios' | 'web' = Platform.OS === 'ios' ? 'ios' : Platform.OS === 'android' ? 'android' : 'web', walking = false): Promise<boolean> {
  for (const url of navigationUrls(os, lat, lng, walking)) {
    try {
      if (await Linking.canOpenURL(url)) {
        await Linking.openURL(url);
        return true;
      }
    } catch {
      // try the next one
    }
  }
  return false;
}

export async function openCall(phone: string): Promise<boolean> {
  try {
    await Linking.openURL(callUrl(phone));
    return true;
  } catch {
    return false;
  }
}
