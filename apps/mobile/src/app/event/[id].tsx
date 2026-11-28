/** Event deep-link target (F1.6 → full event detail & RSVP arrive in F4.2). */
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const missing = !id || id === 'missing' || id === 'private';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-screen">
      <Header title={t('event.title')} showBack />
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
              <AppText variant="h2" testID="event-id-label">
                {t('event.previewLabel', { id })}
              </AppText>
              <AppText variant="body" tone="text2">
                {t('event.placeholderBody')}
              </AppText>
            </View>
          </Card>
          <Button
            testID="event-go-rides"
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

