/**
 * You tab (F1.4 / F6.3): Strava-inspired athlete profile hero, twin pill actions,
 * 3-tab underline bar (Progress · Activities · More), weekly trend graph & bento stats.
 */
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  Icon,
  IconButton,
  ListItem,
  MetricCell,
  SubTabBar,
  type IconName,
} from '@/design/components';
import { maskE164 } from '@/features/auth/phone';
import { useSession } from '@/features/auth/session';
import { useActiveBike } from '@/features/garage/useActiveBike';
import { useNotificationsStore } from '@/features/notifications/store';
import { LivePill } from '@/features/convoy/LivePill';
import { BeaconPill } from '@/features/family/BeaconPill';
import { SosPill } from '@/features/shell/SosPill';
import { RidingStatsCard } from '@/features/stats/RidingStatsCard';
import { km, periodTotals } from '@/features/stats/rideStats';
import { useRideActivities } from '@/features/stats/useRideStats';
import { formatDuration } from '@/features/activity/totals';
import { GlassScreen } from '@/design/glass';

type YouSubTab = 'progress' | 'activities' | 'more';

const SUB_TABS: readonly { key: YouSubTab; icon: IconName; labelKey: string }[] = [
  { key: 'progress', icon: 'route', labelKey: 'shell.youProgress' },
  { key: 'activities', icon: 'bike', labelKey: 'shell.youActivities' },
  { key: 'more', icon: 'settings', labelKey: 'shell.youMore' },
];

export default function YouTab() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const phone = useSession((s) => s.phone);
  const activeBike = useActiveBike();
  const unreadCount = useNotificationsStore((s) => s.items.filter((i) => !i.read).length);
  const { rides } = useRideActivities();
  const [subTab, setSubTab] = useState<YouSubTab>('progress');

  const displayName = phone ? maskE164(phone) : t('profile.anonymous');
  const bikeSubtitle = activeBike
    ? activeBike.nickname ?? `${activeBike.make} ${activeBike.model} · ${activeBike.year}`
    : t('garage.noBike');
  const allTime = useMemo(() => periodTotals(rides).allTime, [rides]);
  const recentRides = useMemo(
    () => [...rides].filter((r) => !r.simulated).sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 15),
    [rides],
  );

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="you-screen">
      {/* Strava-clean top bar with frosted circular utility icons */}
      <View style={[styles.topBar, { paddingHorizontal: space[4], paddingVertical: space[2] }]}>
        <AppText variant="h2" accessibilityRole="header">
          {t('tabs.you')}
        </AppText>
        <View style={[styles.topActions, { gap: space[2] }]}>
          <IconButton
            testID="you-open-people"
            icon="convoy"
            accessibilityLabel={t('shell.findRiders')}
            style={[styles.circleBtn, { backgroundColor: c.surface, borderColor: c.borderStrong }]}
            onPress={() => router.push('/people')}
          />
          <IconButton
            testID="header-notifications"
            icon="bell"
            accessibilityLabel={
              unreadCount > 0 ? t('notifications.unreadBadge', { count: unreadCount }) : t('notifications.title')
            }
            style={[styles.circleBtn, { backgroundColor: c.surface, borderColor: c.borderStrong }]}
            onPress={() => router.push('/notifications')}
            badge={<Badge count={unreadCount} accessibilityLabel={t('notifications.unreadBadge', { count: unreadCount })} />}
          />
          <IconButton
            testID="you-top-settings"
            icon="settings"
            accessibilityLabel={t('shell.settings')}
            style={[styles.circleBtn, { backgroundColor: c.surface, borderColor: c.borderStrong }]}
            onPress={() => router.push('/settings')}
          />
          <SosPill />
        </View>
      </View>
      <LivePill />
      <BeaconPill />

      <ScrollView contentContainerStyle={{ paddingBottom: space[12] }} showsVerticalScrollIndicator={false}>
        {/* Open Strava Profile Hero */}
        <View style={{ paddingHorizontal: space[4], paddingTop: space[3], paddingBottom: space[4], gap: space[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
            <View style={{ padding: 2.5, borderRadius: 38, borderWidth: 2, borderColor: c.brand }}>
              <Avatar name={displayName} size={66} />
            </View>
            <View style={{ flex: 1, gap: 3 }}>
              <AppText variant="h1" numberOfLines={1} testID="you-name">
                {displayName}
              </AppText>
              <AppText variant="caption" tone="text2" numberOfLines={1} testID="you-active-bike">
                {bikeSubtitle}
              </AppText>
              {allTime.rides > 0 ? (
                <AppText variant="caption" tone="text1" style={styles.tabular}>
                  {`${t('stats.ridesN', { count: allTime.rides })} · ${t('stats.km', { n: km(allTime.distanceM) })}`}
                </AppText>
              ) : null}
            </View>
          </View>

          {/* Twin Strava-style outlined pill actions */}
          <View style={styles.pillRow}>
            <View style={styles.flex}>
              <Button
                testID="you-profile-card"
                label={t('shell.youEdit')}
                variant="secondary"
                pill
                fullWidth
                onPress={() => router.push('/you/profile')}
              />
            </View>
            <View style={styles.flex}>
              <Button
                testID="you-hero-garage"
                label={t('garage.title')}
                variant="secondary"
                pill
                icon="bike"
                fullWidth
                onPress={() => router.push('/garage')}
              />
            </View>
          </View>
        </View>

        {/* Strava 3-Tab Underline Switcher */}
        <SubTabBar<YouSubTab>
          testID="you-subtabs"
          value={subTab}
          onChange={setSubTab}
          options={SUB_TABS.map((tab) => ({
            value: tab.key,
            icon: tab.icon,
            label: t(tab.labelKey),
            testID: `you-subtab-${tab.key}`,
          }))}
        />

        {/* Sub-tab Content */}
        <View style={{ padding: space[4], gap: space[4] }}>
          {subTab === 'progress' ? (
            <>
              <RidingStatsCard />
              <View style={styles.quickPair}>
                <Card onPress={() => router.push('/papers')} style={[styles.quickCard, { gap: space[1] }]}>
                  <Icon name="safe" size={20} color={c.brandInk} />
                  <AppText variant="label">{t('documents.homeButton')}</AppText>
                </Card>
                <Card onPress={() => router.push('/settings/safety')} style={[styles.quickCard, { gap: space[1] }]}>
                  <Icon name="alert" size={20} color={c.sosInk} />
                  <AppText variant="label">{t('sos.safety.title')}</AppText>
                </Card>
              </View>
            </>
          ) : null}

          {subTab === 'activities' ? (
            recentRides.length === 0 ? (
              <EmptyState
                icon="bike"
                title={t('history.emptyTitle')}
                body={t('history.emptyBody')}
                actionLabel={t('ride.startRide')}
                onAction={() => router.push('/ride/pre-ride')}
              />
            ) : (
              <View style={{ gap: space[3] }}>
                {recentRides.map((ride) => {
                  const date = new Date(ride.startedAt).toLocaleDateString(undefined, {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                  });
                  return (
                    <Card
                      key={ride.clientId}
                      onPress={() => router.push(`/activity/${ride.clientId}`)}
                      style={{ gap: space[2] }}
                    >
                      <View style={styles.rideHeader}>
                        <AppText variant="label" tone="text1">{date}</AppText>
                        <Icon name="chevron" size={18} color={c.text3} />
                      </View>
                      <View style={styles.metricsRow}>
                        <MetricCell label={t('summary.distance')} value={(ride.distanceM / 1000).toFixed(2)} unit="km" />
                        <MetricCell label={t('summary.movingTime')} value={formatDuration(ride.movingS)} />
                        <MetricCell label={t('summary.avgSpeed')} value={ride.avgKmh.toFixed(0)} unit="km/h" />
                      </View>
                    </Card>
                  );
                })}
                <Button
                  label={t('tabs.rides')}
                  variant="secondary"
                  pill
                  fullWidth
                  onPress={() => router.push('/(tabs)/rides')}
                />
              </View>
            )
          ) : null}

          {subTab === 'more' ? (
            <View style={{ gap: space[4] }}>
              <Card>
                <ListItem
                  testID="you-open-garage"
                  title={t('garage.title')}
                  left={<Icon name="route" size={20} color={c.brandInk} />}
                  onPress={() => router.push('/garage')}
                />
                <Divider />
                <ListItem
                  testID="you-open-papers"
                  title={t('documents.homeButton')}
                  left={<Icon name="safe" size={20} color={c.text2} />}
                  onPress={() => router.push('/papers')}
                />
                <Divider />
                <ListItem
                  testID="you-open-parking"
                  title={t('parking.open')}
                  left={<Icon name="location" size={20} color={c.text2} />}
                  onPress={() => router.push('/parking')}
                />
              </Card>

              <Card>
                <ListItem
                  testID="you-open-contacts"
                  title={t('contacts.title')}
                  left={<Icon name="convoy" size={20} color={c.text2} />}
                  onPress={() => router.push('/settings/contacts')}
                />
                <Divider />
                <ListItem
                  testID="you-open-safety"
                  title={t('sos.safety.title')}
                  left={<Icon name="safe" size={20} color={c.sosInk} />}
                  onPress={() => router.push('/settings/safety')}
                />
                <Divider />
                <ListItem
                  testID="you-open-rescue-tag"
                  title={t('rescueTag.title')}
                  left={<Icon name="alert" size={20} color={c.text2} />}
                  onPress={() => router.push('/settings/rescue-tag')}
                />
                <Divider />
                <ListItem
                  testID="you-open-family"
                  title={t('family.homeTile')}
                  left={<Icon name="live" size={20} color={c.text2} />}
                  onPress={() => router.push('/family')}
                />
              </Card>

              <Card>
                <ListItem
                  testID="open-notifications"
                  title={t('notifications.title')}
                  left={<Icon name="bell" size={20} color={c.text2} />}
                  onPress={() => router.push('/notifications')}
                />
                <Divider />
                <ListItem
                  testID="open-settings"
                  title={t('shell.settings')}
                  left={<Icon name="settings" size={20} color={c.text2} />}
                  onPress={() => router.push('/settings')}
                />
              </Card>

              {APP_ENV !== 'prod' ? (
                <Card>
                  <ListItem
                    testID="you-open-gallery"
                    title={t('gallery.open')}
                    left={<Icon name="info" size={20} color={c.text2} />}
                    onPress={() => router.push('/dev/gallery')}
                  />
                  <Divider />
                  <ListItem
                    testID="you-open-sim"
                    title={t('dev.simulation')}
                    left={<Icon name="route" size={20} color={c.text2} />}
                    onPress={() => router.push('/dev/menu')}
                  />
                </Card>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </GlassScreen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54 },
  topActions: { flexDirection: 'row', alignItems: 'center' },
  circleBtn: { borderWidth: 1, width: 42, height: 42, borderRadius: 21 },
  flex: { flex: 1 },
  pillRow: { flexDirection: 'row', gap: 10 },
  quickPair: { flexDirection: 'row', gap: 12 },
  quickCard: { flex: 1, minHeight: 74, justifyContent: 'center' },
  rideHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  metricsRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 12 },
  tabular: { fontVariant: ['tabular-nums'] },
});
