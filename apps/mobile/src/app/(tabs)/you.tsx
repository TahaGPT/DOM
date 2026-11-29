/** You tab (F1.4): profile header, garage entry, notifications, settings. */
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Avatar, Card, Divider, Icon, ListItem, SectionHeader } from '@/design/components';
import { maskE164 } from '@/features/auth/phone';
import { useSession } from '@/features/auth/session';
import { Header } from '@/features/shell/Header';
import { useActiveBike } from '@/features/garage/useActiveBike';

export default function YouTab() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const phone = useSession((s) => s.phone);
  const activeBike = useActiveBike();

  // Best-effort display name from session (profile fetch happens in ProfileEdit)
  const displayName = phone ? maskE164(phone) : t('profile.anonymous');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="you-screen">
      <Header title={t('tabs.you')} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>

        {/* Profile header card */}
        <Card
          variant="glow"
          onPress={() => router.push('/you/profile')}
          accessibilityLabel={`${displayName}, ${t('profile.edit.editProfile')}`}
          testID="you-profile-card"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Avatar name={displayName} size={56} />
            <View style={{ flex: 1, gap: space[1] }}>
              <AppText variant="h2" testID="you-name">{displayName}</AppText>
              {activeBike ? (
                <AppText variant="caption" tone="text2" testID="you-active-bike">
                  {activeBike.nickname ?? `${activeBike.make} ${activeBike.model} · ${activeBike.year}`}
                </AppText>
              ) : (
                <AppText variant="caption" tone="text3">{t('garage.noBike')}</AppText>
              )}
              <AppText variant="caption" tone="brandInk">{t('profile.edit.editProfile')}</AppText>
            </View>
            <Icon name="chevron" size={20} color={c.text3} />
          </View>
        </Card>

        {/* Garage & Emergency contacts */}
        <SectionHeader title={t('shell.accountSection')} />
        <Card variant="raised">
          <ListItem
            testID="you-open-garage"
            title={t('garage.title')}
            subtitle={activeBike
              ? t('garage.activeBikeSub', { make: activeBike.make, model: activeBike.model })
              : t('garage.emptyShort')}
            left={<Icon name="route" size={20} color={c.text2} />}
            onPress={() => router.push('/garage')}
          />
          <Divider />
          <ListItem
            testID="you-open-contacts"
            title={t('contacts.title')}
            subtitle={t('contacts.youSub')}
            left={<Icon name="convoy" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/contacts')}
          />
          <Divider />
          <ListItem
            testID="you-open-safety"
            title={t('sos.safety.title')}
            subtitle={t('sos.safety.subtitle')}
            left={<Icon name="safe" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/safety')}
          />
        </Card>

        {/* Notifications + Settings */}
        <SectionHeader title={t('shell.settings')} />
        <Card variant="raised">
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
