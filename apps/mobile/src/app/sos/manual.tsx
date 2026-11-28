/**
 * Manual SOS hold-to-send screen (F1.6 target for SosPill; full dispatch & help menu arrive in F3.2/F3.3).
 * Uses HoldButton (3 s constraint) so pocket taps never trigger an emergency alert, and resolves any emergency
 * number strictly through emergencyNumber().
 */
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { emergencyNumber } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, SosButton, StatusPill, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';

export default function ManualSosScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const rescue = emergencyNumber('rescue');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="sos-manual-screen">
      <Header title={t('sos.label')} showBack hideSos />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space[6], gap: space[6] }}>
        <AppText variant="h1" align="center" accessibilityRole="header">
          {t('sos.manualTitle')}
        </AppText>

        <SosButton
          variant="ride"
          testID="sos-hold-button"
          onCancel={() => toast.show({ message: t('sos.released'), tone: 'info' })}
          onHoldComplete={() =>
            toast.show({
              message: rescue.number
                ? t('sos.previewDispatch', { number: rescue.number })
                : t('sos.previewDispatchNoNumber'),
              tone: 'info',
            })
          }
        />

        <AppText variant="body" tone="text2" align="center">
          {rescue.number
            ? t('sos.manualBody', { number: rescue.number })
            : t('sos.manualBodyNoNumber')}
        </AppText>

        {rescue.isTest && rescue.number ? (
          <StatusPill
            testID="sos-test-number"
            tone="caution"
            icon="alert"
            label={t('sos.testNumberNote', { number: rescue.number })}
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

