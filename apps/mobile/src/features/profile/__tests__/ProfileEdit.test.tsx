/**
 * ProfileEdit component tests (F1.4).
 * - Name field is required
 * - Values are kept after a save error (N9: help users recover from errors)
 */
import { screen, fireEvent, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { ProfileEdit } from '../ProfileEdit';

// Mock the garage API
jest.mock('@/features/garage/api', () => ({
  fetchProfile: jest.fn().mockResolvedValue({
    id: 'u1',
    displayName: 'Humna',
    city: 'Islamabad',
    bio: null,
    units: 'km',
    isPublic: false,
    avatarPath: null,
  }),
  updateProfile: jest.fn(),
  uploadAvatar: jest.fn(),
  avatarUrl: jest.fn(() => ''),
}));

// Mock expo-image-picker (not needed in these tests)
jest.mock('expo-image-picker', () => ({ launchImageLibraryAsync: jest.fn(), MediaTypeOptions: { Images: 'Images' } }));

const { updateProfile } = require('@/features/garage/api') as typeof import('@/features/garage/api');

describe('ProfileEdit — name is required', () => {
  it('shows an error when name is cleared and save is pressed', async () => {
    const onSaved = jest.fn();
    await renderUI(<ProfileEdit onSaved={onSaved} onCancel={jest.fn()} testID="profile-edit" />);

    // Wait for profile to load
    await waitFor(() => expect(screen.queryByTestId('profile-edit-name')).not.toBeNull());

    // Clear the name
    await fireEvent.changeText(screen.getByTestId('profile-edit-name'), '');
    await fireEvent(screen.getByTestId('profile-edit-name'), 'blur');

    // Try to save
    await fireEvent.press(screen.getByTestId('profile-edit-save'));

    // Error should appear
    expect(await screen.findByText(/Name is required/i)).not.toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('ProfileEdit — values kept after save error', () => {
  it('keeps typed values in fields when updateProfile throws', async () => {
    (updateProfile as jest.MockedFunction<typeof updateProfile>).mockRejectedValueOnce(new Error('Network error'));

    await renderUI(<ProfileEdit onSaved={jest.fn()} onCancel={jest.fn()} testID="profile-edit" />);

    await waitFor(() => expect(screen.queryByTestId('profile-edit-name')).not.toBeNull());

    // Change name
    await fireEvent.changeText(screen.getByTestId('profile-edit-name'), 'New Name');
    await fireEvent.press(screen.getByTestId('profile-edit-save'));

    // Error banner appears
    await waitFor(() => expect(screen.queryByTestId('profile-edit-error')).not.toBeNull());

    // The name field still has the typed value
    const nameField = screen.getByTestId('profile-edit-name');
    expect(nameField.props.value).toBe('New Name');
  });
});


describe('ProfileEdit — own mobile number (email / Google sign-in)', () => {
  const { useSession } = require('@/features/auth/session') as typeof import('@/features/auth/session');
  const { kv } = require('@/lib/kv') as typeof import('@/lib/kv');
  const open = async () => {
    await renderUI(<ProfileEdit onSaved={jest.fn()} onCancel={jest.fn()} testID="profile-edit" />);
    await waitFor(() => expect(screen.queryByTestId('profile-edit-name')).not.toBeNull());
  };

  beforeEach(() => {
    (updateProfile as jest.Mock).mockReset().mockResolvedValue(undefined);
    useSession.setState({ userId: 'u1', phone: null, contactPhone: null });
  });

  it('saves a valid number as E.164 and keeps it for emergency messages right away', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('profile-edit-phone'), '0300 1234567');
    await fireEvent.press(screen.getByTestId('profile-edit-save'));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ contactPhone: '+923001234567' })));
    expect(useSession.getState().contactPhone).toBe('+923001234567');
    expect(kv.get('auth.contactPhone.u1')).toBe('+923001234567');
  });

  it('refuses a half-typed number without losing the form; an empty field removes the number', async () => {
    await open();
    await fireEvent.changeText(screen.getByTestId('profile-edit-phone'), '300 12');
    await fireEvent.press(screen.getByTestId('profile-edit-save'));
    expect(await screen.findByText(/start with 3 and have 10 digits/)).not.toBeNull();
    expect(updateProfile).not.toHaveBeenCalled();

    await fireEvent.changeText(screen.getByTestId('profile-edit-phone'), '');
    await fireEvent.press(screen.getByTestId('profile-edit-save'));
    await waitFor(() => expect(updateProfile).toHaveBeenCalledWith(expect.objectContaining({ contactPhone: null })));
    expect(useSession.getState().contactPhone).toBeNull();
  });

  it('is not shown to riders whose login already has a number, and never overwrites it', async () => {
    useSession.setState({ phone: '+923001111111' });
    await open();
    expect(screen.queryByTestId('profile-edit-phone')).toBeNull();
    await fireEvent.press(screen.getByTestId('profile-edit-save'));
    await waitFor(() => expect(updateProfile).toHaveBeenCalled());
    expect((updateProfile as jest.Mock).mock.calls[0][0]).not.toHaveProperty('contactPhone');
  });
});
