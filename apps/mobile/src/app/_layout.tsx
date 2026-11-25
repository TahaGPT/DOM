/**
 * Root layout (F1.1). Boot order: splash held → i18n, telemetry, connectivity, offline queue → splash hidden.
 * Theme: dark token variables are applied at the root. ThemeProvider/useTheme + Sun mode arrive in F0.2 Part B,
 * fonts in F0.2 Part B, the brand AnimatedSplash in F0.1 Part B.
 */
import '../global.css';
import { useEffect } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { vars } from 'nativewind';
import { themeVars, colors } from '@dom/tokens';
import { initI18n } from '@/lib/i18n';
import { initSentry } from '@/lib/sentry';
import { initAnalytics } from '@/lib/analytics';
import { startNetInfo } from '@/lib/netinfo';
import { startQueueWorker } from '@/lib/queue';
import { queryClient } from '@/lib/queryClient';

void SplashScreen.preventAutoHideAsync();
// Synchronous boot work runs once at module load (i18n resources are bundled, so init is immediate).
initSentry();
initI18n();
initAnalytics();

const darkVars = vars(themeVars('dark'));

export default function RootLayout() {
  useEffect(() => {
    const stopNet = startNetInfo();
    const stopQueue = startQueueWorker();
    SplashScreen.hide();
    return () => {
      stopNet();
      stopQueue();
    };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.dark.bg }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <View style={[{ flex: 1 }, darkVars]}>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.dark.bg } }} />
          </View>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
