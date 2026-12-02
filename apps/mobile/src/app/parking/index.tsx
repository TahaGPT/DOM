import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { FindBike } from '@/features/parking/FindBike';
import { GlassScreen } from '@/design/glass';

export default function ParkingScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="parking-screen">
      <Header title={t('parking.title')} showBack />
      <FindBike />
    </GlassScreen>
  );
}
