/** Home tab (F1.6 + F1.3): header with SOS pill + notifications bell, "Finish setup" card reading permissions + contacts, and ride quick-start. */
import { Image, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { registerPushTokenForUser } from '@/lib/notifications';
import { openAppSettings, requestPermission } from '@/lib/permissions';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, SectionHeader, StatusPill, useToast } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { useSetupSummary } from '@/features/onboarding/setupStatus';
import { Header } from '@/features/shell/Header';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { StopOfferBanner } from '@/features/safety/beacon/StopOfferBanner';
import { useStopOffer } from '@/features/safety/beacon/useStopOffer';

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');

export default function HomeTab() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const toast = useToast();
  const userId = useSession((s) => s.userId);
  const summary = useSetupSummary(userId);
  const activeBike = useActiveBike();
  const stopOffer = useStopOffer(true);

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
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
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

        <Card variant="glow" testID="home-ride-hero">
          <View style={{ gap: space[4] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <View style={{ flex: 1, gap: space[2] }}>
                <AppText variant="caption" tone="brandInk">
                  {t('tabs.startRide')}
                </AppText>
                <AppText variant="h1">
                  {t('app.tagline')}
                </AppText>
              </View>
              <Image
                source={name === 'sun' ? emblemLight : emblemDark}
                accessibilityIgnoresInvertColors
                accessible={false}
                style={{ width: 76, height: 76 }}
              />
            </View>
            <AppText variant="body" tone="text2">
              {t('welcome.body')}
            </AppText>
            <Button
              testID="home-start-ride"
              label={t('tabs.startRide')}
              size="lg"
              icon="bike"
              fullWidth
              onPress={() => router.push('/(tabs)/ride')}
            />
            <Button
              testID="home-make-visible"
              label={t('beacon.makeMeVisible')}
              variant="secondary"
              size="lg"
              icon="alert"
              fullWidth
              onPress={() => router.push('/sos/beacon' as never)}
            />
          </View>
        </Card>

        <SectionHeader title={t('garage.title')} />
        <Card
          variant="raised"
          testID="home-garage-card"
          onPress={() => router.push('/garage')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: space[3],
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.brandTint,
              }}
            >
              <Icon name="bike" size={22} color={c.brandInk} />
            </View>
            <View style={{ flex: 1, gap: space[1] }}>
              <AppText variant="label">
                {activeBike?.nickname || t('garage.title')}
              </AppText>
              <AppText variant="caption" tone="text2">
                {activeBike
                  ? t('garage.activeBikeSub', { make: activeBike.make, model: activeBike.model })
                  : t('garage.emptyShort')}
              </AppText>
            </View>
            <Icon name="chevron" size={20} color={c.text3} />
          </View>
        </Card>

        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <Card
            variant="raised"
            style={{ flex: 1 }}
            accessibilityLabel={t('tabs.rides')}
            onPress={() => router.push('/(tabs)/rides')}
          >
            <View style={{ alignItems: 'center', gap: space[2], paddingVertical: space[2] }}>
              <Icon name="convoy" size={24} color={c.brandInk} />
              <AppText variant="label" align="center">
                {t('tabs.rides')}
              </AppText>
            </View>
          </Card>
          <Card
            variant="raised"
            style={{ flex: 1 }}
            accessibilityLabel={t('tabs.nearby')}
            onPress={() => router.push('/(tabs)/nearby')}
          >
            <View style={{ alignItems: 'center', gap: space[2], paddingVertical: space[2] }}>
              <Icon name="location" size={24} color={c.brandInk} />
              <AppText variant="label" align="center">
                {t('tabs.nearby')}
              </AppText>
            </View>
          </Card>
        </View>

        {APP_ENV !== 'prod' ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] }}>
            <Button testID="open-gallery" label={t('gallery.open')} variant="ghost" icon="info" onPress={() => router.push('/dev/gallery')} />
            <Button testID="open-sim" label={t('dev.simulation')} variant="ghost" icon="route" onPress={() => router.push('/dev/menu')} />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
