/**
 * Root layout. Boot order:
 *   native splash held → i18n, telemetry (module load) → fonts loaded (F0.2) → AnimatedSplash takes over on an
 *   identical frame (F0.1) → app. Connectivity + offline queue start immediately (F1.1).
 * Providers: gestures · safe area · React Query · ThemeProvider (dark / Sun / auto, F0.2) · ToastProvider (F0.3).
 * ThemeRoot applies the theme's CSS variables so NativeWind classes and useTheme() agree.
 * Auth (F1.2): the Supabase session starts at mount; AuthGate sends signed-out riders to sign-in, new riders to
 * onboarding and everyone else to the app (src/features/auth/routeGuard.ts).
 * Shell (F1.6): foreground notification handling, notification-tap routing, push token sync, deferred deep links.
 * Ride (F2.1): locationTask is imported here so TaskManager.defineTask runs before the navigator loads.
 */
// Register background GPS task before navigator initialises (F2.1)
import '@/features/ride/locationTask';
import '../global.css';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { Stack, router, useSegments } from 'expo-router';
import { GlassLayer } from '@/design/glassLayer';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View, Platform } from 'react-native';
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
import { consumePendingLink, savePendingLink } from '@/lib/linking';
import { configureForegroundNotifications, handleNotificationTap, registerPushTokenForUser } from '@/lib/notifications';
import { AnimatedSplash } from '@/design/AnimatedSplash';
import { useAppFonts } from '@/design/fonts';
import { ThemeProvider, ThemeRoot, useTheme } from '@/design/theme';
import { ToastProvider } from '@/design/components';
import { startSession, useSession } from '@/features/auth/session';
import { guardRedirect } from '@/features/auth/routeGuard';
import { addInboxNotification } from '@/features/notifications/store';
import { RideLocationBridge } from '@/features/ride/RideLocationBridge';
import { crashService, startCrashServiceBinding } from '@/features/safety/crashService';
import { buildIncidentContext } from '@/features/safety/incidentContext';
import { startLiveSharingBinding } from '@/features/safety/liveSharing';
import { defaultDeps as familyDeps, startFamilyBeaconBinding } from '@/features/family/service';
import { onBeaconArrived } from '@/features/family/arrivalNotice';
import { startConvoyBinding } from '@/features/convoy';
import { startPendingResolveWorker, useIncidentStore } from '@/features/safety/incidentStore';

// SIMULATION badge + 3-finger dev gesture (F1.7/F1.6/F3.1): required only outside production so the minifier strips them
const SimBadge: () => ReactNode =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/SimBadge').SimBadge : () => null;
const DevGesture: ({ children }: { children: ReactNode }) => ReactNode =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/DevGesture').DevGesture : ({ children }) => children;
const SimConvoy: () => ReactNode =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/SimConvoy').SimConvoy : () => null;
const DevCrashOverlay: () => ReactNode =
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/DevCrashOverlay').DevCrashOverlay : () => null;

void SplashScreen.preventAutoHideAsync();
// Synchronous boot work runs once at module load (i18n resources are bundled, so init is immediate).
initSentry();
initI18n();
initAnalytics();
configureForegroundNotifications();

export default function RootLayout() {
  const [fontsReady] = useAppFonts();

  useEffect(() => {
    const stopNet = startNetInfo();
    const stopQueue = startQueueWorker();
    const stopSession = startSession();
    const stopCrash = startCrashServiceBinding();
    const stopLiveSharing = startLiveSharingBinding();
    const stopFamilyBeacon = startFamilyBeaconBinding(familyDeps((a) => void onBeaconArrived(a)));
    const stopConvoy = startConvoyBinding();
    const stopResolveRetries = startPendingResolveWorker();
    const unsubCrashTrigger = crashService.subscribeEvents((ev) => {
      if (ev.type !== 'TRIGGER') return;
      const startedId = useIncidentStore.getState().startCountdown(buildIncidentContext('crash'));
      if (startedId) {
        router.push('/sos/countdown' as never);
      }
    });
    return () => {
      stopNet();
      stopQueue();
      stopSession();
      stopCrash();
      stopLiveSharing();
      stopFamilyBeacon();
      stopConvoy();
      stopResolveRetries();
      unsubCrashTrigger();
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

  useEffect(() => {
    const onUrl = ({ url }: { url: string }) => {
      const { status, onboarded } = useSession.getState();
      if (status !== 'signedIn' || !onboarded) savePendingLink(url);
    };
    void Linking.getInitialURL().then((url) => {
      if (url) onUrl({ url });
    });
    const linkSub = Linking.addEventListener('url', onUrl);

    // Push notifications don't exist on web (the D5 accessibility build): calling these there threw at start-up
    // and left the whole web app blank. Native builds keep the listeners.
    if (Platform.OS === 'web') {
      return () => linkSub.remove();
    }
    const last = Notifications.getLastNotificationResponse();
    if (last) handleNotificationTap(last, (r) => router.push(r as never));

    const rxSub = Notifications.addNotificationReceivedListener((notification) => {
      const content = notification.request.content;
      const route = typeof content.data?.route === 'string' ? content.data.route : undefined;
      addInboxNotification({
        id: notification.request.identifier,
        title: content.title ?? '',
        body: content.body ?? '',
        route,
        createdAt: new Date().toISOString(),
      });
    });

    const tapSub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationTap(response, (r) => router.push(r as never));
    });

    return () => {
      linkSub.remove();
      rxSub.remove();
      tapSub.remove();
    };
  }, []);

  return (
    <ThemeRoot>
      <StatusBar style={name === 'sun' ? 'dark' : 'light'} />
      <DevGesture>
        <GlassLayer>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />
        </GlassLayer>
      </DevGesture>
      <AuthGate />
      <RideLocationBridge />
      <SimBadge />
      <SimConvoy />
      <DevCrashOverlay />
      {!splashDone && <AnimatedSplash onReady={hideNativeSplash} onFinish={finishSplash} />}
    </ThemeRoot>
  );
}

/** Applies the route guard whenever the session or the current route changes; covers the app until auth is known. */
function AuthGate() {
  const status = useSession((s) => s.status);
  const userId = useSession((s) => s.userId);
  const onboarded = useSession((s) => s.onboarded);
  const segments = useSegments();
  const { colors: c } = useTheme();
  const target = guardRedirect({ status, onboarded }, segments, process.env.EXPO_PUBLIC_APP_ENV !== 'prod');

  useEffect(() => {
    if (target) {
      router.replace(target);
      return;
    }
    if (status === 'signedIn' && onboarded) {
      const pending = consumePendingLink();
      if (pending) router.push(pending as never);
    }
  }, [target, status, onboarded]);

  useEffect(() => {
    if (status === 'signedIn' && onboarded && userId) {
      void registerPushTokenForUser(userId);
    }
  }, [status, onboarded, userId]);

  if (status !== 'loading') return null;
  return <View testID="auth-loading" style={[StyleSheet.absoluteFill, { backgroundColor: c.bg }]} />;
}
