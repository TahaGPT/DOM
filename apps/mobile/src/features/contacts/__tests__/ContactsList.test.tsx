/**
 * ContactsList component tests (F1.5).
 * - Remove -> Undo restores the contact
 * - Up/down buttons trigger reorder
 * - Help Circle & SMS toggles fire callbacks
 */
import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { ContactsList } from '../ContactsList';
import type { EmergencyContact } from '../cache';

const CONTACTS: EmergencyContact[] = [
  {
    id: 'c1',
    userId: 'u1',
    name: 'Bilal',
    phoneE164: '+923001112201',
    relationship: 'Brother',
    sortOrder: 0,
    smsEnabled: true,
    helpCircle: true,
    deletedAt: null,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'c2',
    userId: 'u1',
    name: 'Ayesha',
    phoneE164: '+923001112202',
    relationship: 'Spouse',
    sortOrder: 1,
    smsEnabled: true,
    helpCircle: false,
    deletedAt: null,
    createdAt: '',
    updatedAt: '',
  },
];

describe('ContactsList', () => {
  it('calls onDelete and restores via Undo toast action', async () => {
    const onDelete = jest.fn();
    const onRestore = jest.fn();
    await renderUI(
      <ContactsList
        contacts={CONTACTS}
        loading={false}
        error={null}
        testStatusById={{}}
        onRetry={jest.fn()}
        onAddFromBook={jest.fn()}
        onAddManual={jest.fn()}
        onEdit={jest.fn()}
        onToggleSms={jest.fn()}
        onToggleHelpCircle={jest.fn()}
        onMove={jest.fn()}
        onSendTest={jest.fn()}
        onDelete={onDelete}
        onRestore={onRestore}
      />,
    );

    await fireEvent.press(screen.getByTestId('contact-remove-c1'));
    expect(onDelete).toHaveBeenCalledWith('c1');

    const undoBtn = await screen.findByTestId('toast-action');
    await fireEvent.press(undoBtn);
    expect(onRestore).toHaveBeenCalledWith('c1');
  });

  it('triggers up/down reorder callbacks', async () => {
    const onMove = jest.fn();
    await renderUI(
      <ContactsList
        contacts={CONTACTS}
        loading={false}
        error={null}
        testStatusById={{}}
        onRetry={jest.fn()}
        onAddFromBook={jest.fn()}
        onAddManual={jest.fn()}
        onEdit={jest.fn()}
        onToggleSms={jest.fn()}
        onToggleHelpCircle={jest.fn()}
        onMove={onMove}
        onSendTest={jest.fn()}
        onDelete={jest.fn()}
        onRestore={jest.fn()}
      />,
    );

    await fireEvent.press(screen.getByTestId('contact-down-c1'));
    expect(onMove).toHaveBeenCalledWith('c1', 'down');

    await fireEvent.press(screen.getByTestId('contact-up-c2'));
    expect(onMove).toHaveBeenCalledWith('c2', 'up');
  });

  it('toggles SMS and Help Circle switches', async () => {
    const onToggleSms = jest.fn();
    const onToggleHelpCircle = jest.fn();
    await renderUI(
      <ContactsList
        contacts={CONTACTS}
        loading={false}
        error={null}
        testStatusById={{}}
        onRetry={jest.fn()}
        onAddFromBook={jest.fn()}
        onAddManual={jest.fn()}
        onEdit={jest.fn()}
        onToggleSms={onToggleSms}
        onToggleHelpCircle={onToggleHelpCircle}
        onMove={jest.fn()}
        onSendTest={jest.fn()}
        onDelete={jest.fn()}
        onRestore={jest.fn()}
      />,
    );

    await fireEvent.press(screen.getByTestId('contact-sms-toggle-c1'));
    expect(onToggleSms).toHaveBeenCalledWith(CONTACTS[0], false);

    await fireEvent.press(screen.getByTestId('contact-help-circle-toggle-c2'));
    expect(onToggleHelpCircle).toHaveBeenCalledWith(CONTACTS[1], true);
  });
});
