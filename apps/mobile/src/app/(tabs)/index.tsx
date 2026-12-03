/** Home tab (F1.6 + F1.3): header with SOS pill + notifications bell, "Finish setup" card reading permissions + contacts, and ride quick-start. */
import { useMemo, useRef } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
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
import { AppText, Button, Card, Icon, PressableX, StatusPill, useToast, type IconName } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { useSetupSummary } from '@/features/onboarding/setupStatus';
import { Header } from '@/features/shell/Header';
import { TellFamilyCard } from '@/features/family/TellFamilyCard';
import { HomeFeed, openDiscover } from '@/features/social/HomeFeed';
import { atBottom, isEndSwipe, nearBottom } from '@/features/social/endSwipe';
import { useRideCards } from '@/features/social/useRideCards';
import { StopOfferBanner } from '@/features/safety/beacon/StopOfferBanner';
import { useStopOffer } from '@/features/safety/beacon/useStopOffer';
import { GlassScreen } from '@/design/glass';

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
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="home-screen">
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
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[3] }}>
              <AppText variant="label" accessibilityRole="header" style={styles.flex}>
                {t('shell.addNumberTitle')}
              </AppText>
              <Button testID="add-number-btn" label={t('shell.addNumber')} variant="secondary" pill onPress={() => router.push('/you/profile')} />
            </View>
          </Card>
        ) : null}

        {dueItems.length > 0 ? (
          <Card variant="glow" testID="dues-card" style={{ gap: space[2] }}>
            <View style={styles.alertRow}>
              <Icon name="alert" size={20} color={c.cautionInk} />
              <View style={styles.flex}>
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
              </View>
            </View>
            <Button testID="dues-open" label={t('dues.home.open')} variant="secondary" pill onPress={() => router.push({ pathname: '/garage/dues/[id]', params: { id: dueItems[0]!.bikeId } })} />
          </Card>
        ) : null}

        {urgentPaper ? (
          <Card variant="glow" testID="paper-expiring-card" style={{ gap: space[2] }}>
            <View style={styles.alertRow}>
              <Icon name="safe" size={20} color={c.cautionInk} />
              <AppText variant="label" style={styles.flex}>
                {urgentPaper.e.level === 'expired'
                  ? t('documents.home.expired', { doc: t(`documents.types.${urgentPaper.d.type}`) })
                  : urgentPaper.e.daysLeft === 0
                    ? t('documents.home.expiringToday', { doc: t(`documents.types.${urgentPaper.d.type}`) })
                    : t('documents.home.expiring', { doc: t(`documents.types.${urgentPaper.d.type}`), count: urgentPaper.e.daysLeft ?? 0 })}
              </AppText>
            </View>
            <Button testID="paper-expiring-open" label={t('documents.home.open')} variant="secondary" pill onPress={() => router.push('/papers')} />
          </Card>
        ) : null}

        {maint.bikeId && maint.due.length > 0 ? (
          <Card testID="maintenance-due-card" style={{ gap: space[2] }}>
            <View style={styles.alertRow}>
              <Icon name="mechanic" size={20} color={c.brandInk} />
              <AppText variant="label" style={styles.flex}>{t('maintenance.homeTitle')}</AppText>
            </View>
            {maint.due.slice(0, 3).map((s) => {
              const text = statusText(s.due);
              return (
                <AppText key={s.type} variant="body" tone="text2" testID={`maintenance-due-${s.type}`}>
                  {`${t(`maintenance.types.${s.type}`)}: ${t(text.key, text.params)}`}
                </AppText>
              );
            })}
            <Button testID="maintenance-due-open" label={t('maintenance.homeMore')} variant="secondary" pill onPress={() => router.push({ pathname: '/garage/maintenance/[id]', params: { id: maint.bikeId! } })} />
          </Card>
        ) : null}

        {/* Strava-clean Ride Launch Hero */}
        <Card variant="raised" ambient style={{ gap: space[3] }}>
          <View style={styles.heroRow}>
            <Image
              source={name === 'sun' ? emblemLight : emblemDark}
              accessibilityIgnoresInvertColors
              accessible={false}
              style={styles.heroEmblem}
            />
            <View style={styles.flex}>
              <AppText variant="h2">{t('app.name')}</AppText>
            </View>
          </View>
          <Button
            testID="home-start-ride"
            label={t('tabs.startRide')}
            icon="bike"
            size="lg"
            pill
            fullWidth
            onPress={() => router.push('/(tabs)/ride')}
          />
        </Card>

        {/* Horizontal peeking Quick-Tools strip (Gestalt Closure: next tile peeks at right edge) */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: space[2], paddingEnd: space[8] }}
        >
          <QuickToolTile testID="home-planner" icon="route" label={t('planner.homeTile')} onPress={() => router.push('/planner')} />
          <QuickToolTile
            testID="home-save-parking"
            icon="location"
            label={t('parking.save')}
            onPress={() => {
              const spot = saveParkingHere();
              if (!spot) return toast.show({ message: t('parking.noFix'), tone: 'error' });
              toast.show({ message: t('parking.savedAddMore'), tone: 'success', action: { label: t('parking.open'), onPress: () => router.push('/parking') } });
            }}
          />
          <QuickToolTile testID="home-find-bike" icon="route" label={t('parking.open')} onPress={() => router.push('/parking')} />
          <QuickToolTile testID="home-papers" icon="safe" label={t('documents.homeButton')} onPress={() => router.push('/papers')} />
          <QuickToolTile testID="home-family" icon="live" label={t('family.homeTile')} onPress={() => router.push('/family')} />
          <QuickToolTile testID="home-make-visible" icon="alert" label={t('beacon.makeMeVisible')} tone="caution" onPress={() => router.push('/sos/beacon' as never)} />
          {maint.bikeId ? (
            <QuickToolTile testID="home-ask-ai" icon="mechanic" label={t('ai.homeTile')} onPress={() => router.push({ pathname: '/ai/[id]', params: { id: maint.bikeId! } })} />
          ) : null}
        </ScrollView>

        {APP_ENV !== 'prod' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] }}>
            <Button testID="open-gallery" label={t('gallery.open')} variant="ghost" icon="info" onPress={() => router.push('/dev/gallery')} />
            <Button testID="open-sim" label={t('dev.simulation')} variant="ghost" icon="route" onPress={() => router.push('/dev/menu')} />
          </View>
        ) : null}

        <TellFamilyCard />

        {signedInOnboarded ? <HomeFeed feed={feed} /> : null}
      </ScrollView>
    </GlassScreen>
  );
}

function QuickToolTile({ testID, icon, label, tone = 'brand', onPress }: { testID: string; icon: IconName; label: string; tone?: 'brand' | 'caution'; onPress: () => void }) {
  const { colors: c, radius, space } = useTheme();
  return (
    <PressableX
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [
        styles.toolTile,
        {
          borderRadius: radius.md,
          backgroundColor: pressed ? c.surface3 : c.surface,
          borderColor: c.borderStrong,
          padding: space[3],
          gap: space[2],
          transform: [{ scale: pressed ? 0.97 : 1 }],
        },
      ]}
    >
      <View style={[styles.toolIconWrap, { backgroundColor: c.surface2, borderRadius: radius.pill }]}>
        <Icon name={icon} size={20} color={tone === 'caution' ? c.cautionInk : c.brandInk} />
      </View>
      <AppText variant="caption" tone="text1" numberOfLines={2}>
        {label}
      </AppText>
    </PressableX>
  );
}

const styles = StyleSheet.create({
  alertRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  flex: { flex: 1 },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroEmblem: { width: 48, height: 48 },
  toolTile: { width: 118, minHeight: 88, borderWidth: 1, justifyContent: 'space-between' },
  toolIconWrap: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
});
