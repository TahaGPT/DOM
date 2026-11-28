/** Profile edit screen (F1.4): /you/profile */
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { ProfileEdit } from '@/features/profile/ProfileEdit';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="profile-screen">
      <Header title={t('profile.edit.title')} showBack />
      <ProfileEdit
        testID="profile-edit-form"
        onSaved={() => router.back()}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}

