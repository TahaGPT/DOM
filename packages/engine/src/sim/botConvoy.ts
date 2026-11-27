/**
 * Bot convoy (F1.7): N simulated riders following a route, for testing convoy features (F4.4/F4.5) without real riders.
 * Pure and clock-free: call tick(dtMs) to advance. Bots keep a fixed spacing behind the leader (bot 1) and each
 * command changes one bot's offset or state:
 *   fallBehind(id, m) – drop m metres back (and hold that gap) · surgeAhead(id, m) – move m metres forward
 *   goSilent(id) – stop emitting (signal lost) · resume(id) · crash(id) – stop dead where it is · regroup(id)
 */
import { makeRoute, pointAlong, type Route } from '../route.ts';
import type { LatLng } from '../geo.ts';

export type BotState = {
  id: number;
  name: string;
  /** metres along the route */
  progress: number;
  /** m/s */
  speed: number;
  heading: number;
  lat: number;
  lng: number;
  silent: boolean;
  crashed: boolean;
};

export type BotConvoyOptions = { count?: number; speedKmh?: number; spacingM?: number; startM?: number; names?: string[] };

const DEFAULT_NAMES = ['Lead bot', 'Ali bot', 'Sara bot', 'Hamza bot', 'Zainab bot', 'Bilal bot', 'Ayesha bot', 'Sweep bot'];

export class BotConvoy {
  readonly route: Route;
  private base: number;
  private readonly speed: number;
  private readonly spacing: number;
  private readonly bots: { id: number; name: string; offset: number; silent: boolean; crashedAt: number | null }[];

  constructor(route: LatLng[] | Route, opts: BotConvoyOptions = {}) {
    this.route = Array.isArray(route) ? makeRoute(route) : route;
    const count = Math.max(1, Math.min(DEFAULT_NAMES.length, opts.count ?? 4));
    this.speed = ((opts.speedKmh ?? 50) * 1000) / 3600;
    this.spacing = opts.spacingM ?? 120;
    // the whole column starts on the route: leader at startM + (count-1)·spacing
    this.base = (opts.startM ?? 0) + (count - 1) * this.spacing;
    const names = opts.names ?? DEFAULT_NAMES;
    this.bots = Array.from({ length: count }, (_, i) => ({
      id: i + 1,
      name: names[i] ?? `Bot ${i + 1}`,
      offset: -i * this.spacing,
      silent: false,
      crashedAt: null,
    }));
  }

  get finished() {
    return this.base >= this.route.length;
  }

  tick(dtMs: number) {
    this.base = Math.min(this.route.length + this.spacing * this.bots.length, this.base + (this.speed * dtMs) / 1000);
  }

  private bot(id: number) {
    const b = this.bots.find((x) => x.id === id);
    if (!b) throw new Error(`no bot ${id}`);
    return b;
  }

  private progressOf(b: (typeof this.bots)[number]) {
    return b.crashedAt ?? Math.max(0, Math.min(this.route.length, this.base + b.offset));
  }

  fallBehind(id: number, metres: number) {
    this.bot(id).offset -= Math.abs(metres);
  }
  surgeAhead(id: number, metres: number) {
    this.bot(id).offset += Math.abs(metres);
  }
  goSilent(id: number) {
    this.bot(id).silent = true;
  }
  resume(id: number) {
    this.bot(id).silent = false;
  }
  crash(id: number) {
    const b = this.bot(id);
    b.crashedAt = this.progressOf(b);
  }
  regroup(id: number) {
    const b = this.bot(id);
    const i = this.bots.indexOf(b);
    b.offset = -i * this.spacing;
    b.crashedAt = null;
    b.silent = false;
  }

  /** Every bot's state (including silent ones; the publisher skips those). */
  states(): BotState[] {
    return this.bots.map((b) => {
      const progress = this.progressOf(b);
      const p = pointAlong(this.route, progress);
      const stopped = b.crashedAt !== null || progress >= this.route.length;
      return { id: b.id, name: b.name, progress, speed: stopped ? 0 : this.speed, heading: p.heading, lat: p.lat, lng: p.lng, silent: b.silent, crashed: b.crashedAt !== null };
    });
  }

  /** What other devices would receive: silent bots emit nothing. */
  broadcasts(): BotState[] {
    return this.states().filter((s) => !s.silent);
  }
}
