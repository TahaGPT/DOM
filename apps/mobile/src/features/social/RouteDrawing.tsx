/**
 * A rider's route drawn as a simple line (F7.1). No map tiles: nothing is fetched, and the shape alone shows where the ride
 * went. The server has already cut off the first and last stretch, so a rider's home is never drawn.
 */
import { useMemo } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useTheme } from '@/design/theme';
import { fitRoute } from './format';
import type { LngLat } from './types';

const W = 320;
const H = 120;

export function RouteDrawing({ route, accessibilityLabel }: { route: LngLat[]; accessibilityLabel: string }) {
  const { colors: c, radius } = useTheme();
  const pts = useMemo(() => fitRoute(route, W, H), [route]);
  if (pts.length < 2) return null;
  const first = pts[0]!;
  const last = pts[pts.length - 1]!;
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}
      style={{ backgroundColor: c.surface2, borderRadius: radius.md, overflow: 'hidden' }}
    >
      <Svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid meet">
        <Polyline points={pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill="none" stroke={c.brand} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
        <Circle cx={first.x} cy={first.y} r={4} fill={c.text1} />
        <Circle cx={last.x} cy={last.y} r={4} fill={c.brand} stroke={c.text1} strokeWidth={1.5} />
      </Svg>
    </View>
  );
}
