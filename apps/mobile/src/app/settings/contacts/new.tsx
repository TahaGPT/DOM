/** Add emergency contact screen (F1.5): /settings/contacts/new */
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import { ContactForm } from '@/features/contacts/ContactForm';
import { useContacts } from '@/features/contacts/useContacts';

export default function NewContactScreen() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  const { name, phone } = useLocalSearchParams<{ name?: string; phone?: string }>();
  const { add } = useContacts();

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="new-contact-screen">
      <Header title={t('contacts.addContact')} showBack />
      <ContactForm
        testID="new-contact-form"
        initial={{ name: name ?? '', phoneE164: phone ?? '' }}
        submitLabel={t('contacts.form.save')}
        onSubmit={async (input) => {
          await add(input);
          router.back();
        }}
        onCancel={() => router.back()}
      />
    </SafeAreaView>
  );
}

