/**
 * Onboarding Step 6 — RideMode gesture practice (F1.3 → upgraded in F2.3).
 * Uses the shared GestureTutorial component with interactive practice cards.
 */
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/design/theme';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { updateOnboardingDraft, useOnboardingStore } from '@/features/onboarding/store';
import { GestureTutorial } from '@/features/ridemode/gestures/Tutorial';

export default function OnboardingTutorialScreen() {
  const { colors: c } = useTheme();
  const draft = useOnboardingStore((s) => s.draft);

  function goReady(practiced: string[]) {
    updateOnboardingDraft({ practicedGestures: practiced, step: 'ready' });
    router.push('/(onboarding)/ready');
  }

  function handleBack() {
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-tutorial">
      <OnboardingHeader step={6} onBack={handleBack} />
      <GestureTutorial
        initialPracticed={draft.practicedGestures}
        onPractice={(practiced) => updateOnboardingDraft({ practicedGestures: practiced })}
        onFinish={goReady}
        onSkip={goReady}
      />
    </SafeAreaView>
  );
}
