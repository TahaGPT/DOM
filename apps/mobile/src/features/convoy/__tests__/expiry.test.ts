import type { GpsFix } from '@dom/engine';
import { initialConvoyState, useConvoy } from '../convoyStore';
import { createConvoyController, type ChannelHandlers, type ConvoyDeps, type ServerStatus } from '../session';

const HOUR = 3_600_000;

function harness(over: Partial<ConvoyDeps> = {}) {
  const sent: { topic: string; event: string; payload: unknown }[] = [];
  const closed: string[] = [];
  const handlers: Record<string, ChannelHandlers> = {};
  let emitFix: ((f: GpsFix) => void) | null = null;
  const server: ServerStatus = { active: true, stopReason: null, topic: 'ride:e1:1', startedAt: new Date(Date.now()).toISOString(), expiresAt: new Date(Date.now() + 12 * HOUR).toISOString(), sharers: ['me', 'r2'] };
  const deps: ConvoyDeps = {
    myId: () => 'me',
    start: jest.fn(async () => {}),
    stop: jest.fn(async () => {}),
    stopLater: jest.fn(),
    status: jest.fn(async () => ({ ...server })),
    openChannel: jest.fn(async (topic, h) => {
      handlers[topic] = h;
      setTimeout(() => h.onState('joined'), 0);
      return { send: (event: string, payload: unknown) => sent.push({ topic, event, payload }), close: () => closed.push(topic) };
    }),
    subscribeLocation: (fn) => {
      emitFix = fn;
      return () => {
        emitFix = null;
      };
    },
    battery: () => 70,
    notifyEnded: jest.fn(),
    ...over,
  };
  const c = createConvoyController(deps);
  const fix = () => emitFix?.({ t: Date.now(), lat: 33.7, lng: 73.05, speed: 10, heading: 0, acc: 5 });
  const positions = () => sent.filter((s) => s.event === 'pos');
  const start = async () => {
    await c.startSharing('e1', 'Murree run');
    await jest.advanceTimersByTimeAsync(1);
  };
  return { c, deps, server, handlers, sent, closed, fix, positions, start, hasGps: () => !!emitFix };
}

beforeEach(() => {
  jest.useFakeTimers();
  useConvoy.setState(initialConvoyState);
});
afterEach(() => jest.useRealTimers());

it('shares only after opting in; Stop sends no more positions even if the server cannot be reached', async () => {
  const h = harness({ stop: jest.fn(async () => Promise.reject(new Error('Network request failed'))) });
  expect(h.hasGps()).toBe(false);
  await h.start();
  h.fix();
  expect(h.positions()).toHaveLength(1);
  const stopping = h.c.stopSharing();
  h.fix();
  await jest.advanceTimersByTimeAsync(30_000);
  await stopping;
  expect(h.positions()).toHaveLength(1);
  expect(h.hasGps()).toBe(false);
  expect(h.sent.some((s) => s.event === 'stopped')).toBe(true);
  expect(h.closed).toContain('ride:e1:1');
  expect(h.deps.stopLater).toHaveBeenCalledWith('e1'); // the server hears when we're back online
  expect(h.deps.notifyEnded).not.toHaveBeenCalled(); // the rider did it themselves
  expect(useConvoy.getState().status).toBe('off');
});

it('ends by itself after 12 hours and tells the rider', async () => {
  const h = harness();
  h.server.expiresAt = new Date(Date.now() + 12 * HOUR).toISOString();
  await h.start();
  await jest.advanceTimersByTimeAsync(12 * HOUR + 1000);
  expect(useConvoy.getState().ended?.reason).toBe('expired');
  expect(h.deps.notifyEnded).toHaveBeenCalledWith('expired', 'Murree run');
});

it('session_ended is checked with the server before anything ends', async () => {
  const h = harness();
  await h.start();
  // someone else's message (or a fake one) changes nothing while the server says I'm active
  h.handlers['ride:e1:1']!.onEvent('session_ended', { userId: 'me', reason: 'ride_ended' });
  await jest.advanceTimersByTimeAsync(10);
  expect(useConvoy.getState().status).toBe('on');
  Object.assign(h.server, { active: false, stopReason: 'ride_ended', topic: null });
  h.handlers['ride:e1:1']!.onEvent('session_ended', { userId: 'me', reason: 'ride_ended' });
  await jest.advanceTimersByTimeAsync(10);
  expect(useConvoy.getState().ended?.reason).toBe('ride_ended');
  expect(h.deps.notifyEnded).toHaveBeenCalledWith('ride_ended', 'Murree run');
  expect(h.closed).toContain('ride:e1:1');
});

it('moves to the new channel when a rider is removed, and notices a missed ending on the next check', async () => {
  const h = harness();
  await h.start();
  Object.assign(h.server, { topic: 'ride:e1:2', sharers: ['me'] });
  await jest.advanceTimersByTimeAsync(10_100);
  expect(h.closed).toContain('ride:e1:1');
  expect(h.deps.openChannel).toHaveBeenLastCalledWith('ride:e1:2', expect.anything());
  h.fix();
  expect(h.positions().at(-1)!.topic).toBe('ride:e1:2');
  Object.assign(h.server, { active: false, stopReason: 'left' });
  await jest.advanceTimersByTimeAsync(10_100);
  expect(useConvoy.getState().ended?.reason).toBe('left');
});

it('says “reconnecting” and sends nothing while the channel is down', async () => {
  const h = harness();
  await h.start();
  h.handlers['ride:e1:1']!.onState('lost');
  await jest.advanceTimersByTimeAsync(10);
  expect(useConvoy.getState().status).toBe('reconnecting');
  h.fix();
  expect(h.positions()).toHaveLength(0);
  expect(useConvoy.getState().lastSentAt).toBeNull();
});

it('a refused start leaves nothing running', async () => {
  const h = harness({ start: jest.fn(async () => Promise.reject(new Error('CONVOY_FULL'))) });
  await expect(h.c.startSharing('e1', 'x')).rejects.toThrow('CONVOY_FULL');
  expect(useConvoy.getState().status).toBe('off');
  expect(h.hasGps()).toBe(false);
});

it('after a restart, a session the server still lists is closed rather than left looking live', async () => {
  const h = harness();
  await h.c.reconcile('e1');
  expect(h.deps.stop).toHaveBeenCalledWith('e1');
});

it('signing out while sharing is still starting means nothing is ever sent', async () => {
  let release: () => void = () => {};
  const h = harness({ start: jest.fn(() => new Promise<void>((r) => (release = r))) });
  const starting = h.c.startSharing('e1', 'x');
  await h.c.stopSharing('signed_out');
  release();
  await starting;
  await jest.advanceTimersByTimeAsync(10);
  expect(useConvoy.getState().status).toBe('off');
  expect(h.hasGps()).toBe(false);
  expect(h.deps.openChannel).not.toHaveBeenCalled();
  expect(h.deps.stop).toHaveBeenCalledWith('e1');
});

it('the restart clean-up never closes a session the rider has just started', async () => {
  let answer: (s: ServerStatus) => void = () => {};
  const h = harness();
  (h.deps.status as jest.Mock).mockImplementationOnce(() => new Promise<ServerStatus>((r) => (answer = r)));
  const cleaning = h.c.reconcile('e1');
  await h.start();
  answer({ ...h.server });
  await cleaning;
  expect(h.deps.stop).not.toHaveBeenCalled();
  expect(useConvoy.getState().status).toBe('on');
});

it('a rider who is standing still appears as soon as the channel joins, not 10 s later', async () => {
  let join: () => void = () => {};
  const sent: unknown[] = [];
  const h = harness({
    openChannel: jest.fn(async (_topic, handlers) => {
      join = () => handlers.onState('joined');
      return { send: (event: string) => void (event === 'pos' && sent.push(event)), close: () => {} };
    }),
  });
  await h.c.startSharing('e1', 'x');
  h.fix(); // arrives before the channel is ready
  expect(sent).toHaveLength(0);
  join();
  await jest.advanceTimersByTimeAsync(10);
  expect(sent).toHaveLength(1);
});

describe('quick messages from the group', () => {
  const quick = (uid: string, id: string, extra: object = {}) => ({ uid, id, to: 'all', phrase: 'fuel_stop', sentAt: 1, ...extra });
  const emit = (h: ReturnType<typeof harness>, payload: unknown) => h.handlers['ride:e1:1']!.onEvent('quick_msg', payload);

  it('shows a message from a sharer, ignores your own and a stranger’s, and limits one sender to one per 10 s', async () => {
    const h = harness();
    await h.start();
    emit(h, quick('me', 'x1')); // my own, echoed
    emit(h, quick('stranger', 'x2')); // not on the sharing list
    expect(useConvoy.getState().quick).toBeNull();
    emit(h, quick('r2', 'a1'));
    expect(useConvoy.getState().quick).toMatchObject({ msg: { id: 'a1', phrase: 'fuel_stop' }, seq: 1 });
    await jest.advanceTimersByTimeAsync(3_000);
    emit(h, quick('r2', 'a2')); // too soon
    expect(useConvoy.getState().quick!.msg.id).toBe('a1');
    emit(h, quick('r2', 'a1', { retract: true })); // taking one back is never throttled
    expect(useConvoy.getState().quick).toMatchObject({ msg: { retract: true }, seq: 2 });
    await jest.advanceTimersByTimeAsync(8_000);
    emit(h, quick('r2', 'a3', { phrase: 'slow_down' }));
    expect(useConvoy.getState().quick!.msg.id).toBe('a3');
    emit(h, { uid: 'r2', id: 'bad', to: 'all', phrase: 'nope' }); // malformed
    expect(useConvoy.getState().quick!.msg.id).toBe('a3');
  });

  it('goes out on the channel only while connected', async () => {
    const h = harness();
    const msg = { uid: 'me', id: 'q1', to: 'all' as const, phrase: 'im_ok' as const, text: null, sentAt: 1 };
    expect(h.c.sendQuick(msg)).toBe(false); // not sharing
    await h.start();
    expect(h.c.sendQuick(msg)).toBe(true);
    expect(h.sent.filter((s) => s.event === 'quick_msg')).toHaveLength(1);
    h.handlers['ride:e1:1']!.onState('lost');
    await jest.advanceTimersByTimeAsync(10);
    expect(h.c.sendQuick(msg)).toBe(false);
  });
});
