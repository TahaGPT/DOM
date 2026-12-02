/**
 * Home: rides from the riders you follow, newest first (F7.1). It loads more as you near the bottom. When the feed ends it says
 * so, and swiping up once more (or tapping the button, the same thing) opens Discover to find group rides.
 */
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, SectionHeader, Skeleton } from '@/design/components';
import { FeedCard } from './FeedCard';
import type { RideCards } from './useRideCards';

/** Opens Discover: the Rides tab, group rides, which is where it starts. */
export const openDiscover = () => router.navigate('/(tabs)/rides');

export function HomeFeed({ feed }: { feed: RideCards }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const { cards, loading, failed, hasMore, replace, refresh } = feed;
  const ended = !hasMore && !loading;

  return (
    <View style={{ gap: space[3] }} testID="home-feed">
      <SectionHeader title={t('social.feedTitle')} />
      <Button testID="home-people" label={t('social.peopleOpen')} icon="user" variant="secondary" fullWidth onPress={() => router.push('/people')} />
      {cards.map((c) => <FeedCard key={c.id} card={c} onChange={replace} />)}
      {loading && cards.length === 0 && <Skeleton height={160} />}
      {failed && (
        <Card testID="home-feed-failed" style={{ gap: space[2] }}>
          <AppText variant="label">{t('social.feedFailed')}</AppText>
          <Button label={t('social.tryAgain')} variant="secondary" size="md" onPress={refresh} />
        </Card>
      )}
      {ended && !failed && (
        <Card variant="raised" testID="home-feed-end" style={{ gap: space[2] }}>
          <AppText variant="label">{cards.length === 0 ? t('social.feedEmptyTitle') : t('social.feedEndTitle')}</AppText>
          <AppText variant="caption" tone="text2">{cards.length === 0 ? t('social.feedEmptyBody') : t('social.feedEndBody')}</AppText>
          <Button testID="home-feed-discover" label={t('social.discoverOpen')} icon="convoy" variant="primary" size="md" accessibilityHint={t('social.discoverHint')} onPress={openDiscover} />
        </Card>
      )}
    </View>
  );
}
