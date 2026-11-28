/**
 * Onboarding Step 2 — Your bike (F1.3): curated PK make/model autocomplete, year, petrol/EV, capacity.
 * Can be skipped ("Skip for now") without blocking onboarding.
 */
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Chip, SegmentedControl, TextField } from '@/design/components';
import { BIKE_CATALOGUE, type BikePreset } from '@/features/onboarding/bikeCatalogue';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { updateOnboardingDraft, useOnboardingStore } from '@/features/onboarding/store';

export default function OnboardingBike() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const draft = useOnboardingStore((s) => s.draft);

  const [make, setMake] = useState(draft.bike?.make ?? '');
  const [model, setModel] = useState(draft.bike?.model ?? '');
  const [year, setYear] = useState(draft.bike?.year ?? '2024');
  const [fuelType, setFuelType] = useState<'petrol' | 'ev'>(draft.bike?.fuelType ?? 'petrol');
  const [capacity, setCapacity] = useState(draft.bike?.capacity ?? '');
  const [error, setError] = useState<string | null>(null);

  const suggestions = useMemo(() => {
    const q = `${make} ${model}`.trim().toLowerCase();
    if (!q) return BIKE_CATALOGUE.slice(0, 6);
    return BIKE_CATALOGUE.filter((b) => `${b.make} ${b.model}`.toLowerCase().includes(q)).slice(0, 6);
  }, [make, model]);

  function selectPreset(preset: BikePreset) {
    setMake(preset.make);
    setModel(preset.model);
    setFuelType(preset.fuelType);
    setCapacity(preset.defaultCapacity);
    setError(null);
  }

  function handleContinue() {
    const m = make.trim();
    const md = model.trim();
    const y = Number(year);
    if (!m || !md) {
      setError(t('onboarding.bike.makeModelRequired'));
      return;
    }
    if (!Number.isInteger(y) || y < 1970 || y > 2027) {
      setError(t('onboarding.bike.yearError'));
      return;
    }
    updateOnboardingDraft({
      bike: { make: m, model: md, year: String(y), fuelType, capacity: capacity.trim() },
      bikeSkipped: false,
      step: 'contacts',
    });
    router.push('/(onboarding)/contacts');
  }

  function handleSkip() {
    updateOnboardingDraft({ bike: null, bikeSkipped: true, step: 'contacts' });
    router.push('/(onboarding)/contacts');
  }

  function handleBack() {
    if (make.trim() || model.trim()) {
      updateOnboardingDraft({
        bike: { make, model, year, fuelType, capacity },
        step: 'profile',
      });
    } else {
      updateOnboardingDraft({ step: 'profile' });
    }
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-bike">
      <OnboardingHeader step={2} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[4] }}>
        <View style={{ gap: space[4] }}>
          <AppText variant="h1" accessibilityRole="header">
            {t('onboarding.bike.title')}
          </AppText>
          <AppText variant="body" tone="text2">
            {t('onboarding.bike.body')}
          </AppText>

          <View style={{ gap: space[2] }}>
            <AppText variant="caption" tone="text2">
              {t('onboarding.bike.quickPick')}
            </AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
              {suggestions.map((b) => {
                const selected = b.make === make && b.model === model;
                return (
                  <Chip
                    key={`${b.make}-${b.model}`}
                    testID={`bike-preset-${b.make}-${b.model}`.replace(/\s+/g, '-')}
                    label={`${b.make} ${b.model}`}
                    selected={selected}
                    onPress={() => selectPreset(b)}
                  />
                );
              })}
            </View>
          </View>

          <TextField
            testID="bike-make-input"
            label={t('onboarding.bike.makeLabel')}
            placeholder="Honda"
            value={make}
            onChangeText={(v) => {
              setMake(v);
              if (error) setError(null);
            }}
          />

          <TextField
            testID="bike-model-input"
            label={t('onboarding.bike.modelLabel')}
            placeholder="CG 125"
            value={model}
            onChangeText={(v) => {
              setModel(v);
              if (error) setError(null);
            }}
          />

          <TextField
            testID="bike-year-input"
            label={t('onboarding.bike.yearLabel')}
            placeholder="2024"
            value={year}
            keyboardType="number-pad"
            maxLength={4}
            onChangeText={(v) => {
              setYear(v);
              if (error) setError(null);
            }}
          />

          <View style={{ gap: space[2] }}>
            <AppText variant="label">{t('onboarding.bike.fuelLabel')}</AppText>
            <SegmentedControl
              accessibilityLabel={t('onboarding.bike.fuelLabel')}
              value={fuelType}
              onChange={(v) => setFuelType(v as 'petrol' | 'ev')}
              options={[
                { value: 'petrol', label: t('onboarding.bike.petrol') },
                { value: 'ev', label: t('onboarding.bike.ev') },
              ]}
            />
          </View>

          <TextField
            testID="bike-capacity-input"
            label={fuelType === 'ev' ? t('onboarding.bike.rangeLabel') : t('onboarding.bike.tankLabel')}
            placeholder={fuelType === 'ev' ? '90' : '9.2'}
            value={capacity}
            keyboardType="decimal-pad"
            onChangeText={setCapacity}
          />

          {error ? (
            <AppText testID="bike-error" variant="caption" tone="sosInk" accessibilityRole="alert">
              {error}
            </AppText>
          ) : null}
        </View>

        <View style={{ gap: space[3] }}>
          <Button testID="bike-continue" label={t('onboarding.continue')} size="lg" fullWidth onPress={handleContinue} />
          <Button testID="bike-skip" label={t('onboarding.skipForNow')} variant="ghost" fullWidth onPress={handleSkip} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

