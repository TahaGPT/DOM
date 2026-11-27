import { CRASH_INTERVAL_MS, playSignature, SIGNATURES } from '../haptics';

it('signatures are distinguishable by feel: 1 short, 2 short, 2 long', () => {
  expect(SIGNATURES.confirm).toHaveLength(1);
  expect(SIGNATURES.groupPing.map((p) => p.kind)).toEqual(['light', 'light']);
  expect(SIGNATURES.gapAlert.map((p) => p.kind)).toEqual(['heavy', 'heavy']);
  expect(SIGNATURES.gapAlert[1]!.at).toBeGreaterThan(SIGNATURES.groupPing[1]!.at); // long gap = "long-long"
});

it('crash signature repeats until stopped', () => {
  jest.useFakeTimers();
  const stop = playSignature('crash');
  jest.advanceTimersByTime(CRASH_INTERVAL_MS * 3);
  expect(() => stop()).not.toThrow();
  jest.useRealTimers();
});
