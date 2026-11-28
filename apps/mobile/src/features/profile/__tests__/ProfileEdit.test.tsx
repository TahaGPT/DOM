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

