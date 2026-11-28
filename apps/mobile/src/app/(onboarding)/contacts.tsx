/**
 * Onboarding Step 3 — Emergency contacts (F1.3): phone-book picker or manual PK entry.
 * Skipping shows a safety warning dialog with effect-named buttons ([Add contact] [Skip anyway]).
 */
import { useState } from 'react';
import { Platform, ScrollView, View } from 'react-native';
import * as Contacts from 'expo-contacts';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Dialog, IconButton, ListItem, TextField } from '@/design/components';
import { applicableOnboardingPermissions, requestPermission } from '@/lib/permissions';
import { parsePkMobile } from '@/features/auth/phone';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import {
  type EmergencyContactDraft,
  stepRoute,
  updateOnboardingDraft,
  useOnboardingStore,
} from '@/features/onboarding/store';

export default function OnboardingContacts() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const draft = useOnboardingStore((s) => s.draft);

  const [contacts, setContacts] = useState<EmergencyContactDraft[]>(draft.contacts);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [skipDialogOpen, setSkipDialogOpen] = useState(false);

  function addManualContact() {
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(t('onboarding.contacts.nameRequired'));
      return;
    }
    const parsed = parsePkMobile(phone);
    if (!parsed.ok) {
      setError(t('auth.phone.invalid'));
      return;
    }
    if (contacts.some((item) => item.phone === parsed.e164)) {
      setError(t('onboarding.contacts.duplicate'));
      return;
    }
    const next: EmergencyContactDraft[] = [
      ...contacts,
      { id: `${Date.now()}-${contacts.length}`, name: trimmedName, phone: parsed.e164 },
    ];
    setContacts(next);
    updateOnboardingDraft({ contacts: next, contactsSkipped: false });
    setName('');
    setPhone('');
    setError(null);
  }

  async function pickFromPhoneBook() {
    const status = await requestPermission('contacts');
    if (status !== 'granted') {
      setError(t('onboarding.contacts.permissionDenied'));
      return;
    }
    try {
      const picked = await Contacts.presentContactPickerAsync();
      if (!picked) return;
      const rawNum = picked.phoneNumbers?.[0]?.number ?? '';
      const parsed = parsePkMobile(rawNum);
      if (!parsed.ok) {
        setName(picked.name ?? '');
        setPhone(rawNum);
        setError(t('auth.phone.invalid'));
        return;
      }
      if (contacts.some((item) => item.phone === parsed.e164)) return;
      const next: EmergencyContactDraft[] = [
        ...contacts,
        { id: `${Date.now()}-${contacts.length}`, name: picked.name || parsed.e164, phone: parsed.e164 },
      ];
      setContacts(next);
      updateOnboardingDraft({ contacts: next, contactsSkipped: false });
      setError(null);
    } catch {
      setError(t('onboarding.contacts.pickerUnavailable'));
    }
  }

  function removeContact(id: string) {
    const next = contacts.filter((item) => item.id !== id);
    setContacts(next);
    updateOnboardingDraft({ contacts: next });
  }

  function goNext(skipped: boolean) {
    const kinds = applicableOnboardingPermissions(Platform.OS);
    updateOnboardingDraft({ contacts, contactsSkipped: skipped, step: 'permissions', permissionIndex: 0 });
    router.push(stepRoute('permissions', kinds, 0) as never);
  }

  function handleBack() {
    updateOnboardingDraft({ contacts, step: 'bike' });
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-contacts">
      <OnboardingHeader step={3} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[4] }}>
        <View style={{ gap: space[4] }}>
          <AppText variant="h1" accessibilityRole="header">
            {t('onboarding.contacts.title')}
          </AppText>
          <AppText variant="body" tone="text2">
            {t('onboarding.contacts.body')}
          </AppText>

          {Platform.OS !== 'web' ? (
            <Button
              testID="contacts-pick-phonebook"
              label={t('onboarding.contacts.pickFromBook')}
              variant="secondary"
              icon="convoy"
              fullWidth
              onPress={() => void pickFromPhoneBook()}
            />
          ) : null}

          <Card>
            <View style={{ gap: space[3] }}>
              <TextField
                testID="contact-name-input"
                label={t('onboarding.contacts.nameLabel')}
                placeholder={t('onboarding.contacts.namePlaceholder')}
                value={name}
                onChangeText={(v) => {
                  setName(v);
                  if (error) setError(null);
                }}
              />
              <TextField
                testID="contact-phone-input"
                label={t('auth.phone.label')}
                placeholder={t('auth.phone.placeholder')}
                value={phone}
                keyboardType="phone-pad"
                error={error ?? undefined}
                onChangeText={(v) => {
                  setPhone(v);
                  if (error) setError(null);
                }}
              />
              <Button
                testID="contact-add-btn"
                label={t('onboarding.contacts.add')}
                variant="secondary"
                icon="add"
                onPress={addManualContact}
              />
            </View>
          </Card>

          {contacts.map((item) => (
            <Card key={item.id} variant="raised">
              <ListItem
                testID={`added-contact-${item.id}`}
                title={item.name}
                subtitle={item.phone}
                right={
                  <IconButton
                    testID={`remove-contact-${item.id}`}
                    icon="close"
                    accessibilityLabel={t('onboarding.contacts.remove')}
                    onPress={() => removeContact(item.id)}
                  />
                }
              />
            </Card>
          ))}
        </View>

        <View style={{ gap: space[3] }}>
          {contacts.length === 0 ? (
            <Button
              testID="contacts-continue"
              label={t('onboarding.continue')}
              size="lg"
              fullWidth
              disabled
              disabledReason={t('onboarding.contacts.needOne')}
              onPress={() => goNext(false)}
            />
          ) : (
            <Button
              testID="contacts-continue"
              label={t('onboarding.continue')}
              size="lg"
              fullWidth
              onPress={() => goNext(false)}
            />
          )}
          <Button
            testID="contacts-skip-trigger"
            label={t('onboarding.contacts.addLater')}
            variant="ghost"
            fullWidth
            onPress={() => setSkipDialogOpen(true)}
          />
        </View>
      </ScrollView>

      <Dialog
        testID="contacts-skip-dialog"
        visible={skipDialogOpen}
        onCancel={() => setSkipDialogOpen(false)}
        title={t('onboarding.contacts.skipTitle')}
        body={t('onboarding.contacts.skipBody')}
        cancelLabel={t('onboarding.contacts.skipStay')}
        confirmLabel={t('onboarding.contacts.skipAnyway')}
        onConfirm={() => {
          setSkipDialogOpen(false);
          goNext(true);
        }}
      />
    </SafeAreaView>
  );
}

