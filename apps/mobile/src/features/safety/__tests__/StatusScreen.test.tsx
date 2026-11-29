import { render, screen } from '@testing-library/react-native';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider } from '@/design/theme';
import { ToastProvider } from '@/design/components';
import { StatusScreen } from '../StatusScreen';
import { useIncidentStore } from '../incidentStore';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
}));

jest.mock('expo-sms', () => ({
  isAvailableAsync: jest.fn(async () => false),
  sendSMSAsync: jest.fn(async () => ({ result: 'sent' })),
}));

beforeAll(() => {
  initI18n('en');
});

describe('StatusScreen (F3.2)', () => {
  beforeEach(() => {
    useIncidentStore.getState().resetForTests();
    useIncidentStore.setState({
      active: {
        id: 'inc-status-1',
        type: 'crash',
        userId: 'u1',
        riderName: 'Ali',
        riderPhone: '+923001112233',
        language: 'en',
        lat: 33.68,
        lng: 73.04,
        phase: 'dispatched',
        secondsRemaining: 0,
        triggeredAt: '2026-11-29T09:30:00.000Z',
        dispatchedAt: '2026-11-29T09:30:30.000Z',
        resolvedAt: null,
        liveTrackToken: 'tok_1',
        offlineFallbackOpened: false,
      serverReached: true,
        actions: [
          {
            id: 'a1',
            incidentId: 'inc-status-1',
            kind: 'sms',
            targetLabel: 'Sara (sister)',
            status: 'delivered',
            createdAt: '2026-11-29T09:30:30.000Z',
          },
          {
            id: 'a2',
            incidentId: 'inc-status-1',
            kind: 'push_group',
            targetLabel: 'Group riders (3)',
            status: 'delivered',
            createdAt: '2026-11-29T09:30:30.000Z',
          },
        ],
      },
    });
  });

  afterEach(() => {
    useIncidentStore.getState().resetForTests();
  });

  it('renders action rows and never claims ambulance/hospital dispatch', async () => {
    await render(
      <ThemeProvider>
        <ToastProvider>
          <StatusScreen incidentId="inc-status-1" />
        </ToastProvider>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('sos-status-header').props.children).toBe('Help is being requested');
    expect(screen.getByTestId('sos-action-sms')).toBeTruthy();
    expect(screen.getByTestId('sos-action-push_group')).toBeTruthy();
    expect(screen.queryByText(/ambulance dispatched/i)).toBeNull();
    expect(screen.queryByText(/hospital notified/i)).toBeNull();
    expect(screen.queryByText(/help is on the way/i)).toBeNull();
  });
});

