/** Event share-code deep-link target (/r/:code → /event/by-code/:code, F1.6 → F4.2). */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function EventByCodeScreen() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const missing = !code || code === 'missing';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-by-code-screen">
      <Header title={t('event.byCodeTitle')} showBack />
      {missing ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon="alert"
            title={t('event.missingTitle')}
            body={t('event.missingBody')}
            actionLabel={t('event.goToRides')}
            onAction={() => router.replace('/(tabs)/rides')}
          />
        </View>
      ) : (
        <View style={{ flex: 1, padding: space[4], gap: space[4] }}>
          <Card variant="raised">
            <View style={{ gap: space[2] }}>
              <AppText variant="h2" testID="event-code-label">
                {t('event.codeLabel', { code })}
              </AppText>
              <AppText variant="body" tone="text2">
                {t('event.placeholderBody')}
              </AppText>
            </View>
          </Card>
          <Button
            testID="event-code-go-rides"
            label={t('event.goToRides')}
            variant="secondary"
            fullWidth
            onPress={() => router.replace('/(tabs)/rides')}
          />
        </View>
      )}
    </SafeAreaView>
  );
}

