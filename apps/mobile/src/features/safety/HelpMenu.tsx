/**
 * Stationary-only Help Menu (F3.3):
 *   - Hidden when moving (>= 5 km/h).
 *   - Separates emergency tiles (accident, medical -> full SOS) from non-urgent tiles
 *     (breakdown, flat_tyre, out_of_fuel, lost -> Help Circle / F3.6).
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors } from '@dom/tokens';
import { AppText, Icon, type IconName } from '@/design/components';
import { useTheme } from '@/design/theme';
import type { EmergencyHelpType, NonEmergencyHelpType } from './nonEmergency';

export const STATIONARY_MAX_KMH = 5;

export type HelpMenuProps = {
  speedKmh: number;
  onEmergency: (type: EmergencyHelpType) => void;
  onNonUrgent: (type: NonEmergencyHelpType) => void;
};

type TileDef<T extends string> = {
  id: T;
  icon: IconName;
  labelKey: string;
};

const EMERGENCY_TILES: readonly TileDef<EmergencyHelpType>[] = [
  { id: 'accident', icon: 'alert', labelKey: 'sos.help.accident' },
  { id: 'medical', icon: 'hospital', labelKey: 'sos.help.medical' },
];

const NON_URGENT_TILES: readonly TileDef<NonEmergencyHelpType>[] = [
  { id: 'breakdown', icon: 'mechanic', labelKey: 'sos.help.breakdown' },
  { id: 'flat_tyre', icon: 'tyre', labelKey: 'sos.help.flatTyre' },
  { id: 'out_of_fuel', icon: 'fuel', labelKey: 'sos.help.outOfFuel' },
  { id: 'lost', icon: 'location', labelKey: 'sos.help.lost' },
];

export function HelpMenu({ speedKmh, onEmergency, onNonUrgent }: HelpMenuProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();

  if (speedKmh >= STATIONARY_MAX_KMH) {
    return null;
  }

  return (
    <View style={{ width: '100%', gap: space[3] }} testID="help-menu">
      <AppText variant="label" tone="text2" testID="help-menu-emergency-label">
        {t('sos.help.emergencyHeader')}
      </AppText>
      <View style={[styles.grid, { gap: space[2] }]}>
        {EMERGENCY_TILES.map((tile) => (
          <Pressable
            key={tile.id}
            testID={`help-tile-${tile.id}`}
            accessibilityRole="button"
            accessibilityLabel={t(tile.labelKey)}
            onPress={() => onEmergency(tile.id)}
            style={[styles.tile, { backgroundColor: c.sos, borderColor: c.sos }]}
          >
            <Icon name={tile.icon} size={20} color={colors.dark.bg} />
            <AppText variant="body" style={{ color: colors.dark.bg, flex: 1 }}>
              {t(tile.labelKey)}
            </AppText>
          </Pressable>
        ))}
      </View>

      <AppText variant="label" tone="text2" testID="help-menu-nonurgent-label">
        {t('sos.help.nonUrgentHeader')}
      </AppText>
      <View style={[styles.grid, { gap: space[2] }]}>
        {NON_URGENT_TILES.map((tile) => (
          <Pressable
            key={tile.id}
            testID={`help-tile-${tile.id}`}
            accessibilityRole="button"
            accessibilityLabel={t(tile.labelKey)}
            onPress={() => onNonUrgent(tile.id)}
            style={[styles.tile, { backgroundColor: c.surface2, borderColor: c.border }]}
          >
            <Icon name={tile.icon} size={20} color={c.text1} />
            <AppText variant="body" style={{ color: c.text1, flex: 1 }}>
              {t(tile.labelKey)}
            </AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    width: '48%',
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
  },
});

