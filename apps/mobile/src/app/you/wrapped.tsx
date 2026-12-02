/** DOM Wrapped (F7.5): your year of riding, as a short story. Your own rides only; nothing is compared or ranked. */
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Chip, EmptyState } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useRideActivities } from '@/features/stats/useRideStats';
import { WrappedStory } from '@/features/analytics/WrappedStory';
import { wrappedFor, yearsWithRides } from '@/features/analytics/wrapped';

export default function WrappedScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const { rides, loading } = useRideActivities();
  const years = useMemo(() => yearsWithRides(rides), [rides]);
  const [picked, setPicked] = useState<number | null>(null);
  const year = picked ?? years[0] ?? null;
  const wrapped = useMemo(() => (year ? wrappedFor(rides, year) : null), [rides, year]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="wrapped-screen">
      <Header title={t('wrapped.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        {!wrapped ? (
          loading ? <AppText variant="body" tone="text2">{t('common.loading')}</AppText> : <EmptyState icon="route" title={t('wrapped.emptyTitle')} body={t('wrapped.emptyBody')} />
        ) : (
          <>
            {years.length > 1 && (
              <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
                {years.map((y) => <Chip key={y} testID={`wrapped-year-${y}`} label={String(y)} selected={y === year} onPress={() => setPicked(y)} />)}
              </View>
            )}
            <WrappedStory key={wrapped.year} wrapped={wrapped} />
            <AppText variant="caption" tone="text3">{t('wrapped.note')}</AppText>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
