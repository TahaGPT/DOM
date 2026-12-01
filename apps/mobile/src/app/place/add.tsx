import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { AddSpot } from '@/features/places/AddSpot';
import { PLACE_CATEGORIES } from '@/features/places/types';

export default function AddSpotScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { category } = useLocalSearchParams<{ category?: string }>();
  const initial = (PLACE_CATEGORIES as string[]).includes(category ?? '') ? (category as (typeof PLACE_CATEGORIES)[number]) : 'tyre';
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="add-spot-screen">
      <Header title={t('places.add.title')} showBack />
      <AddSpot initialCategory={initial} />
    </SafeAreaView>
  );
}
