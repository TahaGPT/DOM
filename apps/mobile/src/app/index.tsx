/** Placeholder Welcome screen (F1.1) — replaced by the onboarding welcome carousel in F1.3. */
import { Image, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Button, ThemeToggle } from '@/design/components';

const emblemDark = require('../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../assets/brand/emblem-on-light-1024.png');

export default function Welcome() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="welcome-screen">
      <View style={{ alignItems: 'flex-end', paddingHorizontal: space[4], paddingTop: space[2] }}>
        <ThemeToggle />
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6], gap: space[3] }}>
        <Image
          source={name === 'sun' ? emblemLight : emblemDark}
          accessibilityIgnoresInvertColors
          accessible={false}
          style={{ width: 200, height: 200, marginBottom: space[5] }}
        />
        <AppText variant="h1" align="center" accessibilityRole="header">
          {t('welcome.title')}
        </AppText>
        <AppText variant="body" tone="text2" align="center">
          {t('welcome.body')}
        </AppText>
      </View>
      {APP_ENV !== 'prod' && (
        <View style={{ alignItems: 'center', gap: space[3], paddingBottom: space[4] }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] }}>
            <Button testID="open-gallery" label={t('gallery.open')} variant="secondary" icon="info" onPress={() => router.push('/dev/gallery')} />
            <Button testID="open-sim" label={t('dev.simulation')} variant="secondary" icon="route" onPress={() => router.push('/dev/menu')} />
          </View>
          <AppText variant="caption" tone="text3" testID="env-label">
            {t('welcome.environment', { env: APP_ENV })}
          </AppText>
        </View>
      )}
    </SafeAreaView>
  );
}
