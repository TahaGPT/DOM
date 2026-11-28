/**
 * tts.test.ts (F2.4 §9)
 *
 * Tests TTS priority queue:
 * - drains in priority order (critical > high > normal)
 * - critical speech interrupts active normal speech and drops lower-priority queued items
 * - emits captions for every spoken item
 */
import {
  resetTtsForTests,
  setTtsAdapterForTests,
  speak,
  stopSpeech,
  subscribeCaptions,
} from '../tts';

describe('TTS priority queue', () => {
  let activeCallbacks: { text: string; onDone: () => void }[] = [];
  const stopMock = jest.fn();

  beforeEach(() => {
    resetTtsForTests();
    activeCallbacks = [];
    stopMock.mockClear();
    setTtsAdapterForTests({
      speak(text, opts) {
        activeCallbacks.push({ text, onDone: opts.onDone });
      },
      stop: stopMock,
    });
  });

  afterEach(() => {
    stopSpeech();
    setTtsAdapterForTests(null);
  });

  it('drains queued items in priority order (high before normal)', () => {
    speak('Normal 1', { priority: 'normal' });
    speak('Normal 2', { priority: 'normal' });
    speak('High 1', { priority: 'high' });

    // Normal 1 started immediately
    expect(activeCallbacks.map((c) => c.text)).toEqual(['Normal 1']);
    activeCallbacks[0]!.onDone();

    // High 1 should jump ahead of Normal 2
    expect(activeCallbacks.map((c) => c.text)).toEqual(['Normal 1', 'High 1']);
    activeCallbacks[1]!.onDone();
    expect(activeCallbacks.map((c) => c.text)).toEqual(['Normal 1', 'High 1', 'Normal 2']);
  });

  it('critical speech interrupts active normal speech and clears lower items', () => {
    speak('Normal 1', { priority: 'normal' });
    speak('Normal 2', { priority: 'normal' });
    speak('Crash detected!', { priority: 'critical' });

    expect(stopMock).toHaveBeenCalledTimes(1);
    expect(activeCallbacks.map((c) => c.text)).toEqual(['Normal 1', 'Crash detected!']);

    // Finishing critical should NOT play dropped Normal 2
    activeCallbacks[1]!.onDone();
    expect(activeCallbacks).toHaveLength(2);
  });

  it('emits captions for every spoken item', () => {
    const captions: string[] = [];
    const unsub = subscribeCaptions((c) => captions.push(c.text));

    speak('Speed 60', { priority: 'high' });
    expect(captions).toEqual(['Speed 60']);

    unsub();
  });
});

