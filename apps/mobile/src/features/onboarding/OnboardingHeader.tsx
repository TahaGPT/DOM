/**
 * Onboarding step header (F1.3): Back button + "Step X of Y" visibility (N1, N3, S4) + progress bar.
 */
import { Platform, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, IconButton } from '@/design/components';

export const TOTAL_ONBOARDING_STEPS = 7;

type Props = {
  step: number;
  total?: number;
  onBack?: () => void;
};

export function OnboardingHeader({ step, total = TOTAL_ONBOARDING_STEPS, onBack }: Props) {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const pct = Math.min(100, Math.max(0, Math.round((step / total) * 100)));

  return (
    <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[2], gap: space[2] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 }}>
        {onBack ? (
          <IconButton
            testID="onboarding-back"
            icon="undo"
            accessibilityLabel={t('onboarding.back')}
            onPress={onBack}
          />
        ) : (
          <View style={{ width: 48 }} />
        )}
        <AppText testID="onboarding-progress-label" variant="caption" tone="text2" accessibilityRole="text">
          {t('onboarding.stepOf', { step, total })}
        </AppText>
        <View style={{ width: 48 }} />
      </View>
      <View
        accessibilityRole={Platform.OS === 'web' ? undefined : 'progressbar'}
        accessibilityValue={{ min: 0, max: 100, now: pct }}
        style={{ height: 4, borderRadius: radius.pill, backgroundColor: c.surface2, overflow: 'hidden' }}
      >
        <View style={{ height: 4, width: `${pct}%`, backgroundColor: c.brand, borderRadius: radius.pill }} />
      </View>
    </View>
  );
}

