/**
 * Starts and ends my sharing (F4.4). Rules:
 *   • Stop is local first: no position leaves the phone after the tap, even with no network.
 *   • The server can end a session (ride ended, removed, 12 h); the app hears it on the channel or on the next check.
 *   • When a rider is removed the channel moves; the app follows the topic the server gives it.
 */
import type { GpsFix } from '@dom/engine';
import { createPublisher } from './publisher';
import { parsePos, type PosMessage } from './protocol';
import { createThrottle, parseQuickMsg, RECEIVE_GAP_MS, type QuickMsg } from './quickMessages/phrases';
import { applyPos, keepSharers } from './subscriber';
import { initialConvoyState, PING_KINDS, useConvoy, type EndReason, type PingKind } from './convoyStore';

export const STATUS_POLL_MS = 10_000;
const TICK_MS = 1_000;

export type ServerStatus = { active: boolean; stopReason: EndReason | null; topic: string | null; startedAt: string | null; expiresAt: string | null; sharers: string[] };

export type ChannelHandle = { send: (event: 'pos' | 'stopped' | 'ping' | 'quick_msg', payload: unknown) => void; close: () => void };
export type ChannelHandlers = { onEvent: (event: string, payload: unknown) => void; onState: (state: 'joined' | 'lost') => void };

export type ConvoyDeps = {
  myId: () => string | null;
  start: (eventId: string) => Promise<void>;
  stop: (eventId: string) => Promise<void>;
  /** saves the stop to be sent when the network returns */
  stopLater: (eventId: string) => void;
  status: (eventId: string) => Promise<ServerStatus>;
  openChannel: (topic: string, handlers: ChannelHandlers) => Promise<ChannelHandle>;
  subscribeLocation: (fn: (fix: GpsFix, ageMs?: number) => void) => () => void;
  battery: () => number | null;
  /** tells the rider sharing ended when they didn't end it themselves (never includes a location) */
  notifyEnded: (reason: EndReason, title: string) => void;
  now?: () => number;
};

export function createConvoyController(deps: ConvoyDeps) {
  const now = deps.now ?? Date.now;
  type Run = {
    eventId: string;
    title: string;
    topic: string | null;
    channel: ChannelHandle | null;
    publisher: ReturnType<typeof createPublisher>;
    unsubscribeLocation: () => void;
    timers: ReturnType<typeof setInterval>[];
    expiry: ReturnType<typeof setTimeout> | null;
    lastCheck: number;
  };
  let run: Run | null = null;
  const quickThrottle = createThrottle(RECEIVE_GAP_MS);
  /** goes up on every start and stop, so a start that was overtaken (sign-out, Stop) abandons itself */
  let attempt = 0;

  const teardown = (r: Run) => {
    r.publisher.stop();
    r.unsubscribeLocation();
    r.timers.forEach(clearInterval);
    if (r.expiry) clearTimeout(r.expiry);
    r.channel?.close();
    r.channel = null;
  };

  /** Ends sharing on this phone. Server-side ends are announced to the rider. */
  const finish = (reason: EndReason) => {
    const r = run;
    if (!r) return;
    run = null;
    teardown(r);
    quickThrottle.reset();
    useConvoy.setState({ ...initialConvoyState, ended: { eventId: r.eventId, title: r.title, reason } });
    if (reason !== 'user' && reason !== 'signed_out') deps.notifyEnded(reason, r.title);
  };

  const join = async (r: Run, topic: string) => {
    r.channel?.close();
    r.channel = null;
    r.topic = topic;
    const channel = await deps.openChannel(topic, {
      onState: (state) => {
        if (run !== r || r.topic !== topic) return;
        useConvoy.setState({ status: state === 'joined' ? 'on' : 'reconnecting' });
        if (state === 'joined') setTimeout(() => void r.publisher.tick(), 0); // don't wait to show up
        else void check(true);
      },
      onEvent: (event, payload) => {
        if (run !== r) return;
        if (event === 'pos') {
          const msg = parsePos(payload);
          if (!msg || msg.uid === deps.myId()) return;
          useConvoy.setState((s) => ({ riders: applyPos(s.riders, msg, now()) }));
          if (!useConvoy.getState().sharers.includes(msg.uid)) void check(false); // someone new
          return;
        }
        if (event === 'quick_msg') {
          const q = parseQuickMsg(payload);
          if (!q || q.uid === deps.myId()) return;
          if (!useConvoy.getState().sharers.includes(q.uid)) return void check(false); // maybe someone new: look, then they can resend
          // one message per sender every 10 s; taking one back is always allowed
          if (!q.retract && !quickThrottle.allow(q.uid, now())) return;
          useConvoy.setState((s) => ({ quick: { msg: q, receivedAt: now(), seq: (s.quick?.seq ?? 0) + 1 } }));
          return;
        }
        if (event === 'ping') {
          const p = payload as { uid?: string; kind?: string } | null;
          // only people on the channel can send, and only listed sharers count
          if (p && typeof p.uid === 'string' && p.uid !== deps.myId() && PING_KINDS.includes(p.kind as PingKind) && useConvoy.getState().sharers.includes(p.uid)) {
            useConvoy.setState({ ping: { kind: p.kind as PingKind, fromId: p.uid, at: now() } });
          }
          return;
        }
        const uid = (payload as { userId?: string; uid?: string } | null)?.userId ?? (payload as { uid?: string } | null)?.uid;
        if (event === 'stopped' && uid) {
          useConvoy.setState((s) => ({ sharers: s.sharers.filter((x) => x !== uid), riders: keepSharers(s.riders, s.sharers.filter((x) => x !== uid)) }));
        }
        // a hint only: the server is asked before anything ends
        if (event === 'session_ended') void check(true);
      },
    });
    if (run !== r || r.topic !== topic) return channel.close(); // stopped while joining
    r.channel = channel;
    r.publisher.tick(); // in case "joined" arrived before we held the handle
  };

  /** Asks the server whether I'm still sharing, which channel to use and who else is. */
  const check = async (force: boolean) => {
    const r = run;
    if (!r || (!force && now() - r.lastCheck < 3_000)) return;
    r.lastCheck = now();
    let s: ServerStatus;
    try {
      s = await deps.status(r.eventId);
    } catch {
      return; // offline: keep going, the channel shows "reconnecting"
    }
    if (run !== r) return;
    if (!s.active) return finish(s.stopReason ?? 'ride_ended');
    useConvoy.setState((st) => ({ sharers: s.sharers, riders: keepSharers(st.riders, s.sharers), startedAt: s.startedAt, expiresAt: s.expiresAt }));
    if (s.topic && s.topic !== r.topic) await join(r, s.topic).catch(() => useConvoy.setState({ status: 'reconnecting' }));
  };

  async function startSharing(eventId: string, title: string): Promise<void> {
    const me = deps.myId();
    if (!me) throw new Error('NOT_SIGNED_IN');
    if (run?.eventId === eventId) return;
    if (run) await stopSharing();
    const mine = ++attempt;
    const overtaken = () => mine !== attempt;
    const abandon = () => void deps.stop(eventId).catch(() => deps.stopLater(eventId));
    useConvoy.setState({ ...initialConvoyState, status: 'starting', eventId, eventTitle: title });
    try {
      await deps.start(eventId);
      if (overtaken()) return abandon();
      const s = await deps.status(eventId);
      if (overtaken()) return abandon();
      if (!s.active || !s.topic) throw new Error('RIDE_NOT_LIVE');

      const r: Run = {
        eventId, title, topic: null, channel: null, unsubscribeLocation: () => {}, timers: [], expiry: null, lastCheck: now(),
        publisher: createPublisher({
          uid: me,
          battery: deps.battery,
          now,
          send: (m: PosMessage) => {
            if (!run?.channel || useConvoy.getState().status !== 'on') return false;
            run.channel.send('pos', m);
            useConvoy.setState({ lastSentAt: m.sentAt });
            return true;
          },
        }),
      };
      run = r;
      useConvoy.setState({ status: 'reconnecting', startedAt: s.startedAt, expiresAt: s.expiresAt, sharers: s.sharers });
      await join(r, s.topic);
      if (run !== r) return; // stopped while joining
      r.unsubscribeLocation = deps.subscribeLocation((fix, ageMs) => void r.publisher.offer(fix, ageMs));
      r.timers.push(setInterval(() => void r.publisher.tick(), TICK_MS), setInterval(() => void check(true), STATUS_POLL_MS));
      const left = s.expiresAt ? Date.parse(s.expiresAt) - now() : NaN;
      if (Number.isFinite(left)) r.expiry = setTimeout(() => finish('expired'), Math.max(0, left));
    } catch (e) {
      if (overtaken()) return abandon();
      if (run) {
        teardown(run);
        run = null;
      }
      abandon(); // the server may have opened a session before the failure
      useConvoy.setState(initialConvoyState);
      throw e;
    }
  }

  async function stopSharing(reason: 'user' | 'signed_out' = 'user'): Promise<void> {
    attempt++;
    const r = run;
    if (!r) {
      if (useConvoy.getState().status === 'starting') useConvoy.setState(initialConvoyState);
      return;
    }
    r.publisher.stop(); // nothing more leaves the phone from here on
    r.channel?.send('stopped', { uid: deps.myId() });
    finish(reason);
    try {
      await deps.stop(r.eventId);
    } catch {
      deps.stopLater(r.eventId);
    }
  }

  /** After a restart the server may still list me as sharing although nothing is being sent: close that session. */
  async function reconcile(eventId: string): Promise<void> {
    if (run || useConvoy.getState().status !== 'off') return;
    const before = attempt;
    const s = await deps.status(eventId);
    // a start tapped while we were asking owns the session now
    if (s.active && before === attempt) await deps.stop(eventId);
  }

  /** A quick message to the group or the Lead. False when not connected. */
  function sendQuick(m: QuickMsg): boolean {
    const r = run;
    if (!r?.channel || useConvoy.getState().status !== 'on') return false;
    r.channel.send('quick_msg', m);
    return true;
  }

  /** Regroup / pulling over: one small message to everyone on the channel. False when not sharing. */
  function sendPing(kind: PingKind): boolean {
    const r = run;
    const me = deps.myId();
    if (!r?.channel || !me || useConvoy.getState().status !== 'on') return false;
    r.channel.send('ping', { uid: me, kind, at: now() });
    return true;
  }

  return { startSharing, stopSharing, reconcile, sendPing, sendQuick, checkNow: () => check(true), activeEventId: () => run?.eventId ?? null };
}

export type ConvoyController = ReturnType<typeof createConvoyController>;

export type StartError = 'full' | 'notCheckedIn' | 'notLive' | 'offline' | 'generic';

export function classifyStartError(e: unknown): StartError {
  const m = String((e as { message?: string })?.message ?? e ?? '');
  if (m.includes('CONVOY_FULL')) return 'full';
  if (m.includes('NOT_CHECKED_IN')) return 'notCheckedIn';
  if (m.includes('RIDE_NOT_LIVE')) return 'notLive';
  if (/network|fetch|timeout|offline|channel/i.test(m)) return 'offline';
  return 'generic';
}
