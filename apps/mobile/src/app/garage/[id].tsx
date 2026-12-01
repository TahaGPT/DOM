/** Edit bike screen (F1.4): /garage/[id] */
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { BikeForm } from '@/features/garage/BikeForm';
import { useBikes } from '@/features/garage/useBikes';
import { useBikeOdometer } from '@/features/maintenance/useBikeOdometer';
import { AppText } from '@/design/components';
import type { BikeFormValues } from '@/features/garage/validation';

export default function EditBikeScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { bikes, update } = useBikes();

  const bike = bikes.find((b) => b.id === id);
  const counted = useBikeOdometer(bike);

  if (!bike) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']}>
        <Header title={t('garage.editBike')} showBack />
        <AppText variant="body" tone="text2" style={{ padding: 16 }}>{t('garage.bikeNotFound')}</AppText>
      </SafeAreaView>
    );
  }

  const initialValues: Partial<BikeFormValues> = {
    make: bike.make,
    model: bike.model,
    year: String(bike.year),
    fuelType: bike.fuelType,
    tankLitres: bike.tankLitres != null ? String(bike.tankLitres) : '',
    rangeKm: bike.rangeKm != null ? String(bike.rangeKm) : '',
    odometerKm: String(Math.round(counted)),
    engineCc: bike.engineCc != null ? String(bike.engineCc) : '',
    nickname: bike.nickname ?? '',
    regNumber: bike.regNumber ?? '',
    colour: bike.colour ?? '',
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="edit-bike-screen">
      <Header title={t('garage.editBike')} />
      <BikeForm
        testID="edit-bike-form"
        submitLabel={t('garage.form.saveChanges')}
        initialValues={initialValues}
        previousOdometerKm={Math.round(counted)}
        onSubmit={async (input) => {
          await update(bike.id, input);
          router.back();
        }}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}

