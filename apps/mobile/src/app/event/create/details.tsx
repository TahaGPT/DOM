/** Create ride — Step 3 Details (F4.1): pace, bike class, capacity, visibility, approval, rules. */
import { useState } from 'react';
import { View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, IconButton, SegmentedControl, SwitchRow, TextField, blockedBy, PressableX } from '@/design/components';
import { RULES_MAX, stepReasons, useCreateRide } from '@/features/events/createStore';
import type { BikeClass, Pace, Visibility } from '@/features/events/types';
import { WizardFrame } from '@/features/events/WizardFrame';

const BIKE_CLASSES: BikeClass[] = ['any', '70cc', '125cc', '150cc', 'big'];
const VISIBILITY: Visibility[] = ['public', 'unlisted', 'private'];

export default function Details() {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const { draft, set } = useCreateRide();
  const [touched, setTouched] = useState(false);
  const reasons = stepReasons('details', draft);

  const cap = draft.capacity;
  const setCap = (n: number | null) => set({ capacity: n === null ? null : Math.max(2, Math.min(500, n)) });

  return (
    <WizardFrame
      step={3}
      title={t('events.create.detailsTitle')}
      testID="create-details"
      footer={
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <Button testID="details-back" label={t('common.back')} variant="ghost" onPress={() => (router.canGoBack() ? router.back() : router.replace('/event/create/route'))} />
          <View style={{ flex: 1 }}>
            <Button
              testID="details-next"
              label={t('events.create.review')}
              fullWidth
              size="lg"
              onPress={() => {
                setTouched(true);
                if (reasons.length === 0) router.push('/event/create/review');
              }}
              {...blockedBy(touched && reasons.length ? reasons.map((r) => t(`events.create.reasons.${r}`)).join(' ') : null)}
            />
          </View>
        </View>
      }
    >
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('events.create.paceLabel')}</AppText>
        <SegmentedControl<Pace>
          testID="pace"
          accessibilityLabel={t('events.create.paceLabel')}
          value={draft.pace}
          onChange={(pace) => set({ pace })}
          options={(['chill', 'steady', 'spirited'] as Pace[]).map((p) => ({ value: p, label: t(`events.pace.${p}`) }))}
        />
        <AppText variant="caption" tone="text2" testID="pace-help">{t(`events.paceHelp.${draft.pace}`)}</AppText>
      </View>

      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('events.create.bikeClassLabel')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }} accessibilityRole="radiogroup">
          {BIKE_CLASSES.map((b) => (
            <Chip key={b} testID={`bike-${b}`} label={t(`events.bikeClass.${b}`)} selected={draft.bikeClass === b} onPress={() => set({ bikeClass: b })} />
          ))}
        </View>
      </View>

      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('events.create.capacityLabel')}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
          <IconButton testID="cap-minus" icon="minus" accessibilityLabel={t('events.create.capLess')} onPress={() => setCap(cap === null ? null : cap <= 2 ? null : cap - 1)} />
          <AppText variant="h2" testID="cap-value" accessibilityLiveRegion="polite" style={{ minWidth: 96, textAlign: 'center' }}>
            {cap === null ? t('events.preview.noLimit') : String(cap)}
          </AppText>
          <IconButton testID="cap-plus" icon="add" accessibilityLabel={t('events.create.capMore')} onPress={() => setCap(cap === null ? 10 : cap + 1)} />
        </View>
      </View>

      <View style={{ gap: space[2] }} accessibilityRole="radiogroup">
        <AppText variant="label" tone="text2">{t('events.create.visibilityLabel')}</AppText>
        {VISIBILITY.map((v) => {
          const on = draft.visibility === v;
          return (
            <PressableX key={v} testID={`vis-${v}`} accessibilityRole="radio" accessibilityState={{ selected: on }} onPress={() => set({ visibility: v })}>
              <Card style={{ borderWidth: 2, borderColor: on ? c.brandInk : c.border, borderRadius: radius.md }}>
                <AppText variant="label">{t(`events.visibility.${v}`)}</AppText>
                <AppText variant="caption" tone="text2">{t(`events.visibilityHelp.${v}`)}</AppText>
              </Card>
            </PressableX>
          );
        })}
      </View>

      <SwitchRow testID="approval" label={t('events.create.approvalLabel')} description={t('events.create.approvalHelp')} value={draft.approvalRequired} onChange={(v) => set({ approvalRequired: v })} />

      <TextField
        testID="rules"
        label={t('events.create.rulesLabel')}
        helper={t('events.create.rulesHelper')}
        value={draft.rules}
        maxLength={RULES_MAX}
        multiline
        error={touched && reasons.includes('rulesLong') ? t('events.create.reasons.rulesLong') : null}
        onChangeText={(v) => set({ rules: v })}
      />
    </WizardFrame>
  );
}
