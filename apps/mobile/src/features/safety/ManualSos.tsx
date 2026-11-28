/**
 * Manual SOS & Help Menu view (F3.3):
 *   - 3 s HoldButton (SosButton variant="ride"): release < 3 s cancels with no dispatch;
 *     hold >= 3 s dispatches immediately (`dispatchNow`, no 30 s countdown).
 *   - Stationary (< 5 km/h) HelpMenu below for emergency vs non-urgent help.
 */
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { emergencyNumber } from '@/lib/env';
import { AppText, SosButton, StatusPill, useToast } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { HelpMenu } from './HelpMenu';
import type { EmergencyHelpType, NonEmergencyHelpType } from './nonEmergency';

export type ManualSosProps = {
  speedKmh: number;
  onDispatchSos: (source: 'hold' | EmergencyHelpType) => void | Promise<void>;
  onOpenNonUrgent: (type: NonEmergencyHelpType) => void;
};

export function ManualSos({ speedKmh, onDispatchSos, onOpenNonUrgent }: ManualSosProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const rescue = emergencyNumber('rescue');

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="sos-manual-screen">
      <Header title={t('sos.label')} showBack hideSos />
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: space[6],
          gap: space[5],
        }}
      >
        <AppText variant="h1" align="center" accessibilityRole="header">
          {t('sos.manualTitle')}
        </AppText>

        <SosButton
          variant="ride"
          testID="sos-hold-button"
          onCancel={() => toast.show({ message: t('sos.released'), tone: 'info' })}
          onHoldComplete={() => void onDispatchSos('hold')}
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

        <View style={{ width: '100%', marginTop: space[2] }}>
          <HelpMenu
            speedKmh={speedKmh}
            onEmergency={(type) => void onDispatchSos(type)}
            onNonUrgent={onOpenNonUrgent}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

