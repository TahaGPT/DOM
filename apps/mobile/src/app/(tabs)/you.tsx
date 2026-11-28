/** You tab (F1.6): rider summary + navigation to Settings and Notifications (Profile/Garage arrive in F1.4). */
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Card, Divider, Icon, ListItem } from '@/design/components';
import { maskE164 } from '@/features/auth/phone';
import { useSession } from '@/features/auth/session';
import { Header } from '@/features/shell/Header';

export default function YouTab() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const phone = useSession((s) => s.phone);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="you-screen">
      <Header title={t('tabs.you')} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <Card>
          <View style={{ gap: space[2] }}>
            <AppText variant="h2">{t('shell.youTitle')}</AppText>
            <AppText variant="body" tone="text2" testID="signed-in-as">
              {phone ? t('home.signedInAs', { phone: maskE164(phone) }) : t('home.signedInOther')}
            </AppText>
            <AppText variant="caption" tone="text3">
              {t('shell.youBody')}
            </AppText>
          </View>
        </Card>

        <Card>
          <ListItem
            testID="open-notifications"
            title={t('notifications.title')}
            left={<Icon name="bell" size={20} color={c.text2} />}
            onPress={() => router.push('/notifications')}
          />
          <Divider />
          <ListItem
            testID="open-settings"
            title={t('shell.settings')}
            left={<Icon name="settings" size={20} color={c.text2} />}
            onPress={() => router.push('/settings')}
          />
        </Card>

        {APP_ENV !== 'prod' ? (
          <Card>
            <ListItem
              testID="you-open-gallery"
              title={t('gallery.open')}
              left={<Icon name="info" size={20} color={c.text2} />}
              onPress={() => router.push('/dev/gallery')}
            />
            <Divider />
            <ListItem
              testID="you-open-sim"
              title={t('dev.simulation')}
              left={<Icon name="route" size={20} color={c.text2} />}
              onPress={() => router.push('/dev/menu')}
            />
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

