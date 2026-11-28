/** Notifications inbox (F1.6): lists received notifications with read/unread status and tap routing. */
import { FlatList, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Button, Card, EmptyState, ListItem, StatusPill } from '@/design/components';
import { extractNotificationRoute } from '@/lib/notifications';
import { Header } from '@/features/shell/Header';
import {
  markAllNotificationsRead,
  markNotificationRead,
  useNotificationsStore,
} from '@/features/notifications/store';

export default function NotificationsScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const items = useNotificationsStore((s) => s.items);
  const unreadCount = items.filter((i) => !i.read).length;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="notifications-screen">
      <Header title={t('notifications.title')} showBack hideNotifications />
      {items.length === 0 ? (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState icon="bell" title={t('notifications.emptyTitle')} body={t('notifications.emptyBody')} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}
          ListHeaderComponent={
            unreadCount > 0 ? (
              <View style={{ alignItems: 'flex-end', marginBottom: space[1] }}>
                <Button
                  testID="mark-all-read"
                  label={t('notifications.markAllRead')}
                  variant="ghost"
                  icon="check"
                  onPress={markAllNotificationsRead}
                />
              </View>
            ) : undefined
          }
          renderItem={({ item }) => (
            <Card variant={item.read ? 'default' : 'raised'}>
              <ListItem
                testID={`notif-${item.id}`}
                title={item.title}
                subtitle={item.body}
                right={
                  <StatusPill
                    tone={item.read ? 'neutral' : 'info'}
                    icon={item.read ? 'check' : 'info'}
                    label={item.read ? t('notifications.readTag') : t('notifications.unreadTag')}
                  />
                }
                onPress={() => {
                  markNotificationRead(item.id);
                  const route = item.route ? extractNotificationRoute({ route: item.route }) : null;
                  if (route) router.push(route as never);
                }}
              />
            </Card>
          )}
        />
      )}
    </SafeAreaView>
  );
}

