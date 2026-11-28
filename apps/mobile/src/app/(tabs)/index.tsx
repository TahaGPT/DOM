/** Home tab (F1.6): header with SOS pill + notifications bell, "Finish setup" card, and ride quick-start. */
import { useEffect, useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { registerPushTokenForUser } from '@/lib/notifications';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, StatusPill, useToast } from '@/design/components';
import { useSession } from '@/features/auth/session';
import { Header } from '@/features/shell/Header';

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');

export default function HomeTab() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const toast = useToast();
  const userId = useSession((s) => s.userId);
  const [notifGranted, setNotifGranted] = useState<boolean | null>(null);

  useEffect(() => {
    void Notifications.getPermissionsAsync()
      .then((res) => setNotifGranted(res.granted))
      .catch(() => setNotifGranted(false));
  }, []);

  async function enableNotifications() {
    const res = await Notifications.requestPermissionsAsync();
    setNotifGranted(res.granted);
    if (res.granted && userId) {
      await registerPushTokenForUser(userId);
      toast.show({ message: t('shell.notificationsOn'), tone: 'success' });
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="home-screen">
      <Header title={t('tabs.home')} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <Card variant="glow" testID="finish-setup-card">
          <View style={{ gap: space[3] }}>
            <AppText variant="h2" accessibilityRole="header">
              {t('shell.finishSetupTitle')}
            </AppText>
            <AppText variant="body" tone="text2">
              {t('shell.finishSetupBody')}
            </AppText>
            <StatusPill
              testID="setup-notifications-status"
              tone={notifGranted ? 'ok' : 'caution'}
              icon={notifGranted ? 'check' : 'alert'}
              label={notifGranted ? t('shell.notificationsOn') : t('shell.notificationsOff')}
            />
            {!notifGranted ? (
              <Button
                testID="enable-notifications-btn"
                label={t('shell.enableNotifications')}
                variant="primary"
                icon="bell"
                onPress={() => void enableNotifications()}
              />
            ) : null}
          </View>
        </Card>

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

