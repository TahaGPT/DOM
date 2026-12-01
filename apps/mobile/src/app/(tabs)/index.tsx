/** Home tab (F1.6 + F1.3): header with SOS pill + notifications bell, "Finish setup" card reading permissions + contacts, and ride quick-start. */
import { Image, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { registerPushTokenForUser } from '@/lib/notifications';
import { openAppSettings, requestPermission } from '@/lib/permissions';
import { useTheme } from '@/design/theme';
import { saveParkingHere } from '@/features/parking/saveParking';
import { AppText, Button, Card, StatusPill, useToast } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { useSetupSummary } from '@/features/onboarding/setupStatus';
import { Header } from '@/features/shell/Header';
import { StopOfferBanner } from '@/features/safety/beacon/StopOfferBanner';
import { useStopOffer } from '@/features/safety/beacon/useStopOffer';

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');

export default function HomeTab() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const toast = useToast();
  const userId = useSession((s) => s.userId);
  const hasNumber = useSession((s) => !!(s.phone ?? s.contactPhone));
  const signedInOnboarded = useSession((s) => s.status === 'signedIn' && s.onboarded);
  const summary = useSetupSummary(userId);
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
            <Button testID="home-find-bike" label={t('parking.open')} variant="ghost" icon="route" fullWidth onPress={() => router.push('/parking')} />
          </View>
        </Card>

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
