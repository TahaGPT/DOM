/** Edit emergency contact screen (F1.5): /settings/contacts/[id] */
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { ContactForm } from '@/features/contacts/ContactForm';
import { useContacts } from '@/features/contacts/useContacts';

export default function EditContactScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { contacts, update } = useContacts();

  const contact = contacts.find((item) => item.id === id);

  if (!contact) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="edit-contact-screen">
        <Header title={t('contacts.editContact')} showBack />
        <AppText variant="body" tone="text2" style={{ padding: space[4] }}>
          {t('contacts.notFound')}
        </AppText>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="edit-contact-screen">
      <Header title={t('contacts.editContact')} showBack />
      <ContactForm
        testID="edit-contact-form"
        initial={{
          name: contact.name,
          phoneE164: contact.phoneE164,
          relationship: contact.relationship,
          smsEnabled: contact.smsEnabled,
          helpCircle: contact.helpCircle,
        }}
        submitLabel={t('contacts.form.saveChanges')}
        onSubmit={async (input) => {
          await update(contact.id, input);
          router.back();
        }}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}

