/** A rider's page (F7.1): name, city, ride count and distance, Follow / Following, their rides you may see, and Block in a menu. */
import { useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Avatar, Button, Card, Dialog, EmptyState, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useSession } from '@/features/auth/session';
import { FeedCard } from '@/features/social/FeedCard';
import { FollowButton } from '@/features/social/FollowButton';
import { block, fetchProfile, unblock } from '@/features/social/api';
import { useRideCards } from '@/features/social/useRideCards';
import type { RiderProfile } from '@/features/social/types';

export default function RiderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const me = useSession((s) => s.userId);
  const [profile, setProfile] = useState<RiderProfile | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'failed'>('loading');
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [followers, setFollowers] = useState(0);
  const blocked = profile?.blockedByMe === true;
  const { cards, hasMore, loadMore, loading, replace } = useRideCards('user', id ?? null, state === 'ready' && !blocked);

  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    fetchProfile(id)
      .then((p) => {
        if (cancelled) return;
        setProfile(p);
        setFollowers(p?.followerCount ?? 0);
        setState(p ? 'ready' : 'missing');
      })
      .catch(() => { if (!cancelled) setState('failed'); });
    return () => { cancelled = true; };
  }, [id, reload]);
  const load = async () => { setState('loading'); setReload((n) => n + 1); };

  async function doBlock() {
    if (!me || !id) return;
    setConfirmBlock(false);
    try {
      await block(me, id);
      toast.show({ message: t('social.blocked', { name: profile?.name ?? '' }), tone: 'success' });
      await load();
    } catch {
      toast.show({ message: t('social.blockFailed'), tone: 'error' });
    }
  }
  async function doUnblock() {
    if (!me || !id) return;
    try {
      await unblock(me, id);
      await load();
    } catch {
      toast.show({ message: t('social.blockFailed'), tone: 'error' });
    }
  }

  const top = (
    <View style={{ gap: space[3] }}>
      {profile && (
        <Card testID="rider-header" style={{ gap: space[3] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Avatar name={profile.name} size={56} />
            <View style={{ flex: 1 }}>
              <AppText variant="h2" accessibilityRole="header">{profile.name}</AppText>
              {profile.city ? <AppText variant="caption" tone="text2">{profile.city}</AppText> : null}
              {profile.followsMe && !profile.isMe ? <AppText variant="caption" tone="text2" testID="follows-you">{t('social.followsYou')}</AppText> : null}
            </View>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Stat label={t('social.rides')} value={String(profile.rideCount)} />
            <Stat label={t('social.totalKm')} value={String(Math.round(profile.lifetimeKm))} />
            <Stat label={t('social.followers')} value={String(followers)} testID="follower-count" />
            <Stat label={t('social.followingLabel')} value={String(profile.followingCount)} />
          </View>
          {!profile.isMe && !blocked && (
            <FollowButton userId={profile.id} name={profile.name} initial={profile.iFollow} testID="rider-follow" onChange={(f) => setFollowers((n) => Math.max(0, n + (f ? 1 : -1)))} />
          )}
          {!profile.isMe && (
            blocked
              ? <Button testID="rider-unblock" label={t('social.unblock')} variant="secondary" size="md" onPress={doUnblock} />
              : <Button testID="rider-block" label={t('social.block')} variant="ghost" size="md" onPress={() => setConfirmBlock(true)} />
          )}
        </Card>
      )}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="rider-screen">
      <Header title={profile?.name ?? t('social.peopleTitle')} showBack />
      {state === 'missing' || state === 'failed' ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState icon="user" title={state === 'missing' ? t('social.riderMissing') : t('social.feedFailed')} body={state === 'missing' ? t('social.riderMissingBody') : t('social.tryAgain')} />
          {state === 'failed' && <Button label={t('social.tryAgain')} variant="secondary" onPress={load} />}
          <Button label={t('common.back')} variant="ghost" onPress={() => router.back()} />
        </View>
      ) : (
        <FlatList
          data={blocked ? [] : cards}
          keyExtractor={(x) => x.id}
          contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}
          ListHeaderComponent={top}
          renderItem={({ item }) => <FeedCard card={item} onChange={replace} />}
          onEndReached={() => { if (hasMore && !loading) void loadMore(); }}
          ListEmptyComponent={state === 'ready' && !loading ? <AppText variant="body" tone="text2" testID="rider-no-rides">{blocked ? t('social.blockedBody') : t('social.noRidesYet')}</AppText> : undefined}
        />
      )}
      <Dialog
        visible={confirmBlock}
        title={t('social.blockTitle', { name: profile?.name ?? '' })}
        body={t('social.blockBody')}
        confirmLabel={t('social.block')}
        cancelLabel={t('common.cancel')}
        destructive
        onConfirm={doBlock}
        onCancel={() => setConfirmBlock(false)}
        testID="block-dialog"
      />
    </SafeAreaView>
  );
}

function Stat({ label, value, testID }: { label: string; value: string; testID?: string }) {
  return (
    <View accessible accessibilityLabel={`${label} ${value}`} testID={testID}>
      <AppText variant="label">{value}</AppText>
      <AppText variant="caption" tone="text2">{label}</AppText>
    </View>
  );
}
