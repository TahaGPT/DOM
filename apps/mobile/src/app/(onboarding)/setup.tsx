/**
 * Onboarding entry & resume router (F1.3): reads the persisted step from kv and resumes there.
 * Keeps `setup` as the route target for the auth route guard (src/features/auth/routeGuard.ts).
 */
import { useEffect } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { useTheme } from '@/design/theme';
import { applicableOnboardingPermissions } from '@/lib/permissions';
import { useSession } from '@/features/auth/session';
import { loadOnboardingDraft, stepRoute } from '@/features/onboarding/store';

export default function OnboardingEntry() {
  const { colors: c } = useTheme();
  const userId = useSession((s) => s.userId);

  useEffect(() => {
    const draft = loadOnboardingDraft(userId);
    const kinds = applicableOnboardingPermissions(Platform.OS);
    const target = stepRoute(draft.step, kinds, draft.permissionIndex);
    router.replace(target as never);
  }, [userId]);

  return <View testID="onboarding-screen" style={{ flex: 1, backgroundColor: c.bg }} />;
}
