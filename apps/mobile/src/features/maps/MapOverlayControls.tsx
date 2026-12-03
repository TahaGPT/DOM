/**
 * Floating Strava-style right-edge vertical control stack for interactive maps:
 * Layers picker (Standard / Satellite / Hybrid), 3D tilt toggle, Recenter, and optional Pin/Draw toggle.
 */
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Icon, PressableX } from '@/design/components';

export type MapOverlayControlsProps = {
  onOpenLayers: () => void;
  layersActiveCount?: number;
  is3d?: boolean;
  onToggle3d?: () => void;
  onRecenter?: () => void;
  onPinAction?: () => void;
  pinActive?: boolean;
  pinAccessibilityLabel?: string;
  compact?: boolean;
};

export function MapOverlayControls({
  onOpenLayers,
  layersActiveCount = 0,
  is3d = false,
  onToggle3d,
  onRecenter,
  onPinAction,
  pinActive = false,
  pinAccessibilityLabel,
  compact = false,
}: MapOverlayControlsProps) {
  const { colors: c, glass } = useTheme();
  const { t } = useTranslation();
  const size = compact ? 36 : 42;
  const bg = glass?.active ? glass.solid : c.surface2;

  return (
    <View style={[styles.stack, compact ? styles.gapCompact : styles.gapRegular]} pointerEvents="box-none">
      <PressableX
        testID="map-layers-btn"
        accessibilityRole="button"
        accessibilityLabel={t('maps.layersTitle')}
        onPress={onOpenLayers}
        style={({ pressed }) => [
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: bg,
            borderColor: layersActiveCount > 0 ? c.brand : c.borderStrong,
            opacity: pressed ? 0.8 : 1,
          },
        ]}
      >
        <Icon name="layers" size={compact ? 17 : 20} color={layersActiveCount > 0 ? c.brandInk : c.text1} />
        {layersActiveCount > 0 ? (
          <View style={[styles.badge, { backgroundColor: c.text1, borderColor: c.bg }]}>
            <AppText variant="caption" tone="onBrand" style={styles.badgeText}>
              {String(layersActiveCount)}
            </AppText>
          </View>
        ) : null}
      </PressableX>

      {onToggle3d ? (
        <PressableX
          testID="map-3d-btn"
          accessibilityRole="button"
          accessibilityLabel={t('maps.mode3d')}
          accessibilityState={{ selected: is3d }}
          onPress={onToggle3d}
          style={({ pressed }) => [
            styles.circle,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: bg,
              borderColor: is3d ? c.brand : c.borderStrong,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <AppText
            variant="caption"
            tone={is3d ? 'brandInk' : 'text1'}
            style={styles.text3d}
          >
            {t('maps.mode3dShort')}
          </AppText>
        </PressableX>
      ) : null}

      {onRecenter ? (
        <PressableX
          testID="map-recenter-btn"
          accessibilityRole="button"
          accessibilityLabel={t('maps.recenter')}
          onPress={onRecenter}
          style={({ pressed }) => [
            styles.circle,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: bg,
              borderColor: c.borderStrong,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Icon name="locate" size={compact ? 17 : 20} color={c.text1} />
        </PressableX>
      ) : null}

      {onPinAction ? (
        <PressableX
          testID="map-pin-btn"
          accessibilityRole="button"
          accessibilityLabel={pinAccessibilityLabel ?? t('planner.pin')}
          accessibilityState={{ selected: pinActive }}
          onPress={onPinAction}
          style={({ pressed }) => [
            styles.circle,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
              backgroundColor: pinActive ? c.brand : bg,
              borderColor: pinActive ? c.brand : c.borderStrong,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          <Icon name="pencil" size={compact ? 16 : 19} color={pinActive ? c.onBrand : c.text1} />
        </PressableX>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: {
    alignItems: 'center',
  },
  gapRegular: { gap: 10 },
  gapCompact: { gap: 8 },
  circle: {
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    fontSize: 10,
    lineHeight: 12,
    fontWeight: '700',
  },
  text3d: {
    fontWeight: '800',
    letterSpacing: -0.2,
  },
});
