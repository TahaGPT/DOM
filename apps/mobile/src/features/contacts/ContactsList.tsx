/**
 * ContactsList (F1.5): ordered emergency & Help Circle contacts list with reorder buttons,
 * SMS & Help Circle toggles, test SMS status, soft delete + 5s Undo, and focus management.
 */
import { useRef, useState, type ComponentRef } from 'react';
import { AccessibilityInfo, findNodeHandle, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  Sheet,
  StatusPill,
  SwitchRow,
  useToast,
} from '@/design/components';
import { maskContactPhone } from './normalize';
import { MAX_CONTACTS, type EmergencyContact, type TestSmsStatus } from './cache';

export type ContactsListProps = {
  contacts: EmergencyContact[];
  loading: boolean;
  error: string | null;
  testStatusById: Record<string, TestSmsStatus>;
  onRetry: () => void;
  onAddFromBook: () => void;
  onAddManual: () => void;
  onEdit: (contact: EmergencyContact) => void;
  onToggleSms: (contact: EmergencyContact, value: boolean) => void;
  onToggleHelpCircle: (contact: EmergencyContact, value: boolean) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onSendTest: (id: string) => void;
  onDelete: (id: string) => void;
  onRestore: (id: string) => void;
  testID?: string;
};

export function ContactsList({
  contacts,
  loading,
  error,
  testStatusById,
  onRetry,
  onAddFromBook,
  onAddManual,
  onEdit,
  onToggleSms,
  onToggleHelpCircle,
  onMove,
  onSendTest,
  onDelete,
  onRestore,
  testID = 'contacts-list',
}: ContactsListProps) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const cardRefs = useRef<Record<string, ComponentRef<typeof View> | null>>({});

  function handleRemove(contact: EmergencyContact, idx: number) {
    // Move screen-reader focus to the next row (or previous if removing last) — D4 K3
    const nextContact = contacts[idx + 1] ?? contacts[idx - 1];
    onDelete(contact.id);
    if (nextContact) {
      const node = findNodeHandle(cardRefs.current[nextContact.id]);
      if (node) AccessibilityInfo.setAccessibilityFocus(node);
    }
    toast.showUndo(t('contacts.removedToast', { name: contact.name }), () => {
      onRestore(contact.id);
    });
  }

  function renderTestStatus(status: TestSmsStatus | undefined) {
    if (!status || status === 'idle') return null;
    if (status === 'sending') {
      return <StatusPill tone="info" icon="info" label={t('contacts.testSms.sending')} />;
    }
    if (status === 'delivered') {
      return <StatusPill tone="ok" icon="check" label={t('contacts.testSms.delivered')} />;
    }
    return <StatusPill tone="sos" icon="alert" label={t('contacts.testSms.failed')} />;
  }

  if (loading) {
    return (
      <AppText variant="body" tone="text2" testID={`${testID}-loading`}>
        {t('common.loading')}
      </AppText>
    );
  }

  if (error) {
    return (
      <Card testID={`${testID}-error`}>
        <View style={{ gap: space[3] }}>
          <AppText variant="body" tone="sosInk">
            {error}
          </AppText>
          <Button label={t('common.retry')} variant="secondary" onPress={onRetry} />
        </View>
      </Card>
    );
  }

  return (
    <View testID={testID} style={{ gap: space[4] }}>
      {contacts.length === 0 ? (
        <View testID={`${testID}-empty`}>
          <EmptyState
            icon="convoy"
            title={t('contacts.emptyTitle')}
            body={t('contacts.emptyBody')}
            actionLabel={t('contacts.chooseFromContacts')}
            onAction={onAddFromBook}
          />
          <Button
            label={t('contacts.enterManually')}
            variant="ghost"
            onPress={onAddManual}
            testID={`${testID}-empty-manual`}
          />
        </View>
      ) : (
        <>
          {contacts.map((contact, idx) => (
            <View
              key={contact.id}
              ref={(el) => {
                cardRefs.current[contact.id] = el;
              }}
            >
              <Card testID={`contact-card-${contact.id}`}>
                <View style={{ gap: space[3] }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="h2" testID={`contact-name-${contact.id}`}>
                        {contact.name}
                      </AppText>
                      <AppText variant="caption" tone="text2" testID={`contact-phone-${contact.id}`}>
                        {maskContactPhone(contact.phoneE164)}
                        {contact.relationship ? ` · ${contact.relationship}` : ''}
                      </AppText>
                    </View>
                    <View style={{ flexDirection: 'row', gap: space[1] }}>
                      {idx > 0 ? (
                        <IconButton
                          icon="chevron"
                          accessibilityLabel={t('contacts.moveUp', { name: contact.name })}
                          onPress={() => onMove(contact.id, 'up')}
                          testID={`contact-up-${contact.id}`}
                          style={{ transform: [{ rotate: '-90deg' }] }}
                        />
                      ) : null}
                      {idx < contacts.length - 1 ? (
                        <IconButton
                          icon="chevron"
                          accessibilityLabel={t('contacts.moveDown', { name: contact.name })}
                          onPress={() => onMove(contact.id, 'down')}
                          testID={`contact-down-${contact.id}`}
                          style={{ transform: [{ rotate: '90deg' }] }}
                        />
                      ) : null}
                    </View>
                  </View>

                  <Divider />

                  <SwitchRow
                    testID={`contact-sms-toggle-${contact.id}`}
                    label={t('contacts.form.smsLabel')}
                    value={contact.smsEnabled}
                    onChange={(v) => onToggleSms(contact, v)}
                  />

                  <SwitchRow
                    testID={`contact-help-circle-toggle-${contact.id}`}
                    label={t('contacts.form.helpCircleLabel')}
                    value={contact.helpCircle}
                    onChange={(v) => onToggleHelpCircle(contact, v)}
                  />

                  {renderTestStatus(testStatusById[contact.id])}

                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
                    <Button
                      label={t('contacts.sendTest')}
                      variant="secondary"
                      onPress={() => onSendTest(contact.id)}
                      testID={`contact-test-${contact.id}`}
                    />
                    <Button
                      label={t('common.edit')}
                      variant="ghost"
                      onPress={() => onEdit(contact)}
                      testID={`contact-edit-${contact.id}`}
                    />
                    <Button
                      label={t('contacts.remove')}
                      variant="ghost"
                      onPress={() => handleRemove(contact, idx)}
                      testID={`contact-remove-${contact.id}`}
                    />
                  </View>
                </View>
              </Card>
            </View>
          ))}

          {contacts.length < MAX_CONTACTS ? (
            <Button
              label={t('contacts.addContact')}
              variant="primary"
              onPress={() => setAddSheetOpen(true)}
              testID="contacts-add-btn"
            />
          ) : (
            <AppText variant="caption" tone="text3" testID="contacts-max-note">
              {t('contacts.maxLimitNote', { max: MAX_CONTACTS })}
            </AppText>
          )}
        </>
      )}

      <Sheet
        visible={addSheetOpen}
        title={t('contacts.addSheet.title')}
        onClose={() => setAddSheetOpen(false)}
        testID="contacts-add-sheet"
      >
        <Button
          label={t('contacts.chooseFromContacts')}
          variant="primary"
          onPress={() => {
            setAddSheetOpen(false);
            onAddFromBook();
          }}
          testID="contacts-sheet-phonebook"
        />
        <Button
          label={t('contacts.enterManually')}
          variant="secondary"
          onPress={() => {
            setAddSheetOpen(false);
            onAddManual();
          }}
          testID="contacts-sheet-manual"
        />
      </Sheet>
    </View>
  );
}

