/** Profile edit screen (F1.4): /you/profile */
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { ProfileEdit } from '@/features/profile/ProfileEdit';
import { GlassScreen } from '@/design/glass';

export default function ProfileScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="profile-screen">
      <Header title={t('profile.edit.title')} showBack />
      <ProfileEdit
        testID="profile-edit-form"
        onSaved={() => router.back()}
        onCancel={() => router.back()}
      />
    </GlassScreen>
  );
}

