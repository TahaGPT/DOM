/**
 * Custom bottom tab bar (F1.6): blurred glass surface, 5 labelled tabs matching the riding journey
 * (Home · Rides · RIDE · Nearby · You), and a raised 64 dp orange RIDE button in the centre.
 * Grows cleanly at 200% font scale (labels wrap up to 2 lines) and hides during RideMode.
 */
import { Platform, StyleSheet, View } from 'react-native';
import { PressableX } from './PressableX';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';
import { glow } from '@dom/tokens';
import { haptic } from '../haptics';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon, type IconName } from './icons';
import { useShellStore } from '@/features/shell/shellStore';

type TabKey = 'index' | 'rides' | 'ride' | 'nearby' | 'you';

const TAB_CONFIG: Record<TabKey, { labelKey: string; icon: IconName }> = {
  index: { labelKey: 'tabs.home', icon: 'home' },
  rides: { labelKey: 'tabs.rides', icon: 'convoy' },
  ride: { labelKey: 'tabs.ride', icon: 'bike' },
  nearby: { labelKey: 'tabs.nearby', icon: 'location' },
  you: { labelKey: 'tabs.you', icon: 'user' },
};

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const { name, colors: c, space, target, glass } = useTheme();
  const { t } = useTranslation();
  const inRideMode = useShellStore((s) => s.inRideMode);

  if (inRideMode) return null;

  const visibleRoutes = state.routes.filter((r) => {
    const opts = descriptors[r.key]?.options as { hidden?: boolean } | undefined;
    return !opts?.hidden && r.name in TAB_CONFIG;
  });

  const handlePress = (routeKey: string, routeName: string, isFocused: boolean) => {
    haptic.light();
    const event = emitter.emit({
      type: 'tabPress',
      target: routeKey,
      canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      navigateToTab(routeKey);
    } else if (routeName === 'ride' && !event.defaultPrevented) {
      navigateToTab(routeKey);
    }
  };

  return (
    <View
      testID="tab-bar"
      accessibilityRole="tablist"
      style={[
        styles.dockWrap,
        {
          backgroundColor: c.bg,
          paddingBottom: Math.max(insets.bottom, space[2]),
          paddingHorizontal: space[3],
        },
      ]}
    >
      <View
        style={[
          styles.pillShell,
          {
            borderColor: c.borderStrong,
          },
        ]}
      >
        <View style={[StyleSheet.absoluteFill, styles.pillBackdrop]} pointerEvents="none">
          {Platform.OS !== 'web' && !glass?.active && (
            <BlurView intensity={70} tint={name === 'sun' ? 'light' : 'dark'} style={StyleSheet.absoluteFill} pointerEvents="none" />
          )}
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundColor: glass?.active ? glass.solid : c.surface, opacity: glass?.active ? 1 : Platform.OS === 'web' ? 0.96 : 0.92 },
            ]}
            pointerEvents="none"
          />
        </View>

        <View style={styles.row}>
          {visibleRoutes.map((route) => {
            const idx = state.routes.findIndex((r) => r.key === route.key);
            const focused = state.index === idx;
            const cfg = TAB_CONFIG[route.name as TabKey];
            const label = t(cfg.labelKey);

            if (route.name === 'ride') {
              const rideGlow = glow(name, 'brand');
              return (
                <View key={route.key} style={styles.centreSlot}>
                  <PressableX
                    testID="tab-ride"
                    accessibilityRole="tab"
                    accessibilityLabel={t('tabs.startRide')}
                    accessibilityState={{ selected: focused }}
                    onPress={() => handlePress(route.key, route.name, focused)}
                    style={({ pressed }) => [
                      styles.rideButton,
                      {
                        backgroundColor: pressed ? c.brandPressed : c.brand,
                        borderColor: c.bg,
                        shadowColor: rideGlow.shadowColor,
                        shadowOpacity: rideGlow.shadowOpacity,
                        shadowRadius: rideGlow.shadowRadius,
                        shadowOffset: rideGlow.shadowOffset,
                        transform: [{ scale: pressed ? 0.94 : focused ? 1.04 : 1 }],
                      },
                    ]}
                  >
                    <Icon name={cfg.icon} size={22} color={c.onBrand} />
                    <AppText variant="caption" tone="onBrand" style={styles.rideLabel} numberOfLines={1}>
                      {label}
                    </AppText>
                  </PressableX>
                </View>
              );
            }

            return (
              <PressableX
                key={route.key}
                testID={`tab-${route.name}`}
                accessibilityRole="tab"
                accessibilityLabel={label}
                accessibilityState={{ selected: focused }}
                onPress={() => handlePress(route.key, route.name, focused)}
                style={({ pressed }) => [
                  styles.tabItem,
                  {
                    minHeight: target.min,
                    backgroundColor: focused ? c.surface2 : 'transparent',
                    opacity: pressed ? 0.78 : 1,
                    transform: [{ scale: pressed ? 0.96 : 1 }],
                  },
                ]}
              >
                <Icon name={cfg.icon} size={20} color={focused ? c.brandInk : c.text2} />
                <AppText
                  variant="caption"
                  tone={focused ? 'text1' : 'text2'}
                  align="center"
                  numberOfLines={1}
                  style={focused ? styles.activeLabel : undefined}
                >
                  {label}
                </AppText>
                <View
                  testID={focused ? `tab-dot-${route.name}` : undefined}
                  accessible={false}
                  style={[styles.dot, { backgroundColor: focused ? c.brandInk : 'transparent' }]}
                />
              </PressableX>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockWrap: {
    paddingTop: 6,
  },
  pillShell: {
    borderRadius: 32,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    position: 'relative',
  },
  pillBackdrop: {
    borderRadius: 32,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 2,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 24,
    gap: 2,
    paddingVertical: 5,
    paddingHorizontal: 4,
  },
  activeLabel: {
    fontWeight: '600',
  },
  dot: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
    marginTop: 1,
  },
  centreSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rideButton: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2.5,
    marginTop: -14,
    marginBottom: -4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  rideLabel: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

