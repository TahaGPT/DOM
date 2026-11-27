import { act, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { SimBadge } from '../SimBadge';
import { applyDevCommand } from '../commands';
import { getSim } from '../simStore';

jest.mock('../sources/realLocation', () => ({ startRealLocation: () => () => {} }));

beforeEach(() => applyDevCommand({ type: 'reset' }));
afterAll(() => applyDevCommand({ type: 'reset' }));

it('hidden while every source is real', async () => {
  await renderUI(<SimBadge />);
  expect(screen.queryByTestId('sim-badge')).toBeNull();
});

it.each([
  ['GPS replay', { type: 'gps', fixture: 'city-commute', speed: 1, loop: false } as const],
  ['a sensor trace', { type: 'crash', trace: 'pothole-hit' } as const],
  ['bots', { type: 'bots', n: 2, route: 'isb-city' } as const],
])('shows (and is announced) when %s is active', async (_, cmd) => {
  jest.useFakeTimers();
  await renderUI(<SimBadge />);
  await act(async () => applyDevCommand(cmd));
  expect(screen.getByLabelText('Simulation active: location or sensors are simulated')).toBeTruthy();
  expect(screen.getByText('SIMULATION')).toBeTruthy();
  await act(async () => applyDevCommand({ type: 'reset' }));
  expect(screen.queryByTestId('sim-badge')).toBeNull();
  expect(getSim().bots.running).toBe(false);
  jest.useRealTimers();
});
