/**
 * BikeForm (F1.4): add / edit bike with progressive disclosure, autocomplete and inline validation.
 * HCI: recognition over recall (autocomplete), error on blur not on keystroke, progressive disclosure.
 */
import { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Divider,
  Icon,
  SegmentedControl,
  TextField, PressableX } from '@/design/components';
import { CATALOGUE_MAKES, modelsForMake, lookupPreset } from './catalogue';
import {
  validateBikeForm,
  parseFormNumbers,
  type BikeFormValues,
  type BikeFormErrors,
} from './validation';
import type { BikeInput } from './api';

export type BikeFormProps = {
  /** Existing odometer for edit mode — used to enforce monotonic increase. */
  previousOdometerKm?: number;
  /** Initial values for edit mode. */
  initialValues?: Partial<BikeFormValues>;
  onSubmit: (input: BikeInput) => Promise<void>;
  onCancel: () => void;
  submitLabel: string;
  loading?: boolean;
  testID?: string;
};

const EMPTY: BikeFormValues = {
  make: '', model: '', year: '', fuelType: 'petrol',
  tankLitres: '', rangeKm: '', odometerKm: '',
  engineCc: '', nickname: '', regNumber: '', colour: '',
};

export function BikeForm({
  previousOdometerKm,
  initialValues,
  onSubmit,
  onCancel,
  submitLabel,
  loading = false,
  testID,
}: BikeFormProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();

  const [values, setValues] = useState<BikeFormValues>({ ...EMPTY, ...initialValues });
  const [touched, setTouched] = useState<Partial<Record<keyof BikeFormValues, boolean>>>({});
  const [showMore, setShowMore] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const errors: BikeFormErrors = validateBikeForm(values, previousOdometerKm);

  // Visible errors — only show for touched fields (unless submitting)
  function visibleError(field: keyof BikeFormValues): string | undefined {
    return (touched[field] || submitting) ? errors[field] : undefined;
  }

  const set = useCallback((field: keyof BikeFormValues, v: string) => {
    setValues((prev) => {
      const next = { ...prev, [field]: v };
      // When make changes, clear model and auto-fill from catalogue
      if (field === 'make') {
        next.model = '';
        const models = modelsForMake(v);
        if (models.length === 1) {
          next.model = models[0]!.model;
          const preset = models[0]!;
          next.fuelType = preset.fuelType;
          if (preset.fuelType === 'petrol') next.tankLitres = preset.defaultCapacity;
          else next.rangeKm = preset.defaultCapacity;
          if (preset.engineCc) next.engineCc = String(preset.engineCc);
        }
      }
      // When model changes, auto-fill from catalogue
      if (field === 'model') {
        const preset = lookupPreset(next.make, v);
        if (preset) {
          next.fuelType = preset.fuelType;
          if (preset.fuelType === 'petrol') next.tankLitres = preset.defaultCapacity;
          else next.rangeKm = preset.defaultCapacity;
          if (preset.engineCc) next.engineCc = String(preset.engineCc);
        }
      }
      // When fuel type changes, clear the irrelevant capacity field
      if (field === 'fuelType') {
        if (v === 'petrol') next.rangeKm = '';
        else next.tankLitres = '';
      }
      return next;
    });
  }, []);

  const blur = useCallback((field: keyof BikeFormValues) => {
    setTouched((prev) => ({ ...prev, [field]: true }));
  }, []);

  async function handleSubmit() {
    // Touch all relevant fields to show errors
    setTouched({ make: true, model: true, year: true, tankLitres: true, rangeKm: true, odometerKm: true });
    const currentErrors = validateBikeForm(values, previousOdometerKm);
    if (Object.keys(currentErrors).length > 0) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const nums = parseFormNumbers(values);
      await onSubmit({
        make: values.make.trim(),
        model: values.model.trim(),
        year: nums.year,
        fuelType: values.fuelType,
        tankLitres: nums.tankLitres,
        rangeKm: nums.rangeKm,
        odometerKm: nums.odometerKm,
        engineCc: nums.engineCc,
        nickname: values.nickname.trim() || null,
        regNumber: values.regNumber.trim() || null,
        colour: values.colour.trim() || null,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSubmitError(msg.includes('BIKE_LIMIT') || msg.includes('PRO_LIMIT_BIKES')
        ? t('garage.proLimitError')
        : t('garage.saveError'));
    } finally {
      setSubmitting(false);
    }
  }

  // Available models for the selected make
  const modelOptions = values.make ? modelsForMake(values.make).map((b) => b.model) : [];

  return (
    <ScrollView
      testID={testID}
      contentContainerStyle={{ gap: space[4], padding: space[4], paddingBottom: space[12] }}
      keyboardShouldPersistTaps="handled"
    >
      {/* Make */}
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('garage.form.make')}</AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 44 }}>
          <View style={{ flexDirection: 'row', gap: space[2] }}>
            {CATALOGUE_MAKES.map((make) => (
              <PressableX
                key={make}
                testID={`${testID ?? 'bike-form'}-make-${make}`}
                accessibilityRole="radio"
                accessibilityState={{ selected: values.make === make }}
                onPress={() => { set('make', make); blur('make'); }}
                style={{
                  paddingHorizontal: space[3], paddingVertical: space[2],
                  borderRadius: 20, borderWidth: 1,
                  borderColor: values.make === make ? c.brandInk : c.borderStrong,
                  backgroundColor: values.make === make ? c.brand : c.surface3,
                }}
              >
                <AppText variant="caption" tone={values.make === make ? 'onBrand' : 'text1'}>{make}</AppText>
              </PressableX>
            ))}
            {/* Free-text fallback */}
            <PressableX
              testID={`${testID ?? 'bike-form'}-make-other`}
              accessibilityRole="radio"
              accessibilityState={{ selected: !CATALOGUE_MAKES.includes(values.make) && values.make !== '' }}
              onPress={() => set('make', '')}
              style={{
                paddingHorizontal: space[3], paddingVertical: space[2],
                borderRadius: 20, borderWidth: 1,
                borderColor: !CATALOGUE_MAKES.includes(values.make) && values.make !== '' ? c.brandInk : c.borderStrong,
                backgroundColor: 'transparent',
              }}
            >
              <AppText variant="caption" tone="text2">{t('garage.form.otherMake')}</AppText>
            </PressableX>
          </View>
        </ScrollView>
        {(!CATALOGUE_MAKES.includes(values.make)) && (
          <TextField
            testID={`${testID ?? 'bike-form'}-make-input`}
            label={t('garage.form.make')}
            value={values.make}
            onChangeText={(v) => set('make', v)}
            onBlur={() => blur('make')}
            error={visibleError('make')}
            autoCapitalize="words"
          />
        )}
        {visibleError('make') ? (
          <AppText variant="caption" tone="sosInk">{visibleError('make')}</AppText>
        ) : null}
      </View>

      {/* Model */}
      {values.make ? (
        modelOptions.length > 0 ? (
          <View style={{ gap: space[2] }}>
            <AppText variant="label" tone="text2">{t('garage.form.model')}</AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 44 }}>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                {modelOptions.map((model) => (
                  <PressableX
                    key={model}
                    testID={`${testID ?? 'bike-form'}-model-${model}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: values.model === model }}
                    onPress={() => { set('model', model); blur('model'); }}
                    style={{
                      paddingHorizontal: space[3], paddingVertical: space[2],
                      borderRadius: 20, borderWidth: 1,
                      borderColor: values.model === model ? c.brandInk : c.borderStrong,
                      backgroundColor: values.model === model ? c.brand : c.surface3,
                    }}
                  >
                    <AppText variant="caption" tone={values.model === model ? 'onBrand' : 'text1'}>{model}</AppText>
                  </PressableX>
                ))}
              </View>
            </ScrollView>
            {visibleError('model') ? (
              <AppText variant="caption" tone="sosInk">{visibleError('model')}</AppText>
            ) : null}
          </View>
        ) : (
          <TextField
            testID={`${testID ?? 'bike-form'}-model-input`}
            label={t('garage.form.model')}
            value={values.model}
            onChangeText={(v) => set('model', v)}
            onBlur={() => blur('model')}
            error={visibleError('model')}
            autoCapitalize="words"
          />
        )
      ) : null}

      {/* Year */}
      <TextField
        testID={`${testID ?? 'bike-form'}-year`}
        label={t('garage.form.year')}
        value={values.year}
        onChangeText={(v) => set('year', v)}
        onBlur={() => blur('year')}
        error={visibleError('year')}
        keyboardType="number-pad"
        maxLength={4}
        placeholder="e.g. 2021"
      />

      {/* Fuel type */}
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('garage.form.fuelType')}</AppText>
        <SegmentedControl
          testID={`${testID ?? 'bike-form'}-fuel-type`}
          accessibilityLabel={t('garage.form.fuelType')}
          options={[
            { value: 'petrol', label: `⛽ ${t('garage.form.petrol')}` },
            { value: 'ev',     label: `🔌 ${t('garage.form.ev')}` },
          ]}
          value={values.fuelType}
          onChange={(v) => set('fuelType', v as 'petrol' | 'ev')}
        />
      </View>

      {/* Tank / Range */}
      {values.fuelType === 'petrol' ? (
        <TextField
          testID={`${testID ?? 'bike-form'}-tank`}
          label={t('garage.form.tankLitres')}
          value={values.tankLitres}
          onChangeText={(v) => set('tankLitres', v)}
          onBlur={() => blur('tankLitres')}
          error={visibleError('tankLitres')}
          keyboardType="decimal-pad"
          placeholder="e.g. 12"
        />
      ) : (
        <TextField
          testID={`${testID ?? 'bike-form'}-range`}
          label={t('garage.form.rangeKm')}
          value={values.rangeKm}
          onChangeText={(v) => set('rangeKm', v)}
          onBlur={() => blur('rangeKm')}
          error={visibleError('rangeKm')}
          keyboardType="decimal-pad"
          placeholder="e.g. 100"
        />
      )}

      {/* Odometer */}
      <TextField
        testID={`${testID ?? 'bike-form'}-odometer`}
        label={t('garage.form.odometer')}
        value={values.odometerKm}
        onChangeText={(v) => set('odometerKm', v)}
        onBlur={() => blur('odometerKm')}
        error={visibleError('odometerKm')}
        keyboardType="decimal-pad"
        placeholder="0"
      />

      {/* Progressive disclosure: More details */}
      <PressableX
        testID={`${testID ?? 'bike-form'}-more-toggle`}
        accessibilityRole="button"
        accessibilityLabel={showMore ? t('garage.form.hideDetails') : t('garage.form.moreDetails')}
        onPress={() => setShowMore((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}
      >
        <Icon name={showMore ? 'chevron' : 'chevron'} size={16} color={c.text3} />
        <AppText variant="label" tone="text2">
          {showMore ? t('garage.form.hideDetails') : t('garage.form.moreDetails')}
        </AppText>
      </PressableX>

      {showMore ? (
        <View style={{ gap: space[4] }}>
          <Divider />
          <TextField
            testID={`${testID ?? 'bike-form'}-engine-cc`}
            label={t('garage.form.engineCc')}
            value={values.engineCc}
            onChangeText={(v) => set('engineCc', v)}
            keyboardType="number-pad"
            placeholder="e.g. 125"
          />
          <TextField
            testID={`${testID ?? 'bike-form'}-nickname`}
            label={t('garage.form.nickname')}
            value={values.nickname}
            onChangeText={(v) => set('nickname', v)}
            maxLength={40}
            placeholder={t('garage.form.nicknamePlaceholder')}
          />
          <View style={{ gap: space[1] }}>
            <TextField
              testID={`${testID ?? 'bike-form'}-reg-number`}
              label={t('garage.form.regNumber')}
              value={values.regNumber}
              onChangeText={(v) => set('regNumber', v)}
              maxLength={20}
              autoCapitalize="characters"
              placeholder="e.g. ABC-123"
            />
            <AppText variant="caption" tone="text3">{t('garage.form.regPrivate')}</AppText>
          </View>
          <TextField
            testID={`${testID ?? 'bike-form'}-colour`}
            label={t('garage.form.colour')}
            value={values.colour}
            onChangeText={(v) => set('colour', v)}
            maxLength={30}
            placeholder={t('garage.form.colourPlaceholder')}
          />
        </View>
      ) : null}

      {/* Submit error */}
      {submitError ? (
        <AppText variant="caption" tone="sosInk" testID={`${testID ?? 'bike-form'}-submit-error`}>
          {submitError}
        </AppText>
      ) : null}

      {/* Actions */}
      <View style={{ flexDirection: 'row', gap: space[3], marginTop: space[2] }}>
        <Button label={t('common.cancel')} variant="secondary" onPress={onCancel} />
        {(loading || submitting) ? (
          <Button
            label={t('common.loading')}
            variant="primary"
            onPress={handleSubmit}
            testID={`${testID ?? 'bike-form'}-submit`}
            disabled
            disabledReason={t('common.loading')}
          />
        ) : (
          <Button
            label={submitLabel}
            variant="primary"
            onPress={handleSubmit}
            testID={`${testID ?? 'bike-form'}-submit`}
          />
        )}
      </View>
    </ScrollView>
  );
}

