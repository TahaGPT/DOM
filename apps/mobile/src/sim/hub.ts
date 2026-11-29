/**
 * Sensor hub (F1.7): the ONE place features get location / motion from.
 *
 * A hub runs exactly one source at a time (real sensors, or a replayed fixture in dev builds) and fans its samples out
 * to subscribers. The source starts with the first subscriber and stops with the last, so nothing asks for a
 * permission or burns battery until a feature actually needs it. When the simulation config changes the hub restarts
 * the source — subscribers don't notice, which is the point: a replay drives every consumer exactly like real GPS.
 */
export type SourceStatus = 'idle' | 'starting' | 'running' | 'ended' | 'permission-denied' | 'unavailable';
export type Publish<T> = (sample: T) => void;
export type StartSource<T> = (publish: Publish<T>, setStatus: (s: SourceStatus) => void) => () => void;

export type HubSnapshot<T> = { latest: T | null; status: SourceStatus; count: number };

export class SensorHub<T> {
  private subs = new Set<Publish<T>>();
  private watchers = new Set<() => void>();
  private stopSource: (() => void) | null = null;
  private generation = 0;
  private snap: HubSnapshot<T> = { latest: null, status: 'idle', count: 0 };

  constructor(private readonly pick: () => StartSource<T>) {}

  /** Subscribe to samples. Returns unsubscribe. */
  subscribe = (fn: Publish<T>): (() => void) => {
    this.subs.add(fn);
    if (this.subs.size === 1) this.start();
    return () => {
      this.subs.delete(fn);
      if (this.subs.size === 0) this.stop();
    };
  };

  /** Re-pick and restart the source (called when the simulation config changes). */
  restart() {
    if (this.subs.size === 0) return;
    this.stop();
    this.start();
  }

  /**
   * Feeds a sample from OUTSIDE the active source (the background GPS task, which keeps running with the screen off
   * while the foreground watch is paused). Ignored when nobody listens or while a simulated source is driving the hub.
   */
  inject = (sample: T, allowed: () => boolean = () => true) => {
    if (this.subs.size === 0 || !allowed()) return;
    this.set({ latest: sample, count: this.snap.count + 1, status: 'running' });
    this.subs.forEach((s) => s(sample));
  };

  snapshot = () => this.snap;
  /** For useSyncExternalStore: notified when the snapshot changes. */
  watch = (fn: () => void) => {
    this.watchers.add(fn);
    return () => void this.watchers.delete(fn);
  };

  private set(patch: Partial<HubSnapshot<T>>) {
    this.snap = { ...this.snap, ...patch };
    this.watchers.forEach((w) => w());
  }

  private start() {
    const gen = ++this.generation;
    this.set({ status: 'starting', latest: null, count: 0 });
    const live = () => gen === this.generation; // drop late samples from a source we've already replaced
    this.stopSource = this.pick()(
      (sample) => {
        if (!live()) return;
        this.set({ latest: sample, count: this.snap.count + 1, status: 'running' });
        this.subs.forEach((s) => s(sample));
      },
      (status) => live() && this.set({ status }),
    );
  }

  private stop() {
    this.generation++;
    this.stopSource?.();
    this.stopSource = null;
    this.set({ status: 'idle' });
  }
}
