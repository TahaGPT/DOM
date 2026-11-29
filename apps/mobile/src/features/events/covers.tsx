/** Preset cover art (F4.1): gradient bands from design tokens, so covers never need an upload to look good. */
import { useId } from 'react';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Image, View } from 'react-native';
import { useTheme } from '@/design/theme';
import { coverUrl } from './api';

export const COVER_PRESETS = ['dusk', 'dawn', 'mountain', 'night'] as const;
export type CoverPreset = (typeof COVER_PRESETS)[number];

export function Cover({ preset, path, height = 140, radius = 16, testID }: { preset: string | null; path: string | null; height?: number; radius?: number; testID?: string }) {
  const { colors: c } = useTheme();
  // unique per instance: two covers with the same gradient id (e.g. a screen still mounted underneath) collide on web
  const gid = `cover-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (path) {
    return <Image testID={testID} source={{ uri: coverUrl(path) }} accessibilityIgnoresInvertColors accessible={false} style={{ width: '100%', height, borderRadius: radius }} />;
  }
  const stops: Record<CoverPreset, [string, string]> = {
    dusk: [c.brand, c.bg],
    dawn: [c.caution, c.brand],
    mountain: [c.ok, c.info],
    night: [c.info, c.bg],
  };
  const [a, b] = stops[(preset as CoverPreset) ?? 'dusk'] ?? stops.dusk;
  return (
    <View testID={testID} accessible={false} style={{ height, borderRadius: radius, overflow: 'hidden' }}>
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={a} />
            <Stop offset="1" stopColor={b} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill={`url(#${gid})`} />
      </Svg>
    </View>
  );
}
