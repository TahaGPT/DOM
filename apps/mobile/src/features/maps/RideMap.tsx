/**
 * The route a rider rode, on the map (road / satellite toggle included). Reuses the route picker's map, so it draws the same
 * white-cased orange line, survives a style switch and fits the view to the route. Own rides only: other riders' rides
 * are drawn as a plain line from the server-trimmed path (features/social), never from this full-precision polyline.
 */
import { useMemo } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { decodePolyline } from '@dom/engine/ride';
import { useTheme } from '@/design/theme';
import { AppText } from '@/design/components';
import { MapPicker } from '@/features/events/MapPicker';
import type { LatLng } from '@/features/events/types';

const NOOP = () => {};

export function pointsOf(polyline: string | null | undefined): LatLng[] {
  if (!polyline) return [];
  try {
    return decodePolyline(polyline).map((p) => ({ lat: p.lat, lng: p.lng }));
  } catch {
    return [];
  }
}

export function RideMap({ polyline, marks = [], height = 220, testID = 'ride-map' }: { polyline: string | null | undefined; /** places to pin on the route, such as hard-brake spots */ marks?: { lat: number; lng: number; label: string }[]; height?: number; testID?: string }) {
  const { t } = useTranslation();
  const { colors: c, radius, space } = useTheme();
  const route = useMemo(() => pointsOf(polyline), [polyline]);
  if (route.length < 2) {
    // a ride with no recorded path (for example a very short one) says so instead of showing an empty map
    return (
      <View testID={`${testID}-empty`} style={{ height: 96, borderRadius: radius.md, borderWidth: 1, borderColor: c.border, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center', padding: space[3] }}>
        <AppText variant="caption" tone="text2" align="center">{t('maps.noRoute')}</AppText>
      </View>
    );
  }
  return <MapPicker meet={null} dest={null} waypoints={marks} route={route} onPick={NOOP} height={height} testID={testID} />;
}
