/**
 * Root layout. Boot order:
 *   native splash held → i18n, telemetry (module load) → fonts loaded (F0.2) → AnimatedSplash takes over on an
 *   identical frame (F0.1) → app. Connectivity + offline queue start immediately (F1.1).
 * Providers: gestures · safe area · React Query · ThemeProvider (dark / Sun / auto, F0.2) · ToastProvider (F0.3).
 * ThemeRoot applies the theme's CSS variables so NativeWind classes and useTheme() agree.
 * Auth (F1.2): the Supabase session starts at mount; AuthGate sends signed-out riders to sign-in, new riders to
 * onboarding and everyone else to the app (src/features/auth/routeGuard.ts).
 */
import '../global.css';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { QueryClientProvider } from '@tanstack/react-query';
import { colors } from '@dom/tokens';
import { initI18n } from '@/lib/i18n';
import { initSentry } from '@/lib/sentry';
import { initAnalytics } from '@/lib/analytics';
import { startNetInfo } from '@/lib/netinfo';
import { startQueueWorker } from '@/lib/queue';
import { queryClient } from '@/lib/queryClient';
import { AnimatedSplash } from '@/design/AnimatedSplash';
import { useAppFonts } from '@/design/fonts';
import { ThemeProvider, ThemeRoot, useTheme } from '@/design/theme';
import { ToastProvider } from '@/design/components';
import { startSession, useSession } from '@/features/auth/session';
import { guardRedirect } from '@/features/auth/routeGuard';

// SIMULATION badge (F1.7): required only outside production so the minifier strips it from release bundles
const SimBadge: () => ReactNode =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/SimBadge').SimBadge : () => null;

void SplashScreen.preventAutoHideAsync();
// Synchronous boot work runs once at module load (i18n resources are bundled, so init is immediate).
initSentry();
initI18n();
initAnalytics();

export default function RootLayout() {
  const [fontsReady] = useAppFonts();

  useEffect(() => {
    const stopNet = startNetInfo();
    const stopQueue = startQueueWorker();
    const stopSession = startSession();
    return () => {
      stopNet();
      stopQueue();
      stopSession();
    };
  }, []);

  // Keep the native splash until fonts are ready, so the first frame is never in fallback fonts.
  if (!fontsReady) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.dark.bg }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <ThemeProvider>
            <ToastProvider>
              <AppShell />
            </ToastProvider>
          </ThemeProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

function AppShell() {
  const { name, colors: c } = useTheme();
  const [splashDone, setSplashDone] = useState(false);
  const hideNativeSplash = useCallback(() => SplashScreen.hide(), []);
  const finishSplash = useCallback(() => setSplashDone(true), []);
  return (
    <ThemeRoot>
      <StatusBar style={name === 'sun' ? 'dark' : 'light'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
      <AuthGate />
      <SimBadge />
      {!splashDone && <AnimatedSplash onReady={hideNativeSplash} onFinish={finishSplash} />}
    </ThemeRoot>
  );
}

/** Applies the route guard whenever the session or the current route changes; covers the app until auth is known. */
function AuthGate() {
  const status = useSession((s) => s.status);
  const onboarded = useSession((s) => s.onboarded);
  const segments = useSegments();
  const { colors: c } = useTheme();
  const target = guardRedirect({ status, onboarded }, segments, process.env.EXPO_PUBLIC_APP_ENV !== 'prod');
  useEffect(() => {
    if (target) router.replace(target);
  }, [target]);
  if (status !== 'loading') return null;
  return <View testID="auth-loading" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />;
}
