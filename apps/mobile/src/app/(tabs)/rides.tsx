/** Rides tab placeholder (F1.6 → filled by Phase 4). */
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function RidesTab() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="rides-screen">
      <Header title={t('tabs.rides')} />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState icon="convoy" title={t('shell.ridesTitle')} body={t('shell.ridesBody')} />
      </View>
    </SafeAreaView>
  );
}

