/**
 * Onboarding Step 5 — Crash detection & Android auto-dial opt-in (F1.3).
 * - Explains the pipeline (impact -> speed drop -> stillness -> 30 s countdown -> alerts)
 *   and its limits ("DOM can't contact hospitals directly").
 * - Crash detection defaults ON.
 * - Auto-dial defaults OFF (explicit opt-in) and is Android-only (hidden on iOS with an explanation).
 */
import { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { emergencyNumber } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Card, SegmentedControl, StatusPill, SwitchRow, Button } from '@/design/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import {
  type CrashSensitivity,
  updateOnboardingDraft,
  useOnboardingStore,
} from '@/features/onboarding/store';

export default function OnboardingCrashScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const draft = useOnboardingStore((s) => s.draft);

  const [crashEnabled, setCrashEnabled] = useState(draft.crashDetectionEnabled);
  const [sensitivity, setSensitivity] = useState<CrashSensitivity>(draft.sensitivity);
  const [autoDial, setAutoDial] = useState(Platform.OS === 'android' ? draft.autoDialEnabled : false);

  const em = emergencyNumber('rescue');
  const displayNumber = em.number ?? (em.isTest ? 'TEST' : '1122');

  function handleContinue() {
    updateOnboardingDraft({
      crashDetectionEnabled: crashEnabled,
      sensitivity,
      autoDialEnabled: Platform.OS === 'android' ? autoDial : false,
      step: 'tutorial',
    });
    router.push('/(onboarding)/tutorial');
  }

  function handleBack() {
    updateOnboardingDraft({
      crashDetectionEnabled: crashEnabled,
      sensitivity,
      autoDialEnabled: Platform.OS === 'android' ? autoDial : false,
      step: 'permissions',
    });
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-crash">
      <OnboardingHeader step={5} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[4] }}>
        <View style={{ gap: space[4] }}>
          <AppText variant="h1" accessibilityRole="header">
            {t('onboarding.crash.title')}
          </AppText>

          <Card variant="raised">
            <View style={{ gap: space[2] }}>
              <AppText variant="label">{t('onboarding.crash.howItWorksTitle')}</AppText>
              <AppText variant="body" tone="text2">
                {t('onboarding.crash.howItWorksBody')}
              </AppText>
              <StatusPill tone="info" icon="info" label={t('onboarding.crash.limitNote')} />
            </View>
          </Card>

          <Card>
            <View style={{ gap: space[4] }}>
              <SwitchRow
                testID="crash-detection-toggle"
                label={t('onboarding.crash.toggleLabel')}
                description={t('onboarding.crash.toggleDesc')}
                value={crashEnabled}
                onChange={setCrashEnabled}
              />

              <View style={{ gap: space[2] }}>
                <AppText variant="label">{t('onboarding.crash.sensitivityLabel')}</AppText>
                <SegmentedControl
                  accessibilityLabel={t('onboarding.crash.sensitivityLabel')}
                  value={sensitivity}
                  onChange={(v) => setSensitivity(v as CrashSensitivity)}
                  options={[
                    { value: 'low', label: t('onboarding.crash.low') },
                    { value: 'medium', label: t('onboarding.crash.medium') },
                    { value: 'high', label: t('onboarding.crash.high') },
                  ]}
                />
              </View>

              {Platform.OS === 'android' ? (
                <View style={{ gap: space[2] }} testID="auto-dial-android-section">
                  <SwitchRow
                    testID="auto-dial-toggle"
                    label={t('onboarding.crash.autoDialLabel', { number: displayNumber })}
                    description={t('onboarding.crash.autoDialDesc')}
                    value={autoDial}
                    onChange={setAutoDial}
                  />
                  {em.isTest && em.number ? (
                    <AppText variant="caption" tone="cautionInk">
                      {t('sos.testNumberNote', { number: em.number })}
                    </AppText>
                  ) : null}
                </View>
              ) : (
                <AppText testID="auto-dial-ios-note" variant="caption" tone="text2">
                  {t('onboarding.crash.iosAutoDialNote')}
                </AppText>
              )}
            </View>
          </Card>
        </View>

        <Button
          testID="crash-continue"
          label={t('onboarding.continue')}
          size="lg"
          fullWidth
          onPress={handleContinue}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

