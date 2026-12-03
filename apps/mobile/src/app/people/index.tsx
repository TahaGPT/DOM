/** People (F7.1): find riders, riders from your group rides, your feed, and what happened on your side (new followers, Revs). */
import { Fragment, useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Avatar, Button, Card, Divider, EmptyState, ListItem, PressableX, SectionHeader, TextField } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { FeedCard, useAgoText } from '@/features/social/FeedCard';
import { FollowButton } from '@/features/social/FollowButton';
import { findRiders, socialActivity, suggestedRiders } from '@/features/social/api';
import { useRideCards } from '@/features/social/useRideCards';
import type { RiderSummary, SocialEvent } from '@/features/social/types';
import { GlassScreen } from '@/design/glass';

export default function PeopleScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const ago = useAgoText();
  const { cards, loading, failed, hasMore, loadMore, refresh, replace } = useRideCards('following', null);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ q: string; list: RiderSummary[] } | null>(null);
  const [failedQ, setFailedQ] = useState('');
  const [suggested, setSuggested] = useState<RiderSummary[]>([]);
  const [events, setEvents] = useState<SocialEvent[]>([]);

  useEffect(() => {
    void suggestedRiders().then(setSuggested).catch(() => {});
    void socialActivity().then(setEvents).catch(() => {});
  }, []);

  // search as you type, after a short pause. What is shown is tied to the text it answers, so an older answer never shows
  // against newer text, and clearing the box needs no state change.
  const q = query.trim();
  const active = q.length >= 2;
  const found = active && result?.q === q ? result.list : null;
  const searchFailed = active && failedQ === q;
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => {
      findRiders(q).then((list) => setResult({ q, list })).catch(() => setFailedQ(q));
    }, 300);
    return () => clearTimeout(timer);
  }, [q, active]);

  const open = useCallback((id: string) => router.push({ pathname: '/rider/[id]', params: { id } }), []);

  const person = (r: RiderSummary) => {
    const sub = r.sharedRides > 0 ? t('social.sharedRides', { count: r.sharedRides }) : (r.city ?? '');
    return (
      <View key={r.id} testID={`person-${r.id}`} style={{ flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 56 }}>
        <PressableX accessibilityRole="button" onPress={() => open(r.id)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: space[3], minHeight: 48 }}>
          <Avatar name={r.name} size={40} />
          <View style={{ flex: 1 }}>
            <AppText variant="body">{r.name}</AppText>
            {sub ? <AppText variant="caption" tone="text2">{sub}</AppText> : null}
          </View>
        </PressableX>
        <FollowButton userId={r.id} name={r.name} initial={r.iFollow} />
      </View>
    );
  };

  const header = (
    <View style={{ gap: space[4] }}>
      <TextField
        testID="people-search"
        label={t('social.searchLabel')}
        value={query}
        onChangeText={setQuery}
        placeholder={t('social.searchPlaceholder')}
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={40}
        helper={t('social.searchHelp')}
      />
      {found !== null && (
        <View style={{ gap: space[2] }} testID="people-results">
          <SectionHeader title={t('social.results')} />
          {found.length === 0 ? (
            <AppText variant="body" tone="text2" testID="people-no-results">{t('social.noResults')}</AppText>
          ) : (
            <Card>
              {found.map((r, idx) => (
                <Fragment key={r.id}>
                  {idx > 0 && <Divider />}
                  {person(r)}
                </Fragment>
              ))}
            </Card>
          )}
        </View>
      )}
      {searchFailed && <AppText variant="caption" tone="sosInk">{t('social.searchFailed')}</AppText>}
      {found === null && suggested.length > 0 && (
        <View style={{ gap: space[2] }} testID="people-suggested">
          <SectionHeader title={t('social.suggested')} />
          <Card>
            {suggested.map((r, idx) => (
              <Fragment key={r.id}>
                {idx > 0 && <Divider />}
                {person(r)}
              </Fragment>
            ))}
          </Card>
        </View>
      )}
      {found === null && events.length > 0 && (
        <View style={{ gap: space[2] }} testID="people-activity">
          <SectionHeader title={t('social.activityTitle')} />
          <Card>
            {events.slice(0, 6).map((e, idx) => (
              <Fragment key={`${e.kind}-${e.userId}-${e.at}`}>
                {idx > 0 && <Divider />}
                <ListItem
                  title={e.kind === 'follower' ? t('social.newFollower', { name: e.name }) : e.others > 0 ? t('social.revsOn', { name: e.name, count: e.others, title: e.title ?? t('social.untitled') }) : t('social.revOn', { name: e.name, title: e.title ?? t('social.untitled') })}
                  subtitle={ago(e.at)}
                  left={<Avatar name={e.name} size={36} />}
                  onPress={() => open(e.userId)}
                />
              </Fragment>
            ))}
          </Card>
        </View>
      )}
      {found === null && <SectionHeader title={t('social.feedTitle')} />}
    </View>
  );

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="people-screen">
      <Header title={t('social.peopleTitle')} showBack />
      <FlatList
        data={found === null ? cards : []}
        keyExtractor={(x) => x.id}
        contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}
        ListHeaderComponent={header}
        renderItem={({ item }) => <FeedCard card={item} onChange={replace} />}
        onEndReached={() => { if (hasMore && !loading) void loadMore(); }}
        onEndReachedThreshold={0.4}
        refreshing={loading && cards.length > 0}
        onRefresh={refresh}
        ListEmptyComponent={
          found === null && !loading ? (
            <EmptyState icon="user" title={failed ? t('social.feedFailed') : t('social.feedEmptyTitle')} body={failed ? t('social.tryAgain') : t('social.feedEmptyBody')} />
          ) : undefined
        }
        ListFooterComponent={failed && cards.length > 0 ? <Button label={t('social.tryAgain')} variant="secondary" onPress={refresh} /> : undefined}
      />
    </GlassScreen>
  );
}
