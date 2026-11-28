/** Emergency contacts list screen (F1.5): /settings/contacts */
import { ScrollView } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { useContacts } from '@/features/contacts/useContacts';
import { pickFromPhoneBook } from '@/features/contacts/ContactPicker';
import { ContactsList } from '@/features/contacts/ContactsList';
import { SmsPreview } from '@/features/contacts/SmsPreview';

export default function ContactsScreen() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const {
    contacts,
    loading,
    error,
    testStatusById,
    reload,
    add,
    update,
    softDelete,
    restore,
    move,
    sendTest,
  } = useContacts();

  async function handleAddFromBook() {
    const picked = await pickFromPhoneBook();
    if (picked.status === 'cancelled') return;
    if (picked.status === 'denied') {
      toast.show({ message: t('contacts.permissionDenied'), tone: 'error' });
      return;
    }
    if (picked.status === 'invalid_number') {
      router.push({
        pathname: '/settings/contacts/new',
        params: { name: picked.name, phone: picked.rawNumber },
      });
      return;
    }
    try {
      await add({ name: picked.name, phoneE164: picked.phoneE164 });
      toast.show({ message: t('contacts.addedToast', { name: picked.name }), tone: 'success' });
    } catch {
      toast.show({ message: t('contacts.form.saveError'), tone: 'error' });
    }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="contacts-screen">
      <Header title={t('contacts.title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <SmsPreview />
        <ContactsList
          contacts={contacts}
          loading={loading}
          error={error}
          testStatusById={testStatusById}
          onRetry={reload}
          onAddFromBook={() => void handleAddFromBook()}
          onAddManual={() => router.push('/settings/contacts/new')}
          onEdit={(contact) => router.push(`/settings/contacts/${contact.id}`)}
          onToggleSms={(contact, smsEnabled) => void update(contact.id, { smsEnabled })}
          onToggleHelpCircle={(contact, helpCircle) => void update(contact.id, { helpCircle })}
          onMove={(id, dir) => void move(id, dir)}
          onSendTest={(id) => void sendTest(id)}
          onDelete={(id) => void softDelete(id)}
          onRestore={(id) => void restore(id)}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

