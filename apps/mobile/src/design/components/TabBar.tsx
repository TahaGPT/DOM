/**
 * Custom bottom tab bar (F1.6): blurred glass surface, 5 labelled tabs matching the riding journey
 * (Home · Rides · RIDE · Nearby · You), and a raised 64 dp orange RIDE button in the centre.
 * Grows cleanly at 200% font scale (labels wrap up to 2 lines) and hides during RideMode.
 */
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from 'expo-router/build/react-navigation/bottom-tabs/types';
import { BlurView } from 'expo-blur';
import { useTranslation } from 'react-i18next';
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
  const { name, colors: c, space, target } = useTheme();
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
        styles.outer,
        {
          minHeight: 64 + insets.bottom,
          paddingBottom: Math.max(insets.bottom, space[2]),
          borderTopColor: c.border,
        },
      ]}
    >
      {Platform.OS !== 'web' && (
        <BlurView intensity={60} tint={name === 'sun' ? 'light' : 'dark'} style={StyleSheet.absoluteFill} pointerEvents="none" />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.surface, opacity: Platform.OS === 'web' ? 0.96 : 0.85 }]} pointerEvents="none" />
      <View style={styles.row}>
        {visibleRoutes.map((route) => {
          const idx = state.routes.findIndex((r) => r.key === route.key);
          const focused = state.index === idx;
          const cfg = TAB_CONFIG[route.name as TabKey];
          const label = t(cfg.labelKey);

          if (route.name === 'ride') {
            return (
              <View key={route.key} style={styles.centreSlot}>
                <Pressable
                  testID="tab-ride"
                  accessibilityRole="button"
                  accessibilityLabel={t('tabs.startRide')}
                  accessibilityState={{ selected: focused }}
                  onPress={() => handlePress(route.key, route.name, focused)}
                  style={({ pressed }) => [
                    styles.rideButton,
                    {
                      backgroundColor: pressed ? c.brandPressed : c.brand,
                      borderColor: c.bg,
                      transform: [{ scale: pressed ? 0.96 : 1 }],
                      shadowColor: c.brandInk,
                      shadowOpacity: name === 'dark' ? 0.26 : 0.16,
                      shadowRadius: 14,
                      shadowOffset: { width: 0, height: pressed ? 2 : 5 },
                      elevation: pressed ? 3 : 7,
                    },
                  ]}
                >
                  <Icon name={cfg.icon} size={22} color={c.onBrand} />
                  <AppText variant="caption" tone="onBrand" style={styles.rideLabel} numberOfLines={1}>
                    {label}
                  </AppText>
                </Pressable>
              </View>
            );
          }

          return (
            <Pressable
              key={route.key}
              testID={`tab-${route.name}`}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected: focused }}
              onPress={() => handlePress(route.key, route.name, focused)}
              style={({ pressed }) => [
                styles.tabItem,
                { minHeight: target.min, opacity: pressed ? 0.75 : 1 },
              ]}
            >
              <Icon name={cfg.icon} size={22} color={focused ? c.brandInk : c.text2} />
              <AppText
                variant="caption"
                tone={focused ? 'text1' : 'text2'}
                align="center"
                numberOfLines={2}
                style={focused ? styles.activeLabel : undefined}
              >
                {label}
              </AppText>
              <View
                testID={focused ? `tab-dot-${route.name}` : undefined}
                accessible={false}
                style={[styles.dot, { backgroundColor: focused ? c.brandInk : 'transparent' }]}
              />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    justifyContent: 'flex-end',
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  activeLabel: {
    fontWeight: '600',
  },
  dot: { width: 16, height: 3, borderRadius: 2, marginTop: 3 },
  centreSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 2,
  },
  rideButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    marginTop: -22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
  },
  rideLabel: {
    fontWeight: '700',
    letterSpacing: 0.5,
  },
});

