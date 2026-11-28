/**
 * Non-urgent help / Help Circle preview route: /sos/help-circle (F3.3 -> F3.6).
 * Shows LocationPreview, editable message, and sends group ping or solo Share sheet
 * without ever calling emergency services, then routes to Nearby if applicable.
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Button, TextField, useToast } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { useRideStore } from '@/features/ride/rideStore';
import { LocationPreview } from '@/features/safety/LocationPreview';
import {
  sendNonEmergencyHelp,
  type NonEmergencyHelpType,
} from '@/features/safety/nonEmergency';

const VALID_PROBLEMS = new Set<NonEmergencyHelpType>([
  'breakdown',
  'flat_tyre',
  'out_of_fuel',
  'lost',
]);

export default function HelpCircleRoute() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { problem } = useLocalSearchParams<{ problem?: string }>();
  const helpType: NonEmergencyHelpType = VALID_PROBLEMS.has(problem as NonEmergencyHelpType)
    ? (problem as NonEmergencyHelpType)
    : 'breakdown';

  const lastFix = useRideStore((s) => s.lastFix);
  const eventId = useRideStore((s) => s.eventId);

  const [message, setMessage] = useState(() =>
    t(`sos.help.defaultMsg.${helpType}`),
  );
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    setSending(true);
    const res = await sendNonEmergencyHelp({
      helpType,
      message,
      lat: lastFix?.lat ?? null,
      lng: lastFix?.lng ?? null,
      eventId,
    });
    setSending(false);
    toast.show({ message: t('sos.help.sentToast'), tone: 'success' });
    if (res.nearbyCategory) {
      router.replace(`/(tabs)/nearby?category=${res.nearbyCategory}` as never);
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="help-circle-screen">
      <Header title={t(`sos.help.${helpType === 'flat_tyre' ? 'flatTyre' : helpType === 'out_of_fuel' ? 'outOfFuel' : helpType}`)} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
        <LocationPreview fix={lastFix} />

        <TextField
          testID="help-message-input"
          label={t('sos.help.messageLabel')}
          value={message}
          onChangeText={setMessage}
          multiline
        />

        <View style={{ gap: space[2] }}>
          <Button
            testID="help-send-button"
            label={eventId ? t('sos.help.sendToGroup') : t('sos.help.shareLocation')}
            variant="primary"
            fullWidth
            loading={sending}
            onPress={() => void handleSend()}
          />
          <AppText variant="caption" tone="text3" align="center">
            {t('sos.help.noEmergencyNote')}
          </AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

