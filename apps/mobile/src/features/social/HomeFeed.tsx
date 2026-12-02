/** Home: the newest rides from riders you follow (F7.1). Shows three; the People screen has the rest, search and suggestions. */
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, SectionHeader } from '@/design/components';
import { FeedCard } from './FeedCard';
import { useRideCards } from './useRideCards';

const SHOWN = 3;

export function HomeFeed() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const { cards, loading, failed, replace } = useRideCards('following', null);
  const shown = cards.slice(0, SHOWN);

  return (
    <View style={{ gap: space[3] }} testID="home-feed">
      <SectionHeader title={t('social.feedTitle')} />
      {shown.map((c) => <FeedCard key={c.id} card={c} onChange={replace} />)}
      {shown.length === 0 && !loading && (
        <Card testID="home-feed-empty" style={{ gap: space[2] }}>
          <AppText variant="label">{failed ? t('social.feedFailed') : t('social.feedEmptyTitle')}</AppText>
          {!failed && <AppText variant="caption" tone="text2">{t('social.feedEmptyBody')}</AppText>}
        </Card>
      )}
      <Button testID="home-people" label={t('social.peopleOpen')} icon="user" variant="secondary" fullWidth onPress={() => router.push('/people')} />
    </View>
  );
}
