/**
 * You → Safety screen (F3.2 + F3.4):
 *   - Crash detection sensitivity & toggle (Free tier)
 *   - Emergency number settings (Automatic 1122/130 vs Custom, Android auto-dial opt-in, Test call)
 *   - "How crash detection works" (including limits)
 *   - Local incident history
 */
import { Linking, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  AppText,
  Button,
  Card,
  Divider,
  Icon,
  ListItem,
  SectionHeader,
  SegmentedControl,
  Switch,
  TextField,
  useToast,
} from '@/design/components';
import { useTheme } from '@/design/theme';
import { emergencyNumber } from '@/lib/env';
import { Header } from '@/features/shell/Header';
import { useCrashSettings } from '@/features/safety/crashSettings';
import {
  useEmergencySettings,
  validateEmergencyPhone,
  type EmergencyNumberMode,
} from '@/features/safety/emergencyNumber';
import { useIncidentStore } from '@/features/safety/incidentStore';

export default function SafetySettingsScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const enabled = useCrashSettings((s) => s.enabled);
  const sensitivity = useCrashSettings((s) => s.sensitivity);
  const setEnabled = useCrashSettings((s) => s.setEnabled);
  const setSensitivity = useCrashSettings((s) => s.setSensitivity);
  const history = useIncidentStore((s) => s.history);

  const autoDialOptIn = useEmergencySettings((s) => s.autoDialOptIn);
  const mode = useEmergencySettings((s) => s.mode);
  const customNumber = useEmergencySettings((s) => s.customNumber);
  const setAutoDialOptIn = useEmergencySettings((s) => s.setAutoDialOptIn);
  const setMode = useEmergencySettings((s) => s.setMode);
  const setCustomNumber = useEmergencySettings((s) => s.setCustomNumber);

  const customError =
    mode === 'custom' && customNumber.length > 0 && !validateEmergencyPhone(customNumber)
      ? t('sos.safety.customInvalid')
      : undefined;

  const handleTestCall = () => {
    const testNum = emergencyNumber('rescue', 'PK', 'local').number;
    if (!testNum) {
      toast.show({ message: t('sos.status.noTestNumber'), tone: 'info' });
      return;
    }
    void Linking.openURL(`tel:${testNum}`);
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="safety-settings-screen">
      <Header title={t('sos.safety.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <SectionHeader title={t('sos.safety.crashSection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <AppText variant="body">{t('sos.safety.enableCrash')}</AppText>
              <Switch
                value={enabled}
                onChange={setEnabled}
                accessibilityLabel={t('sos.safety.enableCrash')}
                testID="safety-crash-toggle"
              />
            </View>
            <Divider />
            <AppText variant="caption" tone="text2">
              {t('sos.safety.sensitivityLabel')}
            </AppText>
            <SegmentedControl
              accessibilityLabel={t('sos.safety.sensitivityLabel')}
              value={sensitivity}
              onChange={(v) => setSensitivity(v as 'low' | 'medium' | 'high')}
              options={[
                { value: 'low', label: t('sos.safety.low') },
                { value: 'medium', label: t('sos.safety.medium') },
                { value: 'high', label: t('sos.safety.high') },
              ]}
            />
          </View>
        </Card>

        <SectionHeader title={t('sos.safety.emergencySection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            {Platform.OS === 'android' ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="body">{t('sos.safety.autoDialOptIn')}</AppText>
                  <Switch
                    value={autoDialOptIn}
                    onChange={setAutoDialOptIn}
                    accessibilityLabel={t('sos.safety.autoDialOptIn')}
                    testID="safety-autodial-toggle"
                  />
                </View>
                <Divider />
              </>
            ) : null}

            <AppText variant="caption" tone="text2">
              {t('sos.safety.numberModeLabel')}
            </AppText>
            <SegmentedControl
              accessibilityLabel={t('sos.safety.numberModeLabel')}
              value={mode}
              onChange={(v) => setMode(v as EmergencyNumberMode)}
              options={[
                { value: 'auto', label: t('sos.safety.modeAuto') },
                { value: 'custom', label: t('sos.safety.modeCustom') },
              ]}
            />

            {mode === 'custom' ? (
              <TextField
                testID="safety-custom-number"
                label={t('sos.safety.customNumberLabel')}
                value={customNumber}
                onChangeText={setCustomNumber}
                keyboardType="phone-pad"
                error={customError}
              />
            ) : null}

            <Button
              testID="safety-test-call"
              label={t('sos.safety.testCall')}
              variant="secondary"
              fullWidth
              onPress={handleTestCall}
            />
          </View>
        </Card>

        <SectionHeader title={t('rescueTag.title')} />
        <Card>
          <ListItem
            testID="safety-open-rescue-tag"
            title={t('rescueTag.title')}
            subtitle={t('rescueTag.safetySubtitle')}
            left={<Icon name="safe" size={20} color={c.text2} />}
            onPress={() => router.push('/settings/rescue-tag')}
          />
        </Card>

        <SectionHeader title={t('sos.safety.howItWorksTitle')} />
        <Card>
          <View style={{ gap: space[2] }}>
            <AppText variant="body" tone="text2">
              {t('sos.safety.howItWorksBody')}
            </AppText>
            <AppText variant="caption" tone="text3">
              {t('sos.safety.howItWorksLimits')}
            </AppText>
          </View>
        </Card>

        <SectionHeader title={t('sos.safety.historyTitle')} />
        <Card>
          {history.length === 0 ? (
            <AppText variant="body" tone="text2" testID="safety-history-empty">
              {t('sos.safety.historyEmpty')}
            </AppText>
          ) : (
            history.map((item, idx) => (
              <View key={item.id}>
                {idx > 0 ? <Divider /> : null}
                <View style={{ paddingVertical: space[2], gap: 2 }}>
                  <AppText variant="body">
                    {item.type === 'manual'
                      ? t('sos.safety.manualType')
                      : item.type === 'assist'
                        ? t('sos.safety.assistType')
                        : t('sos.safety.crashType')}
                    {` · ${t(`sos.safety.phase.${item.phase}`)}`}
                  </AppText>
                  <AppText variant="caption" tone="text3">
                    {new Date(item.triggeredAt).toLocaleString()}
                    {item.place ? ` · ${item.place}` : ''}
                  </AppText>
                </View>
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

