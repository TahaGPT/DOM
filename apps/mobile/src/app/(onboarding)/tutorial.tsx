/**
 * Onboarding Step 6 — RideMode gesture practice (F1.3).
 * Static v1 (to be upgraded with the F2.3 gesture engine later): 5 gesture cards with interactive
 * practice targets confirming each gesture ("Nice — that's Regroup").
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { haptic } from '@/design/haptics';
import { AppText, Button, Card, Icon, StatusPill, type IconName } from '@/design/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { updateOnboardingDraft, useOnboardingStore } from '@/features/onboarding/store';

type GestureCard = {
  id: string;
  icon: IconName;
  arrow: string;
};

const GESTURES: readonly GestureCard[] = [
  { id: 'regroup', icon: 'convoy', arrow: '↓' },
  { id: 'hazard', icon: 'alert', arrow: '↑' },
  { id: 'help', icon: 'mechanic', arrow: '2×' },
  { id: 'voice', icon: 'live', arrow: '↔' },
  { id: 'sos', icon: 'sos', arrow: '3s' },
];

export default function OnboardingTutorialScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const draft = useOnboardingStore((s) => s.draft);
  const [practiced, setPracticed] = useState<string[]>(draft.practicedGestures);

  function practice(id: string) {
    haptic.success();
    if (practiced.includes(id)) return;
    const next = [...practiced, id];
    setPracticed(next);
    updateOnboardingDraft({ practicedGestures: next });
  }

  function goReady() {
    updateOnboardingDraft({ practicedGestures: practiced, step: 'ready' });
    router.push('/(onboarding)/ready');
  }

  function handleBack() {
    updateOnboardingDraft({ practicedGestures: practiced, step: 'crash' });
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-tutorial">
      <OnboardingHeader step={6} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ padding: space[6], gap: space[4], paddingBottom: space[12] }}>
        <AppText variant="h1" accessibilityRole="header">
          {t('onboarding.tutorial.title')}
        </AppText>
        <AppText variant="body" tone="text2">
          {t('onboarding.tutorial.body')}
        </AppText>

        {GESTURES.map((g) => {
          const done = practiced.includes(g.id);
          return (
            <Card key={g.id} variant={done ? 'glow' : 'raised'} testID={`gesture-card-${g.id}`}>
              <View style={{ gap: space[3] }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                    <Icon name={g.icon} size={22} color={c.brandInk} />
                    <AppText variant="h2">{`${g.arrow}  ${t(`onboarding.tutorial.items.${g.id}.title`)}`}</AppText>
                  </View>
                  {done ? (
                    <StatusPill
                      testID={`gesture-done-${g.id}`}
                      tone="ok"
                      icon="check"
                      label={t(`onboarding.tutorial.items.${g.id}.confirmed`)}
                    />
                  ) : null}
                </View>
                <AppText variant="body" tone="text2">
                  {t(`onboarding.tutorial.items.${g.id}.hint`)}
                </AppText>
                <Button
                  testID={`gesture-practice-${g.id}`}
                  label={done ? t('onboarding.tutorial.practicedAgain') : t('onboarding.tutorial.tryIt')}
                  variant={done ? 'secondary' : 'primary'}
                  size="md"
                  onPress={() => practice(g.id)}
                />
              </View>
            </Card>
          );
        })}

        <View style={{ gap: space[3], marginTop: space[2] }}>
          <Button testID="tutorial-finish" label={t('onboarding.tutorial.finish')} size="lg" fullWidth onPress={goReady} />
          <Button testID="tutorial-skip" label={t('onboarding.tutorial.skip')} variant="ghost" fullWidth onPress={goReady} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

