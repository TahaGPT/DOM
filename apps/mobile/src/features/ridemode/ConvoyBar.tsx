/**
 * ConvoyBar (F2.2).
 *
 * Solo mode: single "Solo ride" chip.
 * Group mode (F4.5 data): horizontal row of rider dots in progress order.
 *   - Leader at top, Sweep at bottom (natural mapping, Norman Week 1)
 *   - YOU highlighted (recognition, N6)
 *   - Behind riders: caution icon + text — NEVER colour alone (HCI rule, Week 2)
 *   - Gap markers drawn proportionally
 *
 * Props accept ConvoyViewModel; real convoy data wired in F4.5.
 */
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { colors as tokenColors } from '@dom/tokens';
import { useTheme } from '@/design/theme';
import { AppText, Chip, Icon } from '@/design/components';

export type ConvoyRider = {
  id: string;
  name: string;
  isYou: boolean;
  isLead: boolean;
  isSweep: boolean;
  progressM: number;      // metres from start (for ordering)
  behindYouByM?: number;  // positive if behind you
  /** F4.5: the engine's verdict on this rider (with the gap in metres) */
  state?: 'with_pack' | 'behind' | 'ahead' | 'signal_lost' | 'stopped_offpack' | 'incident';
  gapM?: number;
};

export type ConvoyViewModel =
  | { mode: 'solo' }
  | { mode: 'group'; riders: ConvoyRider[]; yourId: string };

export type ConvoyBarProps = {
  convoy: ConvoyViewModel;
};

export function ConvoyBar({ convoy }: ConvoyBarProps) {
  const { t } = useTranslation('common');
  const { colors: c, space, name: themeName } = useTheme();
  const isDark = themeName === 'dark';

  if (convoy.mode === 'solo') {
    return (
      <View style={[styles.root, { backgroundColor: c.surface, padding: space[3] }]} testID="convoy-bar-solo">
        <Chip label={t('ridemode.soloRide')} />
      </View>
    );
  }

  // Sort by progress (lead first)
  const ordered = [...convoy.riders].sort((a, b) => b.progressM - a.progressM);

  return (
    <View style={[styles.root, { backgroundColor: c.surface, padding: space[3], gap: space[2] }]} testID="convoy-bar-group">
      <AppText variant="caption" tone="text2">
        {t('ridemode.convoyLabel')}
      </AppText>
      <View style={[styles.row, { gap: space[3] }]}>
        {ordered.map((rider) => {
          const isBehind = rider.state === undefined && (rider.behindYouByM ?? 0) > 100;
          const flagged = rider.state === 'behind' || rider.state === 'ahead' || rider.state === 'signal_lost' || rider.state === 'stopped_offpack' || rider.state === 'incident';
          const stateIcon = { behind: 'alert', ahead: 'alert', signal_lost: 'offline', stopped_offpack: 'clock', incident: 'sos' } as const;
          const stateInk = isDark ? tokenColors.dark.cautionInk : tokenColors.sun.cautionInk;
          return (
            <View key={rider.id} style={[styles.riderCol, { gap: space[1] }]} testID={`rider-${rider.id}`}>
              {/* Dot — size indicates role */}
              <View
                style={[
                  styles.dot,
                  {
                    backgroundColor: rider.isYou
                      ? (isDark ? tokenColors.dark.brand : tokenColors.sun.brand)
                      : (isDark ? tokenColors.dark.text2 : tokenColors.sun.text2),
                    width: rider.isYou ? 16 : 10,
                    height: rider.isYou ? 16 : 10,
                    borderRadius: rider.isYou ? 8 : 5,
                  },
                ]}
                accessibilityElementsHidden
              />

              {/* YOU label */}
              {rider.isYou && (
                <AppText variant="caption" style={{ color: isDark ? tokenColors.dark.brand : tokenColors.sun.brandInk }} testID={`rider-${rider.id}-you`}>
                  {t('ridemode.you')}
                </AppText>
              )}

              {/* Lead / Sweep tag */}
              {(rider.isLead || rider.isSweep) && !rider.isYou && (
                <AppText variant="caption" tone="text2">
                  {rider.isLead ? '▲' : '▼'}
                </AppText>
              )}

              {/* Behind caution — colour + icon + text, NOT colour alone */}
              {isBehind && !rider.isYou && (
                <View
                  style={[styles.behindChip, { gap: 2 }]}
                  accessibilityLabel={t('ridemode.behindLabel', { dist: ((rider.behindYouByM ?? 0) / 1000).toFixed(1) })}
                  testID={`rider-${rider.id}-behind`}
                >
                  <Icon
                    name="alert"
                    size={10}
                    color={isDark ? tokenColors.dark.cautionInk : tokenColors.sun.cautionInk}
                  />
                  <AppText variant="caption" style={{ color: isDark ? tokenColors.dark.cautionInk : tokenColors.sun.cautionInk }}>
                    {t('ridemode.behindLabel', { dist: ((rider.behindYouByM ?? 0) / 1000).toFixed(1) })}
                  </AppText>
                </View>
              )}

              {/* Engine state (F4.5): icon + words, never colour alone; "signal lost" is its own state */}
              {flagged && rider.state && (
                <View style={[styles.behindChip, { gap: 2 }]} testID={`rider-${rider.id}-${rider.state}`} accessibilityLabel={t(`ridemode.state.${rider.state}`, { dist: ((rider.gapM ?? 0) / 1000).toFixed(1) })}>
                  <Icon name={stateIcon[rider.state as keyof typeof stateIcon]} size={10} color={stateInk} />
                  <AppText variant="caption" style={{ color: stateInk }}>
                    {t(`ridemode.state.${rider.state}`, { dist: ((rider.gapM ?? 0) / 1000).toFixed(1) })}
                  </AppText>
                </View>
              )}

              {/* Rider name (truncated) */}
              <AppText variant="caption" tone="text2" numberOfLines={1}>
                {rider.isYou ? '' : rider.name}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { borderRadius: 12 },
  row: { flexDirection: 'row', alignItems: 'flex-end', flexWrap: 'nowrap' },
  riderCol: { alignItems: 'center' },
  dot: {},
  behindChip: { flexDirection: 'row', alignItems: 'center' },
});

