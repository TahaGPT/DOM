import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { addInboxNotification, clearInboxNotifications } from '@/features/notifications/store';
import { Header } from '../Header';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (href: unknown) => mockPush(href), canGoBack: () => false, replace: jest.fn(), back: jest.fn() } }));

describe('Header', () => {
  beforeEach(() => {
    mockPush.mockClear();
    clearInboxNotifications();
  });

  it('shows title, numeric unread notifications badge, and SOS pill', async () => {
    addInboxNotification({ id: 'n1', title: 'Murree run', body: 'Starts in 1h', createdAt: '2026-11-28T10:00:00Z' });
    addInboxNotification({ id: 'n2', title: 'Fuel stop', body: 'Added on route', createdAt: '2026-11-28T10:05:00Z' });

    await renderUI(<Header title="Home" />);
    expect(screen.getByRole('header', { name: 'Home' })).toBeTruthy();
    expect(screen.getByTestId('sos-pill')).toBeTruthy();
    expect(screen.getByText('2')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('header-notifications'));
    expect(mockPush).toHaveBeenCalledWith('/notifications');
  });
});

