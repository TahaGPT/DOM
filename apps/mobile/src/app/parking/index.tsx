import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { FindBike } from '@/features/parking/FindBike';

export default function ParkingScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="parking-screen">
      <Header title={t('parking.title')} showBack />
      <FindBike />
    </SafeAreaView>
  );
}
