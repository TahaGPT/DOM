/**
 * Onboarding Step 7 — Ready summary (F1.3): shows what is set up, lets the rider fix missing items,
 * and saves onboarding completion (online or queued) before routing to Home.
 */
import { useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Divider, ListItem, StatusPill, useToast } from '@/design/components';
import { getPermissionStatus, requestPermission, type PermissionStatus } from '@/lib/permissions';
import { useSession } from '@/features/auth/session';
import { completeOnboarding } from '@/features/onboarding/api';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { updateOnboardingDraft, useOnboardingStore } from '@/features/onboarding/store';
import { GlassScreen } from '@/design/glass';

export default function OnboardingReadyScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const userId = useSession((s) => s.userId);
  const draft = useOnboardingStore((s) => s.draft);

  const [locStatus, setLocStatus] = useState<PermissionStatus>('undetermined');
  const [notifStatus, setNotifStatus] = useState<PermissionStatus>('undetermined');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void Promise.all([
      getPermissionStatus('locationForeground'),
      getPermissionStatus('notifications'),
    ]).then(([loc, notif]) => {
      setLocStatus(loc);
      setNotifStatus(notif);
    });
  }, []);

  async function turnOnLocation() {
    const res = await requestPermission('locationForeground');
    setLocStatus(res);
  }

  async function turnOnNotifications() {
    const res = await requestPermission('notifications');
    setNotifStatus(res);
  }

  async function handleFinish() {
    if (!userId) return;
    setSaving(true);
    try {
      const outcome = await completeOnboarding(userId, draft);
      if (outcome === 'queued') {
        toast.show({ message: t('queue.pending'), tone: 'info' });
      }
    } finally {
      setSaving(false);
    }
  }

  function handleBack() {
    updateOnboardingDraft({ step: 'tutorial' });
    router.back();
  }

  const firstContact = draft.contacts[0];
  const hasContact = Boolean(firstContact);
  const hasBike = Boolean(draft.bike);
  const locOk = locStatus === 'granted';
  const notifOk = notifStatus === 'granted';

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-ready">
      <OnboardingHeader step={7} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[4] }}>
        <View style={{ gap: space[4] }}>
          <AppText variant="h1" accessibilityRole="header">
            {t('onboarding.ready.title')}
          </AppText>
          <AppText variant="body" tone="text2">
            {t('onboarding.ready.body')}
          </AppText>

          <Card variant="raised">
            <View style={{ gap: space[1] }}>
              <ListItem
                title={t('onboarding.ready.profileItem')}
                subtitle={draft.displayName || t('onboarding.ready.missing')}
                right={
                  <StatusPill
                    tone={draft.displayName ? 'ok' : 'caution'}
                    icon={draft.displayName ? 'check' : 'alert'}
                    label={draft.displayName ? t('onboarding.ready.doneTag') : t('onboarding.ready.missingTag')}
                  />
                }
              />
              <Divider />
              <ListItem
                title={t('onboarding.ready.bikeItem')}
                subtitle={hasBike ? `${draft.bike?.make} ${draft.bike?.model}` : t('onboarding.ready.skippedSub')}
                right={
                  <StatusPill
                    tone={hasBike ? 'ok' : 'neutral'}
                    icon={hasBike ? 'check' : 'info'}
                    label={hasBike ? t('onboarding.ready.doneTag') : t('onboarding.ready.laterTag')}
                  />
                }
              />
              <Divider />
              <ListItem
                title={t('onboarding.ready.contactItem')}
                subtitle={firstContact ? firstContact.name : t('onboarding.ready.noContactSub')}
                right={
                  <StatusPill
                    tone={hasContact ? 'ok' : 'caution'}
                    icon={hasContact ? 'check' : 'alert'}
                    label={hasContact ? t('onboarding.ready.doneTag') : t('onboarding.ready.missingTag')}
                  />
                }
              />
              <Divider />
              <ListItem
                testID="ready-location-row"
                title={t('onboarding.ready.locationItem')}
                subtitle={locOk ? t('onboarding.ready.locationOk') : t('onboarding.ready.locationOff')}
                right={
                  locOk ? (
                    <StatusPill tone="ok" icon="check" label={t('onboarding.ready.doneTag')} />
                  ) : (
                    <Button testID="ready-turn-on-location" label={t('onboarding.ready.turnOn')} size="md" variant="secondary" onPress={() => void turnOnLocation()} />
                  )
                }
              />
              <Divider />
              <ListItem
                testID="ready-notifications-row"
                title={t('onboarding.ready.notificationsItem')}
                subtitle={notifOk ? t('shell.notificationsOn') : t('shell.notificationsOff')}
                right={
                  notifOk ? (
                    <StatusPill tone="ok" icon="check" label={t('onboarding.ready.doneTag')} />
                  ) : (
                    <Button testID="ready-turn-on-notifications" label={t('onboarding.ready.turnOn')} size="md" variant="secondary" onPress={() => void turnOnNotifications()} />
                  )
                }
              />
            </View>
          </Card>
        </View>

        <Button
          testID="ready-go-home"
          label={t('onboarding.ready.goHome')}
          size="lg"
          fullWidth
          loading={saving}
          onPress={() => void handleFinish()}
        />
      </ScrollView>
    </GlassScreen>
  );
}

