/** Centre RIDE tab placeholder (F1.6 → launches pre-ride / RideMode in Phase 2). */
import { View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function RideTab() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="ride-screen">
      <Header title={t('tabs.startRide')} />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState
          icon="bike"
          title={t('shell.rideTitle')}
          body={t('shell.rideBody')}
          actionLabel={t('shell.openPreRide')}
          onAction={() => router.push('/ride/pre-ride')}
        />
      </View>
    </SafeAreaView>
  );
}

