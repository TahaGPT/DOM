/**
 * You → Safety screen (F3.2):
 *   - Crash detection sensitivity & toggle (Free tier)
 *   - "How crash detection works" (including limits)
 *   - Local incident history
 */
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Card, Divider, SectionHeader, SegmentedControl, Switch } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { useCrashSettings } from '@/features/safety/crashSettings';
import { useIncidentStore } from '@/features/safety/incidentStore';

export default function SafetySettingsScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const enabled = useCrashSettings((s) => s.enabled);
  const sensitivity = useCrashSettings((s) => s.sensitivity);
  const setEnabled = useCrashSettings((s) => s.setEnabled);
  const setSensitivity = useCrashSettings((s) => s.setSensitivity);
  const history = useIncidentStore((s) => s.history);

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

