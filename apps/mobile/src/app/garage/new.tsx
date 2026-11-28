/** Add bike screen (F1.4): /garage/new */
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { BikeForm } from '@/features/garage/BikeForm';
import { useBikes } from '@/features/garage/useBikes';

export default function NewBikeScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { add } = useBikes();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="new-bike-screen">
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
    </SafeAreaView>
  );
}

