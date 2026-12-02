/** Home tab (F1.6 + F1.3): header with SOS pill + notifications bell, "Finish setup" card reading permissions + contacts, and ride quick-start. */
import { useMemo, useRef } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { registerPushTokenForUser } from '@/lib/notifications';
import { openAppSettings, requestPermission } from '@/lib/permissions';
import { useTheme } from '@/design/theme';
import { statusText } from '@/features/maintenance/status';
import { useOdometerSync } from '@/features/maintenance/useOdometerSync';
import { useMaintenanceWatch } from '@/features/maintenance/useMaintenanceWatch';
import { allDues } from '@/features/dues/store';
import { attentionItems } from '@/features/dues/summary';
import { listDocs } from '@/features/documents/documentsStore';
import { expiryOf } from '@/features/documents/expiry';
import { saveParkingHere } from '@/features/parking/saveParking';
import { AppText, Button, Card, StatusPill, useToast } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { useSetupSummary } from '@/features/onboarding/setupStatus';
import { Header } from '@/features/shell/Header';
import { TellFamilyCard } from '@/features/family/TellFamilyCard';
import { HomeFeed, openDiscover } from '@/features/social/HomeFeed';
import { atBottom, isEndSwipe, nearBottom } from '@/features/social/endSwipe';
import { useRideCards } from '@/features/social/useRideCards';
import { StopOfferBanner } from '@/features/safety/beacon/StopOfferBanner';
import { useStopOffer } from '@/features/safety/beacon/useStopOffer';

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');

export default function HomeTab() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const toast = useToast();
  useOdometerSync();
  const maint = useMaintenanceWatch();
  // F6.5: the paper closest to expiring (30 days or fewer, or already expired); read from the phone, so it works offline
  // F6.6: token tax running out and unpaid challans, from what the rider entered on this phone
  const dueItems = useMemo(() => attentionItems(allDues()), []);
  const urgentPaper = useMemo(() => {
    const due = listDocs().map((d) => ({ d, e: expiryOf(d.expiryDate) })).filter((x) => x.e.level === 'caution' || x.e.level === 'sos' || x.e.level === 'expired');
    return due.sort((a, b) => (a.e.daysLeft ?? 0) - (b.e.daysLeft ?? 0))[0] ?? null;
  }, []);
  const userId = useSession((s) => s.userId);
  const hasNumber = useSession((s) => !!(s.phone ?? s.contactPhone));
  const signedInOnboarded = useSession((s) => s.status === 'signedIn' && s.onboarded);
  const summary = useSetupSummary(userId);
  const stopOffer = useStopOffer(true);
  // F7.1: the feed of riders you follow is the last thing on Home; swiping up at its end opens Discover
  const feed = useRideCards('following', null, signedInOnboarded);
  const bottom = useRef(false);
  const swipe = useRef({ startedAtBottom: false, startY: 0 });

  async function enableNotifications() {
    const res = await requestPermission('notifications');
    await summary.refresh();
    if (res === 'granted' && userId) {
      await registerPushTokenForUser(userId);
      toast.show({ message: t('shell.notificationsOn'), tone: 'success' });
    } else if (res === 'denied') {
      await openAppSettings();
    }
  }

  async function enableLocation() {
    const res = await requestPermission('locationForeground');
    await summary.refresh();
    if (res === 'denied') {
      await openAppSettings();
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="home-screen">
      <Header title={t('tabs.home')} />
      <ScrollView
        contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
        scrollEventThrottle={100}
        onScroll={(e) => {
          const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
          const m = { offsetY: contentOffset.y, viewHeight: layoutMeasurement.height, contentHeight: contentSize.height };
          bottom.current = atBottom(m);
          if (nearBottom(m) && feed.hasMore && !feed.loading) void feed.loadMore();
        }}
        onTouchStart={(e) => { swipe.current = { startedAtBottom: bottom.current, startY: e.nativeEvent.pageY }; }}
        onTouchEnd={(e) => {
          if (isEndSwipe({ ...swipe.current, endY: e.nativeEvent.pageY, hasMore: feed.hasMore, loading: feed.loading })) openDiscover();
        }}
      >
        <StopOfferBanner visible={stopOffer.showOffer} onDismiss={stopOffer.dismiss} />
        {!summary.allReady ? (
          <Card variant="glow" testID="finish-setup-card">
            <View style={{ gap: space[3] }}>
              <AppText variant="h2" accessibilityRole="header">
                {t('shell.finishSetupTitle')}
              </AppText>
              <AppText variant="body" tone="text2">
                {t('shell.finishSetupBody')}
              </AppText>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                <StatusPill
                  testID="setup-location-status"
                  tone={summary.locationGranted ? 'ok' : 'caution'}
                  icon={summary.locationGranted ? 'check' : 'alert'}
                  label={summary.locationGranted ? t('onboarding.ready.locationOk') : t('onboarding.ready.locationOff')}
                />
                <StatusPill
                  testID="setup-notifications-status"
                  tone={summary.notificationsGranted ? 'ok' : 'caution'}
                  icon={summary.notificationsGranted ? 'check' : 'alert'}
                  label={summary.notificationsGranted ? t('shell.notificationsOn') : t('shell.notificationsOff')}
                />
                <StatusPill
                  testID="setup-contact-status"
                  tone={summary.hasEmergencyContact ? 'ok' : 'caution'}
                  icon={summary.hasEmergencyContact ? 'check' : 'alert'}
                  label={summary.hasEmergencyContact ? t('onboarding.ready.contactOk') : t('onboarding.ready.noContactSub')}
                />
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                {!summary.locationGranted ? (
                  <Button
                    testID="enable-location-btn"
                    label={t('onboarding.ready.turnOnLocation')}
                    variant="secondary"
                    icon="location"
                    onPress={() => void enableLocation()}
                  />
                ) : null}
                {!summary.notificationsGranted ? (
                  <Button
                    testID="enable-notifications-btn"
                    label={t('shell.enableNotifications')}
                    variant="primary"
                    icon="bell"
                    onPress={() => void enableNotifications()}
                  />
                ) : null}
              </View>
            </View>
          </Card>
        ) : null}

        {signedInOnboarded && !hasNumber ? (
          <Card testID="add-number-card">
            <View style={{ gap: space[2] }}>
              <AppText variant="label" accessibilityRole="header">{t('shell.addNumberTitle')}</AppText>
              <AppText variant="body" tone="text2">{t('shell.addNumberBody')}</AppText>
              <View style={{ flexDirection: 'row' }}>
                <Button testID="add-number-btn" label={t('shell.addNumber')} variant="secondary" onPress={() => router.push('/you/profile')} />
              </View>
            </View>
          </Card>
        ) : null}

        {dueItems.length > 0 ? (
          <Card variant="glow" testID="dues-card" style={{ gap: space[2] }}>
            {dueItems.slice(0, 3).map((i) => (
              <AppText key={`${i.kind}-${i.bikeId}`} variant="label" testID={`dues-item-${i.kind}`}>
                {i.kind === 'challan'
                  ? t('dues.home.challans', { bike: i.bikeLabel, count: i.count, total: i.totalPkr.toLocaleString() })
                  : i.expiry.level === 'expired'
                    ? t('dues.home.tokenExpired', { bike: i.bikeLabel })
                    : i.expiry.daysLeft === 0
                      ? t('dues.home.tokenToday', { bike: i.bikeLabel })
                      : t('dues.home.tokenExpiring', { bike: i.bikeLabel, count: i.expiry.daysLeft ?? 0 })}
              </AppText>
            ))}
            <Button testID="dues-open" label={t('dues.home.open')} variant="secondary" onPress={() => router.push({ pathname: '/garage/dues/[id]', params: { id: dueItems[0]!.bikeId } })} />
          </Card>
        ) : null}

        {urgentPaper ? (
          <Card variant="glow" testID="paper-expiring-card">
            <AppText variant="label">
              {urgentPaper.e.level === 'expired'
                ? t('documents.home.expired', { doc: t(`documents.types.${urgentPaper.d.type}`) })
                : urgentPaper.e.daysLeft === 0
                  ? t('documents.home.expiringToday', { doc: t(`documents.types.${urgentPaper.d.type}`) })
                  : t('documents.home.expiring', { doc: t(`documents.types.${urgentPaper.d.type}`), count: urgentPaper.e.daysLeft ?? 0 })}
            </AppText>
            <Button testID="paper-expiring-open" label={t('documents.home.open')} variant="secondary" onPress={() => router.push('/papers')} />
          </Card>
        ) : null}

        {maint.bikeId && maint.due.length > 0 ? (
          <Card testID="maintenance-due-card" style={{ gap: space[2] }}>
            <AppText variant="label">{t('maintenance.homeTitle')}</AppText>
            {maint.due.slice(0, 3).map((s) => {
              const text = statusText(s.due);
              return (
                <AppText key={s.type} variant="body" testID={`maintenance-due-${s.type}`}>
                  {`${t(`maintenance.types.${s.type}`)}: ${t(text.key, text.params)}`}
                </AppText>
              );
            })}
            <Button testID="maintenance-due-open" label={t('maintenance.homeMore')} variant="secondary" onPress={() => router.push({ pathname: '/garage/maintenance/[id]', params: { id: maint.bikeId! } })} />
          </Card>
        ) : null}

        <Card>
          <View style={{ alignItems: 'center', gap: space[3], paddingVertical: space[2] }}>
            <Image
              source={name === 'sun' ? emblemLight : emblemDark}
              accessibilityIgnoresInvertColors
              accessible={false}
              style={{ width: 96, height: 96 }}
            />
            <AppText variant="h2" align="center">
              {t('app.tagline')}
            </AppText>
            <Button
              testID="home-start-ride"
              label={t('tabs.startRide')}
              icon="bike"
              fullWidth
              onPress={() => router.push('/(tabs)/ride')}
            />
            <Button
              testID="home-make-visible"
              label={t('beacon.makeMeVisible')}
              variant="secondary"
              icon="alert"
              fullWidth
              onPress={() => router.push('/sos/beacon' as never)}
            />
            <Button
              testID="home-save-parking"
              label={t('parking.save')}
              variant="secondary"
              icon="location"
              fullWidth
              onPress={() => {
                const spot = saveParkingHere();
                if (!spot) return toast.show({ message: t('parking.noFix'), tone: 'error' });
                toast.show({ message: t('parking.savedAddMore'), tone: 'success', action: { label: t('parking.open'), onPress: () => router.push('/parking') } });
              }}
            />
            <Button testID="home-papers" label={t('documents.homeButton')} variant="secondary" icon="safe" fullWidth onPress={() => router.push('/papers')} />
            {maint.bikeId ? (
              <Button testID="home-ask-ai" label={t('ai.homeTile')} variant="ghost" icon="mechanic" fullWidth onPress={() => router.push({ pathname: '/ai/[id]', params: { id: maint.bikeId! } })} />
            ) : null}
            <Button testID="home-planner" label={t('planner.homeTile')} variant="secondary" icon="route" fullWidth onPress={() => router.push('/planner')} />
            <Button testID="home-family" label={t('family.homeTile')} variant="secondary" icon="live" fullWidth onPress={() => router.push('/family')} />
            <Button testID="home-find-bike" label={t('parking.open')} variant="ghost" icon="route" fullWidth onPress={() => router.push('/parking')} />
          </View>
        </Card>

        {APP_ENV !== 'prod' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] }}>
            <Button testID="open-gallery" label={t('gallery.open')} variant="ghost" icon="info" onPress={() => router.push('/dev/gallery')} />
            <Button testID="open-sim" label={t('dev.simulation')} variant="ghost" icon="route" onPress={() => router.push('/dev/menu')} />
          </View>
        ) : null}

        <TellFamilyCard />

        {signedInOnboarded ? <HomeFeed feed={feed} /> : null}
      </ScrollView>
    </SafeAreaView>
  );
}
