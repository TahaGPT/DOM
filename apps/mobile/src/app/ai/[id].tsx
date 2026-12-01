import { View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { useBikes } from '@/features/garage/useBikes';
import { ChatScreen } from '@/features/ai/ChatScreen';

export default function AiScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const { colors: c } = useTheme();
  const { bikes } = useBikes();
  const bike = bikes.find((b) => b.id === id);
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="ai-screen">
      <Header title={t('ai.title')} showBack />
      {bike ? (
        <ChatScreen bike={bike} locale={i18n.language === 'ur' ? 'ur' : 'en'} />
      ) : (
        <View style={{ padding: 16 }}>
          <AppText variant="body" tone="text2">{t('garage.bikeNotFound')}</AppText>
        </View>
      )}
    </SafeAreaView>
  );
}
