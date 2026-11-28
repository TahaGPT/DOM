/**
 * Share card component (F2.5) — 3 templates × 2 aspect ratios.
 *
 * Renders as a plain React Native View tree so it can be captured by
 * react-native-view-shot (or screenshot in tests) without requiring native Skia.
 *
 * Templates:
 *   - "route_art"  — polyline art on black + orange glow + 3 key stats
 *   - "map"        — dark map tile placeholder + stats strip
 *   - "minimal"    — big km number + DOM wordmark
 *
 * HCI: aesthetic integrity (N4) — the card uses design tokens so it
 * always looks on-brand regardless of the user's chosen theme.
 */
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { colors } from '@dom/tokens';

const PALETTE = colors.dark;

export type ShareTemplate = 'route_art' | 'map' | 'minimal';
export type ShareAspect = '9:16' | '1:1';

export type ShareCardData = {
  distanceKm: number;
  avgKmh: number;
  maxKmh: number;
  movingS: number;
  /** Encoded polyline — may be trimmed already. */
  polyline: string;
};

type Props = {
  data: ShareCardData;
  template?: ShareTemplate;
  aspect?: ShareAspect;
};

const ASPECT_STYLES: Record<ShareAspect, { width: number; height: number }> = {
  '9:16': { width: 270, height: 480 },
  '1:1': { width: 320, height: 320 },
};

/** Format seconds as "Xh Ym" or "Zm". */
function fmtTime(s: number): string {
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  return `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
}

/** Route Art template: polyline dots on black + 3 stats. */
function RouteArtCard({ data }: { data: ShareCardData }) {
  const { t } = useTranslation('common');
  return (
    <>
      {/* Polyline visualisation placeholder — in production replaced by an SVG/Canvas layer */}
      <View style={s.routeArtCanvas} testID="route-art-canvas">
        <View style={s.glowCircle} />
      </View>
      <View style={s.statsRow}>
        <StatBlock label={t('activity.km', { value: '' })} value={data.distanceKm.toFixed(1)} />
        <StatBlock label={t('activity.kmh', { value: '' })} value={`${data.avgKmh.toFixed(0)}`} />
        <StatBlock label={t('summary.movingTime')} value={fmtTime(data.movingS)} />
      </View>
    </>
  );
}

/** Map template: dark-tile background (placeholder) + stats strip. */
function MapCard({ data }: { data: ShareCardData }) {
  const { t } = useTranslation('common');
  return (
    <>
      <View style={s.mapPlaceholder} testID="map-canvas">
        <AppText variant="caption" style={s.mapLabel}>{t('ridemode.panelMap')}</AppText>
      </View>
      <View style={s.statsRow}>
        <StatBlock label={t('activity.km', { value: '' })} value={data.distanceKm.toFixed(1)} />
        <StatBlock label={t('summary.maxSpeed')} value={`${data.maxKmh.toFixed(0)}`} />
        <StatBlock label={t('summary.movingTime')} value={fmtTime(data.movingS)} />
      </View>
    </>
  );
}

/** Minimal template: huge km number + wordmark. */
function MinimalCard({ data }: { data: ShareCardData }) {
  const { t } = useTranslation('common');
  return (
    <View style={s.minimalInner}>
      <AppText style={s.bigKm} testID="big-km-label">{data.distanceKm.toFixed(1)}</AppText>
      <AppText style={s.bigKmUnit}>{t('activity.km', { value: '' }).trim().toUpperCase()}</AppText>
      <AppText style={s.wordmark}>{t('app.name')}</AppText>
    </View>
  );
}

function StatBlock({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.statBlock} testID={`stat-${label.toLowerCase().replace(/\s+/g, '-')}`}>
      <AppText style={s.statValue}>{value}</AppText>
      <AppText style={s.statLabel}>{label}</AppText>
    </View>
  );
}

export function ShareCard({ data, template = 'route_art', aspect = '9:16' }: Props) {
  const { t } = useTranslation('common');
  const size = ASPECT_STYLES[aspect];
  return (
    <View
      style={[s.card, size, { backgroundColor: PALETTE.bg }]}
      testID="share-card"
    >
      {template === 'route_art' && <RouteArtCard data={data} />}
      {template === 'map' && <MapCard data={data} />}
      {template === 'minimal' && <MinimalCard data={data} />}
      <View style={s.brandBadge}>
        <AppText style={s.brandText}>{t('app.name')}</AppText>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  card: { overflow: 'hidden', position: 'relative' },
  routeArtCanvas: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: PALETTE.bg,
  },
  glowCircle: {
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: PALETTE.brand,
    opacity: 0.15,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingBottom: 48,
    paddingTop: 12,
    justifyContent: 'space-around',
  },
  statBlock: { alignItems: 'center', gap: 2 },
  statValue: { color: PALETTE.text1, fontSize: 20, fontWeight: '700' },
  statLabel: { color: PALETTE.text3, fontSize: 11, letterSpacing: 1.2 },
  mapPlaceholder: {
    flex: 1,
    backgroundColor: PALETTE.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapLabel: { color: PALETTE.text3 },
  minimalInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  bigKm: { color: PALETTE.brand, fontSize: 80, fontWeight: '800', lineHeight: 88 },
  bigKmUnit: { color: PALETTE.text1, fontSize: 24, fontWeight: '300', letterSpacing: 4 },
  wordmark: { color: PALETTE.text1, fontSize: 14, letterSpacing: 8, marginTop: 24, opacity: 0.6 },
  brandBadge: {
    position: 'absolute',
    top: 16,
    right: 16,
    backgroundColor: PALETTE.brand,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  brandText: { color: PALETTE.onBrand, fontSize: 12, fontWeight: '700', letterSpacing: 1 },
});
