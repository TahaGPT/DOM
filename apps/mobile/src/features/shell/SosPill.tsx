/**
 * Global SOS pill (F1.6): sits in the header of every non-RideMode screen.
 * Opens the hold-to-send screen (/sos/manual) — NEVER dispatches an emergency alert directly.
 */
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { SosButton } from '@/design/components';

export function SosPill({ testID = 'sos-pill' }: { testID?: string }) {
  const { t } = useTranslation();
  return (
    <SosButton
      variant="pill"
      testID={testID}
      accessibilityHint={t('sos.pillAccessHint')}
      onPress={() => router.push('/sos/manual')}
    />
  );
}

