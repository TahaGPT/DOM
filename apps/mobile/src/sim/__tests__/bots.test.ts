import { applyDevCommand } from '../commands';
import { getSim } from '../simStore';

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  applyDevCommand({ type: 'reset' });
  jest.useRealTimers();
});

const progress = (id: number) => getSim().bots.states.find((b) => b.id === id)!.progress;

it('bots advance every second and fall-behind opens a ≈1.5 km gap that holds', () => {
  applyDevCommand({ type: 'bots', n: 4, route: 'isb-murree' });
  expect(getSim().bots.states).toHaveLength(4);
  const start = progress(1);
  jest.advanceTimersByTime(10_000);
  expect(progress(1) - start).toBeCloseTo((50 / 3.6) * 10, 0);
  jest.advanceTimersByTime(3 * 60_000); // ride on ~2.5 km so there is room behind (bots never go before the start)
  applyDevCommand({ type: 'bot', id: 2, action: 'fall-behind', metres: 1500 });
  jest.advanceTimersByTime(30_000);
  expect(Math.round(progress(1) - progress(2))).toBe(1620); // 120 m spacing + 1500
});

it('go-silent flags the bot; an unknown bot id is ignored; n=0 stops the convoy', () => {
  applyDevCommand({ type: 'bots', n: 2, route: 'isb-city' });
  applyDevCommand({ type: 'bot', id: 2, action: 'go-silent', metres: 0 });
  expect(getSim().bots.states[1]!.silent).toBe(true);
  expect(() => applyDevCommand({ type: 'bot', id: 7, action: 'crash', metres: 0 })).not.toThrow();
  applyDevCommand({ type: 'bots', n: 0, route: 'isb-city' });
  expect(getSim().bots).toMatchObject({ running: false, states: [] });
});
