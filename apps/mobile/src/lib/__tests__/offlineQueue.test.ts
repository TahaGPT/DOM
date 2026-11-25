import { backoffDelay, createOfflineQueue, memoryStore, MAX_ATTEMPTS, MAX_DELAY_MS, uuidV4, type Handler } from '../offlineQueue';

function setup(handler: Handler, opts: { online?: boolean } = {}) {
  let t = 1_000_000;
  let online = opts.online ?? false;
  let n = 0;
  const store = memoryStore();
  const q = createOfflineQueue({
    store,
    handlers: { 'test.send': handler },
    isOnline: () => online,
    now: () => t,
    random: () => 0,
    newId: () => `id-${++n}`,
  });
  return { q, store, advance: (ms: number) => (t += ms), setOnline: (v: boolean) => (online = v) };
}

describe('offline queue', () => {
  it('saves offline as pending, then sends exactly once when back online', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const { q, setOnline } = setup(handler);
    const id = q.enqueue('test.send', { a: 1 });
    expect(q.get(id)?.status).toBe('pending');
    await q.flush(); // still offline
    expect(handler).not.toHaveBeenCalled();
    setOnline(true);
    await q.flush();
    await q.flush();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0]).toMatchObject({ id, kind: 'test.send', payload: { a: 1 } });
    expect(q.get(id)?.status).toBe('sent');
  });

  it('never sends the same item twice even when flush runs concurrently', async () => {
    let release!: () => void;
    const handler = jest.fn(() => new Promise<void>((r) => (release = r)));
    const { q } = setup(handler, { online: true });
    q.enqueue('test.send', {});
    const a = q.flush();
    const b = q.flush();
    const c = q.flush();
    release();
    await Promise.all([a, b, c]);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('backs off after failures, then marks failed after MAX_ATTEMPTS; manual retry works', async () => {
    const handler = jest.fn().mockRejectedValue(new Error('500'));
    const { q, advance } = setup(handler, { online: true });
    const id = q.enqueue('test.send', {});
    const delays: number[] = [];
    for (let i = 0; i < MAX_ATTEMPTS; i++) {
      const before = q.get(id)!;
      await q.flush();
      const after = q.get(id)!;
      if (after.status === 'pending') delays.push(after.nextAt - before.nextAt);
      await q.flush(); // not due yet → no extra call
      advance(MAX_DELAY_MS * 2);
    }
    expect(handler).toHaveBeenCalledTimes(MAX_ATTEMPTS);
    expect(q.get(id)).toMatchObject({ status: 'failed', attempts: MAX_ATTEMPTS, lastError: '500' });
    // delays grow (allowing for the clock advancing between attempts)
    expect(backoffDelay(1, () => 0)).toBeLessThan(backoffDelay(3, () => 0));

    handler.mockResolvedValue(undefined);
    q.retry(id);
    expect(q.get(id)).toMatchObject({ status: 'pending', attempts: 0 });
    await q.flush();
    expect(q.get(id)?.status).toBe('sent');
  });

  it('notifies subscribers through pending → sending → sent', async () => {
    const { q } = setup(jest.fn().mockResolvedValue(undefined), { online: true });
    const seen: string[] = [];
    q.subscribe((i) => seen.push(i.status));
    q.enqueue('test.send', {});
    await q.flush();
    expect(seen).toEqual(['pending', 'sending', 'sent']);
  });

  it('refuses unknown action kinds', () => {
    const { q } = setup(jest.fn());
    expect(() => q.enqueue('nope', {})).toThrow(/No queue handler/);
  });
});

describe('backoffDelay', () => {
  it('doubles from 2 s, caps at 5 min, and adds at most 20 % jitter', () => {
    expect(backoffDelay(0, () => 0)).toBe(2_000);
    expect(backoffDelay(1, () => 0)).toBe(4_000);
    expect(backoffDelay(4, () => 0)).toBe(32_000);
    expect(backoffDelay(20, () => 0)).toBe(MAX_DELAY_MS);
    expect(backoffDelay(1, () => 1)).toBe(4_800);
  });
});

describe('uuidV4', () => {
  it('produces RFC 4122 v4 ids that do not repeat', () => {
    const ids = new Set(Array.from({ length: 500 }, uuidV4));
    expect(ids.size).toBe(500);
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe('regression: flush with nothing due', () => {
  it('does not block later flushes (stale in-flight promise bug)', async () => {
    const handler = jest.fn().mockResolvedValue(undefined);
    const { q } = setup(handler, { online: true });
    await q.flush(); // empty queue
    q.enqueue('test.send', {});
    await q.flush();
    expect(handler).toHaveBeenCalledTimes(1);
  });
});
