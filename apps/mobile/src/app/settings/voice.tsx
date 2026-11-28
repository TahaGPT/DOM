/**
 * Voice Settings screen (F2.4).
 * Configure spoken feedback on/off, language (en / ur), speech rate,
 * panel name announcements, and convoy gap alert scope.
 */
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Card,
  SectionHeader,
  SegmentedControl,
  SwitchRow,
} from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useVoiceSettings, type GapAlertScope } from '@/features/voice/settingsStore';

export default function VoiceSettingsScreen() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const {
    enabled,
    language,
    rate,
    announcePanelNames,
    gapAlertScope,
    setEnabled,
    setLanguage,
    setRate,
    setAnnouncePanelNames,
    setGapAlertScope,
  } = useVoiceSettings();

  const rateKey = rate <= 0.85 ? 'slow' : rate >= 1.15 ? 'fast' : 'normal';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="voice-settings-screen">
      <Header title={t('voice.settings.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}>
        <SectionHeader title={t('voice.settings.general')} />
        <Card>
          <View style={{ gap: space[2] }}>
            <SwitchRow
              label={t('voice.settings.enabled')}
              description={t('voice.settings.enabledDesc')}
              value={enabled}
              onChange={setEnabled}
              testID="switch-voice-enabled"
            />
            <SwitchRow
              label={t('voice.settings.announcePanels')}
              description={t('voice.settings.announcePanelsDesc')}
              value={announcePanelNames}
              onChange={setAnnouncePanelNames}
              testID="switch-announce-panels"
            />
          </View>
        </Card>

        <SectionHeader title={t('voice.settings.languageTitle')} />
        <Card>
          <SegmentedControl
            accessibilityLabel={t('voice.settings.languageTitle')}
            value={language}
            onChange={(v) => setLanguage(v as 'en' | 'ur')}
            options={[
              { value: 'en', label: 'English' },
              { value: 'ur', label: 'اردو' },
            ]}
          />
        </Card>

        <SectionHeader title={t('voice.settings.rateTitle')} />
        <Card>
          <SegmentedControl
            accessibilityLabel={t('voice.settings.rateTitle')}
            value={rateKey}
            onChange={(v) => setRate(v === 'slow' ? 0.8 : v === 'fast' ? 1.25 : 1.0)}
            options={[
              { value: 'slow', label: t('voice.settings.rateSlow') },
              { value: 'normal', label: t('voice.settings.rateNormal') },
              { value: 'fast', label: t('voice.settings.rateFast') },
            ]}
          />
        </Card>

        <SectionHeader title={t('voice.settings.gapScopeTitle')} />
        <Card>
          <View style={{ gap: space[2] }}>
            <SegmentedControl
              accessibilityLabel={t('voice.settings.gapScopeTitle')}
              value={gapAlertScope}
              onChange={(v) => setGapAlertScope(v as GapAlertScope)}
              options={[
                { value: 'me', label: t('voice.settings.scopeMe') },
                { value: 'leadSweep', label: t('voice.settings.scopeLeadSweep') },
                { value: 'everyone', label: t('voice.settings.scopeEveryone') },
              ]}
            />
            <AppText variant="caption" tone="text2">
              {t('voice.settings.gapScopeDesc')}
            </AppText>
          </View>
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

