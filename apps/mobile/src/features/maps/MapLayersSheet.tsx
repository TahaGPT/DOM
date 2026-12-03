/**
 * Strava-inspired Map Layers bottom sheet:
 * visual preview grid for unlocked Map Types (Standard, Satellite, Hybrid)
 * and View & Overlays (3D View), with crisp brand orange selection rings.
 */
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, IconButton, PressableX } from '@/design/components';
import type { BaseMap } from './baseMap';

export type MapLayersSheetProps = {
  visible: boolean;
  onClose: () => void;
  base: BaseMap;
  onSelectBase: (b: BaseMap) => void;
  is3d?: boolean;
  onToggle3d?: () => void;
  testID?: string;
};

function MapTypePreview({ kind }: { kind: BaseMap }) {
  const { colors: c } = useTheme();
  if (kind === 'road') {
    return (
      <Svg width="100%" height="100%" viewBox="0 0 76 76" accessible={false}>
        <Rect width={76} height={76} fill={c.map.water} />
        <Path d="M0,18 L34,10 L56,28 L76,22 L76,76 L0,76 Z" fill={c.map.land} />
        <Path d="M8,46 Q24,36 42,50 T76,42 L76,76 L0,76 Z" fill={c.map.park} opacity={0.85} />
        <Path d="M-4,56 L78,24" stroke={c.map.roadMajor} strokeWidth={2.5} />
        <Path d="M22,-4 L44,78" stroke={c.map.roadMid} strokeWidth={1.8} />
        <Path d="M10,60 C24,42 36,34 62,18" stroke={c.brand} strokeWidth={3} strokeLinecap="round" fill="none" />
        <Circle cx={18} cy={14} r={2} fill={c.sosInk} />
        <Circle cx={58} cy={52} r={2} fill={c.okInk} />
      </Svg>
    );
  }
  if (kind === 'satellite') {
    return (
      <Svg width="100%" height="100%" viewBox="0 0 76 76" accessible={false}>
        <Defs>
          <LinearGradient id="satBg" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0%" stopColor={c.okInk} stopOpacity={0.34} />
            <Stop offset="55%" stopColor={c.map.park} stopOpacity={0.95} />
            <Stop offset="100%" stopColor={c.surface} stopOpacity={0.95} />
          </LinearGradient>
        </Defs>
        <Rect width={76} height={76} fill={c.surface} />
        <Rect width={76} height={76} fill="url(#satBg)" />
        <Path d="M0,10 Q28,28 52,18 T76,34 L76,68 Q40,56 18,74 L0,76 Z" fill={c.ok} opacity={0.18} />
        <Path d="M36,0 C42,26 24,48 48,76" stroke={c.surface} strokeWidth={4} opacity={0.8} fill="none" />
        <Path d="M0,48 L76,32" stroke={c.map.roadMajor} strokeWidth={1.5} opacity={0.65} />
      </Svg>
    );
  }
  return (
    <Svg width="100%" height="100%" viewBox="0 0 76 76" accessible={false}>
      <Rect width={76} height={76} fill={c.surface} />
      <Path d="M0,0 L76,0 L76,76 L0,76 Z" fill={c.okInk} opacity={0.28} />
      <Path d="M0,30 Q30,18 52,42 T76,28 L76,76 L0,76 Z" fill={c.map.park} opacity={0.8} />
      <Path d="M12,68 C26,46 42,38 66,10" stroke={c.ok} strokeWidth={3.5} strokeLinecap="round" fill="none" />
      <Path d="M0,26 L76,48" stroke={c.text1} strokeWidth={1.2} strokeDasharray="3 3" opacity={0.6} />
      <Circle cx={52} cy={38} r={2.4} fill={c.info} />
      <Circle cx={22} cy={22} r={2.4} fill={c.text1} />
    </Svg>
  );
}

function Terrain3dPreview({ active }: { active: boolean }) {
  const { colors: c } = useTheme();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 76 76" accessible={false}>
      <Rect width={76} height={76} fill={c.map.water} />
      <Path d="M0,44 L24,22 L48,34 L76,14 L76,76 L0,76 Z" fill={c.map.land} />
      <Path d="M6,56 L28,36 L52,48 L76,28" stroke={c.borderStrong} strokeWidth={1.2} fill="none" />
      <Path d="M10,66 L36,44 L56,56 L76,40" stroke={c.borderStrong} strokeWidth={1.2} fill="none" />
      <Path d="M12,56 C24,38 40,42 64,22" stroke={active ? c.brand : c.info} strokeWidth={3} strokeLinecap="round" fill="none" />
    </Svg>
  );
}

export function MapLayersSheet({
  visible,
  onClose,
  base,
  onSelectBase,
  is3d = false,
  onToggle3d,
  testID = 'map-layers-sheet',
}: MapLayersSheetProps) {
  const { colors: c, radius, space, glass } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const types: { id: BaseMap; label: string }[] = [
    { id: 'road', label: t('maps.standard') },
    { id: 'satellite', label: t('maps.satellite') },
    { id: 'hybrid', label: t('maps.hybrid') },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable
        accessibilityLabel={t('common.close')}
        accessibilityRole="button"
        style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]}
        onPress={onClose}
      />
      <View
        testID={testID}
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            backgroundColor: glass?.active ? glass.solid : c.surface2,
            borderColor: c.borderStrong,
            borderTopColor: glass?.active ? glass.highlight : c.borderStrong,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            paddingBottom: insets.bottom + space[5],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: c.borderStrong }]} accessible={false} />
        <View style={[styles.headerRow, { paddingHorizontal: space[4], paddingBottom: space[2] }]}>
          <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
            {t('maps.layersTitle')}
          </AppText>
          <IconButton
            icon="close"
            accessibilityLabel={t('common.close')}
            onPress={onClose}
            testID="layers-sheet-close"
          />
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], gap: space[5] }} showsVerticalScrollIndicator={false}>
          <View style={{ gap: space[3] }}>
            <AppText variant="label">{t('maps.mapTypes')}</AppText>
            <View style={[styles.gridRow, { gap: space[3] }]} accessibilityRole="radiogroup">
              {types.map((item) => {
                const selected = base === item.id;
                return (
                  <PressableX
                    key={item.id}
                    testID={`layer-type-${item.id}`}
                    accessibilityRole="radio"
                    accessibilityLabel={item.label}
                    accessibilityState={{ selected }}
                    onPress={() => onSelectBase(item.id)}
                    style={({ pressed }) => [
                      styles.tileWrap,
                      { opacity: pressed ? 0.8 : 1 },
                    ]}
                  >
                    <View
                      style={[
                        styles.thumb,
                        {
                          borderRadius: radius.md,
                          borderColor: selected ? c.brand : c.borderStrong,
                          borderWidth: selected ? 2.5 : 1,
                          backgroundColor: c.surface,
                        },
                      ]}
                    >
                      <MapTypePreview kind={item.id} />
                    </View>
                    <AppText
                      variant="caption"
                      tone={selected ? 'brandInk' : 'text2'}
                      style={selected ? styles.selectedLabel : undefined}
                      align="center"
                    >
                      {item.label}
                    </AppText>
                  </PressableX>
                );
              })}
            </View>
          </View>

          {onToggle3d ? (
            <View style={{ gap: space[3] }}>
              <AppText variant="label">{t('maps.viewOptions')}</AppText>
              <View style={[styles.gridRow, { gap: space[3] }]}>
                <PressableX
                  testID="layer-3d"
                  accessibilityRole="checkbox"
                  accessibilityLabel={t('maps.mode3d')}
                  accessibilityState={{ checked: is3d }}
                  onPress={onToggle3d}
                  style={({ pressed }) => [
                    styles.tileWrap,
                    { opacity: pressed ? 0.8 : 1 },
                  ]}
                >
                  <View
                    style={[
                      styles.thumb,
                      {
                        borderRadius: radius.md,
                        borderColor: is3d ? c.brand : c.borderStrong,
                        borderWidth: is3d ? 2.5 : 1,
                        backgroundColor: c.surface,
                      },
                    ]}
                  >
                    <Terrain3dPreview active={is3d} />
                  </View>
                  <AppText
                    variant="caption"
                    tone={is3d ? 'brandInk' : 'text2'}
                    style={is3d ? styles.selectedLabel : undefined}
                    align="center"
                  >
                    {t('maps.mode3d')}
                  </AppText>
                </PressableX>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderWidth: 1,
    borderBottomWidth: 0,
    paddingTop: 10,
    maxHeight: '78%',
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    marginBottom: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  flex: { flex: 1 },
  gridRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tileWrap: {
    width: 78,
    alignItems: 'center',
    gap: 6,
  },
  thumb: {
    width: 74,
    height: 74,
    overflow: 'hidden',
  },
  selectedLabel: {
    fontWeight: '700',
  },
});
