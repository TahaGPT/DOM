/** Placeholder Welcome screen (F1.1) — replaced by the onboarding welcome carousel in F1.3. */
import { Image, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';

const emblem = require('../../../../assets/brand/emblem-1024.png');

export default function Welcome() {
  const { t } = useTranslation();
  return (
    <SafeAreaView className="flex-1 bg-bg" testID="welcome-screen">
      <View className="flex-1 items-center justify-center px-6">
        <Image source={emblem} accessibilityIgnoresInvertColors accessible={false} style={{ width: 200, height: 200 }} />
        <Text accessibilityRole="header" className="mt-8 text-center text-h1 text-text1">
          {t('welcome.title')}
        </Text>
        <Text className="mt-3 text-center text-body text-text2">{t('welcome.body')}</Text>
      </View>
      {APP_ENV !== 'prod' && (
        <Text className="pb-4 text-center text-caption text-text3" testID="env-label">
          {t('welcome.environment', { env: APP_ENV })}
        </Text>
      )}
    </SafeAreaView>
  );
}
