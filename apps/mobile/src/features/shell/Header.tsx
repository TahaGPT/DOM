/**
 * App header (F1.6): screen title (left, with optional Back), notifications bell with unread count badge,
 * and the global SOS pill on the right (Fitts: separated from Back and common actions).
 */
import { I18nManager, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Badge, IconButton } from '@/design/components';
import { useNotificationsStore } from '@/features/notifications/store';
import { SosPill } from './SosPill';

export type HeaderProps = {
  title: string;
  showBack?: boolean;
  onBack?: () => void;
  hideSos?: boolean;
  hideNotifications?: boolean;
  testID?: string;
};

export function Header({ title, showBack = false, onBack, hideSos = false, hideNotifications = false, testID }: HeaderProps) {
  const { colors: c, space } = useTheme();
  const { t } = useTranslation();
  const unreadCount = useNotificationsStore((s) => s.items.filter((i) => !i.read).length);

  return (
    <View
      testID={testID ?? 'app-header'}
      style={[styles.bar, { paddingHorizontal: space[4], paddingVertical: space[2], borderBottomColor: c.border, backgroundColor: c.surface }]}
    >
      <View style={styles.left}>
        {showBack ? (
          <IconButton
            testID="header-back"
            icon="chevron"
            accessibilityLabel={t('shell.back')}
            style={{ transform: [{ scaleX: I18nManager.isRTL ? 1 : -1 }], marginStart: -space[2] }}
            onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'))}
          />
        ) : null}
        <View accessible={false} style={[styles.titleAccent, { backgroundColor: c.brandInk }]} />
        <AppText variant="h2" accessibilityRole="header" numberOfLines={1} style={styles.title}>
          {title}
        </AppText>
      </View>
      <View style={[styles.right, { gap: space[2] }]}>
        {!hideNotifications ? (
          <IconButton
            testID="header-notifications"
            icon="bell"
            accessibilityLabel={
              unreadCount > 0 ? t('notifications.unreadBadge', { count: unreadCount }) : t('notifications.title')
            }
            onPress={() => router.push('/notifications')}
            badge={<Badge count={unreadCount} accessibilityLabel={t('notifications.unreadBadge', { count: unreadCount })} />}
          />
        ) : null}
        {!hideSos ? <SosPill /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    minHeight: 60,
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingRight: 8,
  },
  titleAccent: { width: 3, height: 20, borderRadius: 2 },
  title: {
    flex: 1,
  },
  right: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

