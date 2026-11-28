/**
 * Onboarding Step 4 — Permission primer screens (F1.3).
 * Every OS prompt is preceded by a plain-language primer explaining what it is used for,
 * what it is NOT used for, and (when denied) the consequence + an Open Settings button.
 * Denied permissions never block finishing onboarding.
 */
import { useEffect, useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, StatusPill, type IconName } from '@/design/components';
import {
  applicableOnboardingPermissions,
  getPermissionStatus,
  openAppSettings,
  requestPermission,
  type PermissionKind,
  type PermissionStatus,
} from '@/lib/permissions';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { stepRoute, updateOnboardingDraft, useOnboardingStore } from '@/features/onboarding/store';

const PERM_ICONS: Record<PermissionKind, IconName> = {
  locationForeground: 'location',
  locationBackground: 'route',
  motion: 'alert',
  notifications: 'bell',
  callPhone: 'sos',
  contacts: 'convoy',
};

function normalizeKind(raw: string | string[] | undefined): PermissionKind {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const valid: PermissionKind[] = [
    'locationForeground',
    'locationBackground',
    'motion',
    'notifications',
    'callPhone',
    'contacts',
  ];
  return valid.includes(val as PermissionKind) ? (val as PermissionKind) : 'locationForeground';
}

export default function PermissionPrimerScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const params = useLocalSearchParams<{ kind?: string }>();
  const kind = normalizeKind(params.kind);
  const draft = useOnboardingStore((s) => s.draft);

  const kinds = applicableOnboardingPermissions(Platform.OS);
  const currentIdx = Math.max(0, kinds.indexOf(kind));
  const [status, setStatus] = useState<PermissionStatus>(draft.permissionStatuses[kind] ?? 'undetermined');
  const [requesting, setRequesting] = useState(false);

  useEffect(() => {
    void getPermissionStatus(kind).then((s) => setStatus(s));
  }, [kind]);

  function advance() {
    const nextIdx = currentIdx + 1;
    if (nextIdx < kinds.length) {
      updateOnboardingDraft({ step: 'permissions', permissionIndex: nextIdx });
      router.push(stepRoute('permissions', kinds, nextIdx) as never);
    } else {
      updateOnboardingDraft({ step: 'crash' });
      router.push('/(onboarding)/crash');
    }
  }

  function handleBack() {
    if (currentIdx > 0) {
      const prevIdx = currentIdx - 1;
      updateOnboardingDraft({ step: 'permissions', permissionIndex: prevIdx });
    } else {
      updateOnboardingDraft({ step: 'contacts' });
    }
    router.back();
  }

  async function handleAllow() {
    setRequesting(true);
    const nextStatus = await requestPermission(kind);
    setStatus(nextStatus);
    updateOnboardingDraft({
      permissionStatuses: { ...draft.permissionStatuses, [kind]: nextStatus },
    });
    setRequesting(false);
    if (nextStatus === 'granted') {
      advance();
    }
  }

  const denied = status === 'denied';
  const granted = status === 'granted';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID={`permission-primer-${kind}`}>
      <OnboardingHeader step={4} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[4] }}>
        <View style={{ gap: space[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
            <Icon name={PERM_ICONS[kind]} size={32} color={c.brandInk} />
            <StatusPill
              testID={`permission-status-${kind}`}
              tone={granted ? 'ok' : denied ? 'sos' : 'info'}
              icon={granted ? 'check' : denied ? 'alert' : 'info'}
              label={t(`onboarding.permissions.status.${status}`)}
            />
          </View>

          <AppText variant="h1" accessibilityRole="header">
            {t(`onboarding.permissions.${kind}.title`)}
          </AppText>

          <Card variant="raised">
            <View style={{ gap: space[3] }}>
              <AppText variant="body" tone="text1">
                {t(`onboarding.permissions.${kind}.usedFor`)}
              </AppText>
              <AppText variant="body" tone="text2">
                {t(`onboarding.permissions.${kind}.notUsedFor`)}
              </AppText>
              {kind === 'locationBackground' ? (
                <AppText variant="label" tone="brandInk">
                  {Platform.OS === 'ios'
                    ? t('onboarding.permissions.locationBackground.hintIos')
                    : t('onboarding.permissions.locationBackground.hintAndroid')}
                </AppText>
              ) : null}
            </View>
          </Card>

          {denied ? (
            <Card testID={`permission-denied-${kind}`}>
              <View style={{ gap: space[3] }}>
                <AppText variant="body" tone="sosInk" accessibilityRole="alert">
                  {t(`onboarding.permissions.${kind}.deniedConsequence`)}
                </AppText>
                <Button
                  testID="permission-open-settings"
                  label={t('onboarding.permissions.openSettings')}
                  variant="secondary"
                  icon="settings"
                  onPress={() => void openAppSettings()}
                />
              </View>
            </Card>
          ) : null}
        </View>

        <View style={{ gap: space[3] }}>
          {!denied ? (
            <Button
              testID="permission-allow"
              label={granted ? t('onboarding.continue') : t('onboarding.permissions.allow')}
              size="lg"
              fullWidth
              loading={requesting}
              onPress={granted ? advance : () => void handleAllow()}
            />
          ) : null}
          <Button
            testID="permission-not-now"
            label={denied ? t('onboarding.permissions.continueAnyway') : t('onboarding.permissions.notNow')}
            variant={denied ? 'primary' : 'ghost'}
            size={denied ? 'lg' : 'md'}
            fullWidth
            onPress={advance}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

