/**
 * HintChips (F2.2).
 *
 * Low-emphasis signifier chips at the edges of the HUD:
 *   "◁ Panels ▷"  "↓ Regroup"  "↑ Fuel"
 * 13pt, dim; fades out after 5 s of no interaction.
 * Reappears whenever a touch is detected on the HUD.
 *
 * HCI: signifiers communicate affordances (Norman, Week 1). Fade prevents distraction
 * while riding (attention management, Week 2).
 */
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText } from '@/design/components';

const FADE_DELAY_MS = 5000;
const FADE_DURATION_MS = 600;

export type HintChipsProps = {
  /** Bump this whenever a touch is detected on the HUD root to reset the fade timer. */
  touchSeq?: number;
};

export function HintChips({ touchSeq = 0 }: HintChipsProps) {
  const { t } = useTranslation('common');
  const { colors: c } = useTheme();

  const opacity = useSharedValue(1);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    opacity.value = withTiming(1, { duration: 0 });
    timer.current = setTimeout(() => {
      opacity.value = withTiming(0, { duration: FADE_DURATION_MS });
    }, FADE_DELAY_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [touchSeq, opacity]);

  const animStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Animated.View
      style={[styles.root, animStyle]}
      pointerEvents="none"
      testID="hint-chips"
      importantForAccessibility="no-hide-descendants"
    >
      {/* Panels hint */}
      <AppText variant="caption" tone="text3" style={[styles.chip, { color: c.text3 }]}>
        {t('ridemode.hintPanels')}
      </AppText>

      {/* Centre hints */}
      <View style={styles.centre}>
        <AppText variant="caption" tone="text3" style={{ color: c.text3 }}>
          {t('ridemode.hintRegroup')}
        </AppText>
        <AppText variant="caption" tone="text3" style={{ color: c.text3 }}>
          {t('ridemode.hintFuel')}
        </AppText>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 120,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  chip: { flex: 0 },
  centre: { flex: 1, flexDirection: 'row', justifyContent: 'center', gap: 24 },
});
