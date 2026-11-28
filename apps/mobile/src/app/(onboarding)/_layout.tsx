/** Onboarding stack layout (F1.3): loads the persisted draft for the signed-in rider. */
import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { useTheme } from '@/design/theme';
import { useSession } from '@/features/auth/session';
import { loadOnboardingDraft } from '@/features/onboarding/store';

export default function OnboardingLayout() {
  const { colors: c } = useTheme();
  const userId = useSession((s) => s.userId);

  useEffect(() => {
    loadOnboardingDraft(userId);
  }, [userId]);

  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }} />;
}

