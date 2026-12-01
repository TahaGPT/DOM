/** Phone compass heading for the Find my bike arrow (F5.4). Foreground only, and only while that screen is open. */
import { useEffect, useState } from 'react';
import * as Location from 'expo-location';
import { Platform } from 'react-native';

export function useHeading(): number | null {
  const [heading, setHeading] = useState<number | null>(null);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    let sub: Location.LocationSubscription | null = null;
    let cancelled = false;
    Location.watchHeadingAsync((h) => {
      const v = h.trueHeading >= 0 ? h.trueHeading : h.magHeading;
      if (!cancelled) setHeading(v);
    })
      .then((s) => (cancelled ? s.remove() : (sub = s)))
      .catch(() => {});
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, []);
  return heading;
}
