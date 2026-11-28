import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import OnboardingContacts from '@/app/(onboarding)/contacts';
import { loadOnboardingDraft } from '../store';

const mockPush = jest.fn();
const mockBack = jest.fn();

jest.mock('expo-router', () => ({
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: () => mockBack(),
  },
}));

jest.mock('expo-contacts', () => ({
  getPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, status: 'undetermined' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ granted: false, status: 'denied' }),
  presentContactPickerAsync: jest.fn().mockResolvedValue(null),
}));

describe('onboarding contacts skip warning', () => {
  beforeEach(() => {
    mockPush.mockClear();
    loadOnboardingDraft('rider-skip-test');
  });

  it('shows warning dialog with effect-named buttons when skipping contacts', async () => {
    await renderUI(<OnboardingContacts />);
    expect(screen.getByTestId('contacts-continue')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('contacts-skip-trigger'));

    expect(screen.getByText('Skip emergency contacts?')).toBeTruthy();
    expect(screen.getByText('Without a contact, SOS can only call emergency services.')).toBeTruthy();
    expect(screen.getByTestId('contacts-skip-dialog-cancel')).toHaveTextContent('Add contact');
    expect(screen.getByTestId('contacts-skip-dialog-confirm')).toHaveTextContent('Skip anyway');

    await fireEvent.press(screen.getByTestId('contacts-skip-dialog-confirm'));
    expect(mockPush).toHaveBeenCalledWith('/(onboarding)/permissions/locationForeground');
  });
});

