/** Onboarding placeholder (F1.2 → replaced by the real flow in F1.3). Exists so the route guard has a destination. */
import { useState } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button } from '@/design/components';
import { signOut } from '@/features/auth/authApi';
import { markOnboarded } from '@/features/auth/session';

export default function Setup() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-screen">
      <View style={{ flex: 1, justifyContent: 'center', padding: space[6], gap: space[3] }}>
        <AppText variant="h1" accessibilityRole="header">
          {t('setup.title')}
        </AppText>
        <AppText variant="body" tone="text2">
          {t('setup.body')}
        </AppText>
        {error ? (
          <AppText variant="caption" tone="text1" accessibilityRole="alert">
            {error}
          </AppText>
        ) : null}
      </View>
      <View style={{ padding: space[6], gap: space[3] }}>
        <Button
          testID="setup-continue"
          label={t('setup.continue')}
          size="lg"
          fullWidth
          loading={saving}
          onPress={async () => {
            setSaving(true);
            setError(null);
            try {
              await markOnboarded();
            } catch {
              setError(t('setup.failed'));
            } finally {
              setSaving(false);
            }
          }}
        />
        <Button testID="setup-sign-out" label={t('home.signOut')} variant="ghost" fullWidth onPress={() => void signOut()} />
      </View>
    </SafeAreaView>
  );
}
