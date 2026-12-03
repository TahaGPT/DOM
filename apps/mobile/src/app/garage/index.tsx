/** Garage list screen (F1.4): /garage */
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Card,
  Divider,
  EmptyState,
  ErrorState,
  IconButton,
  Sheet,
  Skeleton,
  StatusPill,
  useToast,
} from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useBikes } from '@/features/garage/useBikes';
import type { Bike } from '@/features/garage/api';
import { OdometerKm } from '@/features/maintenance/OdometerKm';
import { useState } from 'react';
import { GlassScreen } from '@/design/glass';

export default function GarageScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const { bikes, loading, error, reload, softDelete, restore, setPrimary, atFreeLimit } = useBikes();
  const toast = useToast();
  const [proSheet, setProSheet] = useState(false);

  function handleDelete(bike: Bike) {
    void softDelete(bike.id);
    toast.showUndo(
      t('garage.bikeRemoved'),
      () => void restore(bike.id),
    );
  }

  function handleSetPrimary(bike: Bike) {
    void setPrimary(bike.id);
    toast.show({ message: t('garage.primarySet', { name: bike.nickname ?? bike.model }), tone: 'success' });
  }

  function handleAddBike() {
    if (atFreeLimit) {
      setProSheet(true);
    } else {
      router.push('/garage/new');
    }
  }

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="garage-screen">
      <Header title={t('garage.title')} showBack />

      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        {loading ? (
          <View style={{ gap: space[3] }} testID="garage-loading">
            <Skeleton height={140} />
            <Skeleton height={140} />
          </View>
        ) : error ? (
          <Card testID="garage-error">
            <ErrorState message={error} onRetry={reload} />
          </Card>
        ) : bikes.length === 0 ? (
          <View testID="garage-empty">
            <EmptyState
              icon="bike"
              title={t('garage.emptyTitle')}
              body={t('garage.emptyBody')}
              actionLabel={t('garage.addBike')}
              onAction={handleAddBike}
            />
          </View>
        ) : (
          <>
            {bikes.map((bike) => (
              <View key={bike.id}>
                <Card
                  variant={bike.isPrimary ? 'raised' : 'default'}
                  ambient={bike.isPrimary}
                  testID={`garage-bike-${bike.id}`}
                >
                  <View style={{ gap: space[3] }}>
                    {/* Primary badge */}
                    {bike.isPrimary && (
                      <StatusPill
                        tone="ok"
                        icon="check"
                        label={t('garage.ridingThis')}
                        testID={`garage-primary-${bike.id}`}
                      />
                    )}

                    {/* Bike title row */}
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                      <AppText variant="h2" style={{ flex: 1 }} testID={`garage-bike-name-${bike.id}`}>
                        {bike.nickname
                          ? bike.nickname
                          : `${bike.make} ${bike.model} · ${bike.year}`}
                      </AppText>
                      <StatusPill
                        tone="neutral"
                        icon={bike.fuelType === 'ev' ? 'ev' : 'fuel'}
                        label={bike.fuelType === 'ev' ? t('garage.form.ev') : t('garage.form.petrol')}
                      />
                    </View>

                    {/* Sub-line */}
                    <AppText variant="caption" tone="text2" testID={`garage-bike-sub-${bike.id}`}>
                      {bike.nickname ? `${bike.make} ${bike.model} · ${bike.year} · ` : ''}
                      <OdometerKm bike={bike} />
                      {bike.fuelType === 'petrol' && bike.tankLitres
                        ? ` · ${bike.tankLitres}L`
                        : bike.fuelType === 'ev' && bike.rangeKm
                        ? ` · ${bike.rangeKm}km ${t('garage.range')}`
                        : ''}
                    </AppText>

                    <Divider />

                    {/* Actions (wrapped so narrow screens and 200% font never overflow) */}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space[2] }}>
                      <Button
                        label={t('common.edit')}
                        variant="secondary"
                        pill
                        onPress={() => router.push(`/garage/${bike.id}`)}
                        testID={`garage-edit-${bike.id}`}
                      />
                      <Button
                        label={t('ai.open')}
                        variant="secondary"
                        pill
                        onPress={() => router.push({ pathname: '/ai/[id]', params: { id: bike.id } })}
                        testID={`garage-ai-${bike.id}`}
                      />
                      <Button
                        label={t('dues.open')}
                        variant="secondary"
                        pill
                        onPress={() => router.push({ pathname: '/garage/dues/[id]', params: { id: bike.id } })}
                        testID={`garage-dues-${bike.id}`}
                      />
                      <Button
                        label={t('maintenance.open')}
                        variant="secondary"
                        pill
                        onPress={() => router.push({ pathname: '/garage/maintenance/[id]', params: { id: bike.id } })}
                        testID={`garage-maintenance-${bike.id}`}
                      />
                      {!bike.isPrimary && (
                        <Button
                          label={t('garage.setAsPrimary')}
                          variant="ghost"
                          pill
                          onPress={() => handleSetPrimary(bike)}
                          testID={`garage-set-primary-${bike.id}`}
                        />
                      )}
                      <IconButton
                        icon="close"
                        accessibilityLabel={t('garage.deleteBike')}
                        onPress={() => handleDelete(bike)}
                        testID={`garage-delete-${bike.id}`}
                      />
                    </View>
                  </View>
                </Card>
              </View>
            ))}

            {/* Add another bike */}
            <Button
              label={t('garage.addBike')}
              variant="secondary"
              pill
              icon="add"
              fullWidth
              onPress={handleAddBike}
              testID="garage-add-btn"
            />
          </>
        )}
      </ScrollView>

      {/* bike limit sheet (abuse guard, not a paywall) */}
      <Sheet
        visible={proSheet}
        title={t('garage.proSheet.title')}
        onClose={() => setProSheet(false)}
        testID="garage-pro-sheet"
      >
        <AppText variant="body" tone="text2">{t('garage.proSheet.body')}</AppText>
        <Button label={t('garage.proSheet.notNow')} variant="secondary" onPress={() => setProSheet(false)} testID="garage-pro-not-now" />
      </Sheet>
    </GlassScreen>
  );
}

