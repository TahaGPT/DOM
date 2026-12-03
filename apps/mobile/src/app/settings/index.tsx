/** Settings (F1.6): theme toggle, Sign out, Delete account (moved from Home placeholder), and dev links. */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Dialog, Divider, Icon, ListItem, SectionHeader, SwitchRow, ThemeToggle, useToast } from '@/design/components';
import { deleteAccount, signOut } from '@/features/auth/authApi';
import { maskE164 } from '@/features/auth/phone';
import { useSession } from '@/features/auth/session';
import { Header } from '@/features/shell/Header';
import { GlassScreen, useGlassPref } from '@/design/glass';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const glassOn = useGlassPref((g) => g.enabled);
  const setGlass = useGlassPref((g) => g.set);
  const phone = useSession((s) => s.phone);
  const email = useSession((s) => s.email);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="settings-screen">
      <Header title={t('shell.settings')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}>
        <SectionHeader title={t('shell.appearanceSection')} />
        <Card style={{ gap: space[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: space[1] }}>
            <AppText variant="body">{t('theme.label')}</AppText>
            <ThemeToggle />
          </View>
          <Divider />
          <SwitchRow testID="settings-glass" label={t('glass.label')} description={t('glass.help')} value={glassOn} onChange={setGlass} />
          <Divider />
          <ListItem
            testID="settings-open-gestures"
            title={t('gestures.settings.title')}
            left={<Icon name="route" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/gestures')}
          />
          <Divider />
          <ListItem
            testID="settings-open-voice"
            title={t('voice.settings.title')}
            left={<Icon name="live" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/voice')}
          />
        </Card>

        <SectionHeader title={t('sos.safety.title')} />
        <Card>
          <ListItem
            testID="settings-open-contacts"
            title={t('contacts.title')}
            left={<Icon name="convoy" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/contacts')}
          />
          <Divider />
          <ListItem
            testID="settings-open-safety"
            title={t('sos.safety.title')}
            left={<Icon name="safe" size={20} color={c.sosInk} />}
            onPress={() => router.push('/settings/safety')}
          />
          <Divider />
          <ListItem
            testID="settings-open-rescue-tag"
            title={t('rescueTag.title')}
            left={<Icon name="alert" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/rescue-tag')}
          />
        </Card>

        <SectionHeader title={t('shell.accountSection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            <AppText variant="body" tone="text2" testID="settings-signed-in-as">
              {phone ? t('home.signedInAs', { phone: maskE164(phone) }) : email ? t('home.signedInAs', { phone: email }) : t('home.signedInOther')}
            </AppText>
            <Button
              testID="sign-out"
              label={t('home.signOut')}
              variant="secondary"
              fullWidth
              onPress={async () => {
                await signOut();
                toast.show({ message: t('home.signedOut'), tone: 'success' });
              }}
            />
            <Button
              testID="delete-account"
              label={t('home.delete')}
              variant="ghost"
              fullWidth
              loading={deleting}
              onPress={() => setConfirming(true)}
            />
          </View>
        </Card>

        {APP_ENV !== 'prod' ? (
          <>
            <SectionHeader title={t('shell.developerSection')} />
            <Card>
              <ListItem testID="settings-gallery" title={t('gallery.open')} left={<Icon name="info" size={20} color={c.text2} />} onPress={() => router.push('/dev/gallery')} />
              <Divider />
              <ListItem testID="settings-sim" title={t('dev.simulation')} left={<Icon name="route" size={20} color={c.text2} />} onPress={() => router.push('/dev/menu')} />
            </Card>
          </>
        ) : null}
      </ScrollView>

      <Dialog
        testID="delete-dialog"
        visible={confirming}
        destructive
        title={t('home.deleteTitle')}
        body={t('home.deleteBody')}
        confirmLabel={t('home.deleteConfirm')}
        cancelLabel={t('home.cancel')}
        onCancel={() => setConfirming(false)}
        onConfirm={async () => {
          setConfirming(false);
          setDeleting(true);
          try {
            await deleteAccount();
            toast.show({ message: t('home.deleted'), tone: 'success' });
          } catch {
            toast.show({ message: t('home.deleteFailed'), tone: 'error' });
          } finally {
            setDeleting(false);
          }
        }}
      />
    </GlassScreen>
  );
}

