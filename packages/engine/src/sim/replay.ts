/**
 * Replay scheduler (F1.7): plays timestamped samples at 1×–20× speed on an injectable clock (fake in tests).
 *
 * Emitted samples carry SIMULATED time: `t = startedAt + (sample.t − first.t)`. At 10× the simulated clock runs ahead
 * of the wall clock, which is exactly what consumers need — ride stats use the fix's own time and speed, so a 10×
 * replay of a 60 km/h ride still reads 60 km/h, just finishes 10× sooner.
 */
export type Clock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (h: unknown) => void;
};

export const realClock: Clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

export const MIN_SPEED = 1;
export const MAX_SPEED = 20;
export const clampSpeed = (s: number) => (Number.isFinite(s) ? Math.min(MAX_SPEED, Math.max(MIN_SPEED, s)) : MIN_SPEED);

export type ReplayOptions<T extends { t: number }> = {
  speed?: number;
  loop?: boolean;
  clock?: Clock;
  onSample: (s: T, index: number) => void;
  onEnd?: () => void;
};

export type Replay = {
  start: () => void;
  stop: () => void;
  setSpeed: (s: number) => void;
  readonly speed: number;
  readonly running: boolean;
  /** index of the next sample to emit */
  readonly position: number;
};

export function createReplay<T extends { t: number }>(samples: readonly T[], opts: ReplayOptions<T>): Replay {
  if (samples.length === 0) throw new Error('nothing to replay');
  for (let i = 1; i < samples.length; i++) {
    if (samples[i]!.t < samples[i - 1]!.t) throw new Error(`samples out of order at index ${i}`);
  }
  const clock = opts.clock ?? realClock;
  let speed = clampSpeed(opts.speed ?? 1);
  let i = 0;
  let timer: unknown = null;
  let running = false;
  let base = 0; // simulated-time origin for the current lap
  const t0 = samples[0]!.t;

  const emit = () => {
    timer = null;
    if (!running) return;
    const s = samples[i]!;
    opts.onSample({ ...s, t: base + (s.t - t0) }, i);
    i++;
    if (i >= samples.length) {
      if (opts.loop) {
        base += samples[samples.length - 1]!.t - t0 + 1000; // next lap continues 1 s later in simulated time
        i = 0;
      } else {
        running = false;
        opts.onEnd?.();
        return;
      }
    }
    const gap = i === 0 ? 1000 : samples[i]!.t - samples[i - 1]!.t;
    timer = clock.setTimeout(emit, gap / speed);
  };

  return {
    start() {
      if (running) return;
      running = true;
      if (i === 0) base = clock.now();
      emit();
    },
    stop() {
      running = false;
      if (timer !== null) clock.clearTimeout(timer);
      timer = null;
    },
    setSpeed(s: number) {
      speed = clampSpeed(s);
    },
    get speed() {
      return speed;
    },
    get running() {
      return running;
    },
    get position() {
      return i;
    },
  };
}

/** Deterministic fake clock for tests and headless runs. */
export function createFakeClock(start = 0) {
  let now = start;
  let seq = 0;
  const timers = new Map<number, { at: number; fn: () => void }>();
  const clock: Clock & { advance: (ms: number) => void } = {
    now: () => now,
    setTimeout: (fn, ms) => {
      const id = ++seq;
      timers.set(id, { at: now + Math.max(0, ms), fn });
      return id;
    },
    clearTimeout: (h) => void timers.delete(h as number),
    advance(ms: number) {
      const end = now + ms;
      for (;;) {
        let next: [number, { at: number; fn: () => void }] | null = null;
        for (const e of timers) if (e[1].at <= end && (!next || e[1].at < next[1].at || (e[1].at === next[1].at && e[0] < next[0]))) next = e;
        if (!next) break;
        timers.delete(next[0]);
        now = next[1].at;
        next[1].fn();
      }
      now = end;
    },
  };
  return clock;
}
