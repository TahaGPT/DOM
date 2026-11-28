/**
 * Gesture Settings screen (F2.3).
 * Sensitivity (Standard / Gloves), Show action buttons, Left-handed mirror,
 * Pro-gated gesture re-mapping, and Replay tutorial.
 */
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Card,
  SectionHeader,
  SegmentedControl,
  SwitchRow,
  useToast,
} from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useGestureSettings } from '@/features/ridemode/gestures/settingsStore';
import {
  DEFAULT_GESTURE_MAP,
  GESTURE_ACTIONS,
  type ActionId,
} from '@/features/ridemode/gestures/actions';
import type { GestureId, SensitivityMode } from '@/features/ridemode/gestures/thresholds';

const GESTURE_IDS: readonly GestureId[] = ['doubleTap', 'swipeUp', 'swipeDown', 'swipeLeft', 'swipeRight'];
const ACTION_IDS: readonly ActionId[] = ['speakStatus', 'quickFind', 'regroup', 'panelPrev', 'panelNext'];

export default function GestureSettingsScreen() {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const toast = useToast();

  const {
    sensitivity,
    showActionButtons,
    leftHandedMirror,
    customMappings,
    isPro,
    setSensitivity,
    setShowActionButtons,
    setLeftHandedMirror,
    setCustomMapping,
    resetMappings,
  } = useGestureSettings();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="gesture-settings-screen">
      <Header title={t('gestures.settings.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[12] }}>
        <SectionHeader title={t('gestures.settings.sensitivityTitle')} />
        <Card>
          <View style={{ gap: space[2] }}>
            <SegmentedControl
              accessibilityLabel={t('gestures.settings.sensitivityTitle')}
              value={sensitivity}
              onChange={(v) => setSensitivity(v as SensitivityMode)}
              options={[
                { value: 'standard', label: t('gestures.settings.standard') },
                { value: 'gloves', label: t('gestures.settings.gloves') },
              ]}
            />
            <AppText variant="caption" tone="text2">
              {t('gestures.settings.sensitivityDesc')}
            </AppText>
          </View>
        </Card>

        <SectionHeader title={t('gestures.settings.accessibilityTitle')} />
        <Card>
          <View style={{ gap: space[2] }}>
            <SwitchRow
              label={t('gestures.settings.showButtons')}
              description={t('gestures.settings.showButtonsDesc')}
              value={showActionButtons}
              onChange={setShowActionButtons}
              testID="switch-show-buttons"
            />
            <SwitchRow
              label={t('gestures.settings.leftMirror')}
              description={t('gestures.settings.leftMirrorDesc')}
              value={leftHandedMirror}
              onChange={setLeftHandedMirror}
              testID="switch-left-mirror"
            />
          </View>
        </Card>

        <SectionHeader title={t('gestures.settings.remapTitle')} />
        <Card>
          <View style={{ gap: space[3] }}>
            {!isPro && (
              <AppText variant="caption" tone="text2" testID="remap-pro-badge">
                {t('gestures.settings.proOnly')}
              </AppText>
            )}
            {GESTURE_IDS.map((gId) => {
              const currentAction = (isPro && customMappings[gId]) || DEFAULT_GESTURE_MAP[gId];
              return (
                <View
                  key={gId}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}
                >
                  <AppText variant="body">{t(`gestures.names.${gId}`)}</AppText>
                  {isPro ? (
                    <Button
                      label={t(GESTURE_ACTIONS[currentAction].labelKey)}
                      variant="secondary"
                      size="md"
                      onPress={() => {
                        const idx = ACTION_IDS.indexOf(currentAction);
                        const next = ACTION_IDS[(idx + 1) % ACTION_IDS.length]!;
                        if (!setCustomMapping(gId, next)) {
                          toast.show({ message: t('gestures.settings.proOnly'), tone: 'info' });
                        }
                      }}
                      testID={`remap-${gId}`}
                    />
                  ) : (
                    <Button
                      label={t(GESTURE_ACTIONS[currentAction].labelKey)}
                      variant="secondary"
                      size="md"
                      disabled
                      disabledReason={t('gestures.settings.proOnly')}
                      onPress={() => toast.show({ message: t('gestures.settings.proOnly'), tone: 'info' })}
                      testID={`remap-${gId}`}
                    />
                  )}
                </View>
              );
            })}
            {isPro && (
              <Button
                label={t('gestures.settings.resetMappings')}
                variant="ghost"
                size="md"
                onPress={resetMappings}
              />
            )}
          </View>
        </Card>

        <Button
          label={t('gestures.settings.replayTutorial')}
          variant="secondary"
          fullWidth
          onPress={() => router.push('/(onboarding)/tutorial')}
          testID="replay-tutorial-btn"
        />
      </ScrollView>
    </SafeAreaView>
  );
}

