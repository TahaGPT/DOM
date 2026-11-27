/**
 * Home placeholder (F1.2): shown once signed in and onboarded. The real Home dashboard and tab bar arrive with the
 * navigation shell (F1.6); Sign out and Delete account move to Settings then.
 */
import { useState } from 'react';
import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Button, Dialog, ThemeToggle, useToast } from '@/design/components';
import { deleteAccount, signOut } from '@/features/auth/authApi';
import { maskE164 } from '@/features/auth/phone';
import { useSession } from '@/features/auth/session';

const emblemDark = require('../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../assets/brand/emblem-on-light-1024.png');

export default function Home() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const toast = useToast();
  const phone = useSession((s) => s.phone);
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="home-screen">
      <View style={{ alignItems: 'flex-end', paddingHorizontal: space[4], paddingTop: space[2] }}>
        <ThemeToggle />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6], gap: space[3] }}>
        <Image source={name === 'sun' ? emblemLight : emblemDark} accessibilityIgnoresInvertColors accessible={false} style={{ width: 140, height: 140, marginBottom: space[4] }} />
        <AppText variant="h1" align="center" accessibilityRole="header">
          {t('home.title')}
        </AppText>
        <AppText variant="body" tone="text2" align="center" testID="signed-in-as">
          {phone ? t('home.signedInAs', { phone: maskE164(phone) }) : t('home.signedInOther')}
        </AppText>
      </View>
      <View style={{ paddingHorizontal: space[6], paddingBottom: space[4], gap: space[3] }}>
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
        <Button testID="delete-account" label={t('home.delete')} variant="ghost" fullWidth loading={deleting} onPress={() => setConfirming(true)} />
        {APP_ENV !== 'prod' && (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] }}>
            <Button testID="open-gallery" label={t('gallery.open')} variant="ghost" icon="info" onPress={() => router.push('/dev/gallery')} />
            <Button testID="open-sim" label={t('dev.simulation')} variant="ghost" icon="route" onPress={() => router.push('/dev/menu')} />
          </View>
        )}
      </View>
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
    </SafeAreaView>
  );
}
