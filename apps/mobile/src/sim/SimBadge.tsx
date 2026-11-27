/**
 * SIMULATION badge (F1.7): pinned top-left on every screen whenever any simulated input is active, so nobody — tester,
 * study participant, or a teammate glancing at the phone — mistakes replayed data for a real ride (N1, disclosure).
 * Hazard-striped caution pill with black text; not interactive, but announced once when it appears.
 */
import { useEffect } from 'react';
import { AccessibilityInfo, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Line, Pattern, Rect } from 'react-native-svg';
import { AppText, Icon } from '@/design/components';
import { useTheme } from '@/design/theme';
import { DEV_TEXT } from './devText';
import { isSimulating, useSim } from './simStore';

export function SimBadge() {
  const sim = useSim();
  const on = isSimulating(sim);
  const { colors: c, radius } = useTheme();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (on) AccessibilityInfo.announceForAccessibility(DEV_TEXT.badgeAnnounce);
  }, [on]);
  if (!on) return null;
  return (
    <View
      testID="sim-badge"
      pointerEvents="none"
      accessible
      accessibilityLabel={DEV_TEXT.badgeAnnounce}
      style={[styles.wrap, { top: insets.top + 4, left: 8, borderRadius: radius.pill, backgroundColor: c.caution, borderColor: c.onCaution }]}
    >
      <Svg width={14} height={18} style={styles.stripes}>
        <Defs>
          <Pattern id="hazard" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <Line x1={0} y1={0} x2={0} y2={6} stroke={c.onCaution} strokeWidth={3} />
          </Pattern>
        </Defs>
        <Rect width={14} height={18} fill="url(#hazard)" />
      </Svg>
      <Icon name="live" size={14} color={c.onCaution} />
      <AppText variant="caption" tone="onCaution" style={styles.text}>
        {DEV_TEXT.badge}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', zIndex: 900, flexDirection: 'row', alignItems: 'center', gap: 6, paddingRight: 10, paddingLeft: 4, paddingVertical: 3, borderWidth: 1, overflow: 'hidden' },
  stripes: { borderRadius: 9, overflow: 'hidden' },
  text: { fontWeight: '700', letterSpacing: 1 },
});
