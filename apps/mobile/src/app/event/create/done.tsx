/** Closure after publishing (F4.1, S4 closure): "Your ride is live ✓" + share. */
import { Share, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Icon } from '@/design/components';
import { shareLink } from '@/features/events/api';

export default function Done() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const { id, code, title } = useLocalSearchParams<{ id: string; code: string; title: string }>();
  const share = () => void Share.share({ message: t('events.share.message', { title, code, link: shareLink(code ?? '') }) });
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg, padding: space[6], justifyContent: 'center', gap: space[4] }} testID="create-done">
      <View style={{ alignItems: 'center', gap: space[3] }}>
        <Icon name="check" size={56} color={c.okInk} />
        <AppText variant="h1" align="center" accessibilityRole="header">{t('events.create.liveTitle')}</AppText>
        <AppText variant="body" tone="text2" align="center">{t('events.create.liveBody', { code })}</AppText>
      </View>
      <Button testID="share-ride" label={t('events.share.button')} icon="convoy" size="lg" fullWidth onPress={share} />
      <Button testID="manage-ride" label={t('events.manage.open')} variant="secondary" fullWidth onPress={() => router.replace(`/event/manage/${id}`)} />
      <Button testID="back-to-rides" label={t('events.create.backToRides')} variant="ghost" fullWidth onPress={() => router.replace('/(tabs)/rides')} />
    </SafeAreaView>
  );
}
