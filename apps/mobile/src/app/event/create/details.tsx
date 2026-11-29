/**
 * F4.1 Step 3 — Details:
 *   Pace (Chill / Steady / Spirited with safe legal-limits descriptions),
 *   Bike class, Capacity stepper ("No limit" default), Visibility (3 radio cards),
 *   Approval switch, Rules (<= 500 chars).
 */
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  AppText,
  Button,
  Card,
  Divider,
  SectionHeader,
  SegmentedControl,
  Switch,
  TextField,
} from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { SummaryCard } from '@/features/events/SummaryCard';
import {
  MAX_RULES_LENGTH,
  useEventCreateStore,
  type EventBikeClass,
  type EventPace,
  type EventVisibility,
} from '@/features/events/createStore';

const BIKE_CLASSES: EventBikeClass[] = ['any', '70cc', '125cc', '150cc', 'big'];
const VISIBILITIES: EventVisibility[] = ['public', 'unlisted', 'private'];

export default function EventCreateDetailsScreen() {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const draft = useEventCreateStore((s) => s.draft);
  const patchDraft = useEventCreateStore((s) => s.patchDraft);

  const stepCapacity = (delta: number) => {
    const current = draft.capacity ?? 10;
    const next = Math.max(2, current + delta);
    patchDraft({ capacity: next });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-create-details">
      <Header title={t('events.step3Title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <SummaryCard draft={draft} />

        <SectionHeader title={t('events.paceSection')} />
        <Card>
          <View style={{ gap: space[2] }}>
            <SegmentedControl
              accessibilityLabel={t('events.paceLabel')}
              value={draft.pace}
              onChange={(v) => patchDraft({ pace: v as EventPace })}
              options={[
                { value: 'chill', label: t('events.pace.chill') },
                { value: 'steady', label: t('events.pace.steady') },
                { value: 'spirited', label: t('events.pace.spirited') },
              ]}
            />
            <AppText variant="caption" tone="text2">
              {t(`events.paceDesc.${draft.pace}`)}
            </AppText>
          </View>
        </Card>

        <SectionHeader title={t('events.bikeClassSection')} />
        <Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
            {BIKE_CLASSES.map((cls) => {
              const selected = draft.bikeClass === cls;
              return (
                <TouchableOpacity
                  key={cls}
                  testID={`event-bike-class-${cls}`}
                  onPress={() => patchDraft({ bikeClass: cls })}
                  style={{
                    paddingVertical: space[2],
                    paddingHorizontal: space[3],
                    borderRadius: radius.pill,
                    backgroundColor: selected ? c.brand : c.surface2,
                    borderWidth: 1,
                    borderColor: selected ? c.brand : c.border,
                  }}
                >
                  <AppText variant="label" tone={selected ? 'onBrand' : 'text1'}>
                    {t(`events.bikeClass.${cls}`)}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        <SectionHeader title={t('events.capacitySection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="body">
                {draft.capacity === null
                  ? t('events.noLimit')
                  : t('events.capacityCount', { count: draft.capacity })}
              </AppText>
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                <Button label="-" variant="secondary" onPress={() => stepCapacity(-2)} />
                <Button label="+" variant="secondary" onPress={() => stepCapacity(2)} />
                {draft.capacity !== null ? (
                  <Button
                    label={t('events.noLimit')}
                    variant="ghost"
                    onPress={() => patchDraft({ capacity: null })}
                  />
                ) : null}
              </View>
            </View>
            <Divider />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="body">{t('events.requiresApprovalLabel')}</AppText>
              <Switch
                testID="event-approval-toggle"
                value={draft.requiresApproval}
                onChange={(requiresApproval) => patchDraft({ requiresApproval })}
                accessibilityLabel={t('events.requiresApprovalLabel')}
              />
            </View>
          </View>
        </Card>

        <SectionHeader title={t('events.visibilitySection')} />
        <Card>
          <View style={{ gap: space[2] }}>
            {VISIBILITIES.map((vis) => {
              const selected = draft.visibility === vis;
              return (
                <TouchableOpacity
                  key={vis}
                  testID={`event-visibility-${vis}`}
                  onPress={() => patchDraft({ visibility: vis })}
                  style={{
                    padding: space[3],
                    borderRadius: radius.md,
                    borderWidth: 1,
                    borderColor: selected ? c.brand : c.border,
                    backgroundColor: selected ? c.brandTint : c.surface2,
                    gap: 2,
                  }}
                >
                  <AppText variant="label" tone={selected ? 'brandInk' : 'text1'}>
                    {t(`events.visibility.${vis}`)}
                  </AppText>
                  <AppText variant="caption" tone="text2">
                    {t(`events.visibilityDesc.${vis}`)}
                  </AppText>
                </TouchableOpacity>
              );
            })}
          </View>
        </Card>

        <SectionHeader title={t('events.rulesSection')} />
        <Card>
          <TextField
            testID="event-rules-input"
            label={t('events.rulesLabel')}
            placeholder={t('events.rulesPlaceholder')}
            value={draft.rules}
            onChangeText={(rules) => patchDraft({ rules })}
            multiline
            maxLength={MAX_RULES_LENGTH}
            helper={`${draft.rules.length}/${MAX_RULES_LENGTH}`}
          />
        </Card>

        <Button
          testID="event-details-next"
          label={t('events.nextReview')}
          variant="primary"
          fullWidth
          onPress={() => router.push('/event/create/review')}
        />
      </ScrollView>
    </SafeAreaView>
  );
}
