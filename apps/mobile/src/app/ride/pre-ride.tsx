/** Pre-ride check placeholder (F1.6 → filled by F2.1/F2.2). */
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function PreRideScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="pre-ride-screen">
      <Header title={t('shell.preRideTitle')} showBack />
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <EmptyState icon="bike" title={t('shell.preRideTitle')} body={t('shell.preRideBody')} />
      </View>
    </SafeAreaView>
  );
}

