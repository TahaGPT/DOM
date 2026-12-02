/** Add bike screen (F1.4): /garage/new */
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { BikeForm } from '@/features/garage/BikeForm';
import { useBikes } from '@/features/garage/useBikes';
import { GlassScreen } from '@/design/glass';

export default function NewBikeScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { add } = useBikes();

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="new-bike-screen">
      <Header title={t('garage.addBike')} showBack />
      <BikeForm
        testID="new-bike-form"
        submitLabel={t('garage.form.save')}
        onSubmit={async (input) => {
          await add(input);
          router.back();
        }}
        onCancel={() => router.back()}
      />
    </GlassScreen>
  );
}

