import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { initialConvoyState, useConvoy } from '../convoyStore';
import { LivePill } from '../LivePill';

const mockStop = jest.fn(async () => {});
jest.mock('../index', () => ({ convoy: { stopSharing: () => mockStop(), startSharing: jest.fn(async () => {}) } }));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));

const sharing = { status: 'on' as const, eventId: 'e1', eventTitle: 'Murree run', startedAt: '2026-12-05T02:12:00Z', sharers: ['me', 'a', 'b'], lastSentAt: Date.now() };

beforeEach(() => useConvoy.setState(initialConvoyState));

it('shows nothing when not sharing', async () => {
  await renderUI(<LivePill />);
  expect(screen.queryByTestId('live-pill')).toBeNull();
});

it('is named for screen readers, opens the stop sheet, and confirms after Stop', async () => {
  useConvoy.setState({ ...sharing, lastSentAt: Date.now() });
  await renderUI(<LivePill />);
  const pill = screen.getByRole('button', { name: 'Live, sharing location with group' });
  await fireEvent.press(pill);
  expect(screen.getByText(/2 other riders are sharing/)).toBeTruthy();
  await act(async () => {
    await fireEvent.press(screen.getByTestId('stop-sharing'));
  });
  expect(mockStop).toHaveBeenCalled();
  expect(screen.getByText('Stopped sharing ✓ — the group can’t see you.'.replace('’', "'"))).toBeTruthy();
});

it('does not claim to be live before a position has gone out', async () => {
  useConvoy.setState({ ...sharing, lastSentAt: null });
  await renderUI(<LivePill />);
  expect(screen.getByRole('button', { name: /waiting for GPS/ })).toBeTruthy();
});
