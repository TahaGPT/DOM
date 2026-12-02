import { clearHistory, extendBeacon, history, markArrived, notifyArrived, ping, startBeacon } from '../api';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
const sb = (v: unknown) => jest.requireMock('@/lib/supabase').getSupabase.mockReturnValue(v);

describe('beacon API', () => {
  it('start passes the destination and the people, and returns the link token', async () => {
    const rpc = jest.fn(async () => ({ data: [{ id: 'b1', token: 'tok', expires_at: '2026-12-10T22:00:00Z' }], error: null }));
    sb({ rpc });
    const r = await startBeacon({ lat: 35.3, lng: 74, label: 'Naran' }, [{ name: 'Mom', phone: '+923001234567' }], 12);
    expect(r).toEqual({ id: 'b1', token: 'tok', expiresAt: '2026-12-10T22:00:00Z' });
    expect(rpc).toHaveBeenCalledWith('start_beacon', { p_dest_lat: 35.3, p_dest_lng: 74, p_dest_label: 'Naran', p_recipients: [{ name: 'Mom', phone: '+923001234567' }], p_hours: 12 });
  });
  it('no destination sends nulls (not zeros)', async () => {
    const rpc = jest.fn(async () => ({ data: [{ id: 'b1', token: 't', expires_at: 'x' }], error: null }));
    sb({ rpc });
    await startBeacon(null, [{ name: 'A', phone: '+923001234567' }], 4);
    expect(rpc).toHaveBeenCalledWith('start_beacon', expect.objectContaining({ p_dest_lat: null, p_dest_lng: null, p_dest_label: null }));
  });
  it('a server error is thrown', async () => {
    sb({ rpc: async () => ({ data: null, error: { message: 'BAD_RECIPIENTS' } }) });
    await expect(startBeacon(null, [], 12)).rejects.toThrow('BAD_RECIPIENTS');
  });
  it('ping answers whether the beacon is still live', async () => {
    sb({ rpc: async () => ({ data: false, error: null }) });
    expect(await ping('t', { lat: 1, lng: 2 }, 80, 40)).toBe(false);
  });
  it('arrival: newly only the first time', async () => {
    sb({ rpc: async () => ({ data: [{ id: 'b1', newly: true }], error: null }) });
    expect(await markArrived()).toEqual({ id: 'b1', newly: true });
  });
  it('extend returns the new end time', async () => {
    sb({ rpc: async () => ({ data: '2026-12-11T00:00:00Z', error: null }) });
    expect(await extendBeacon(2)).toBe('2026-12-11T00:00:00Z');
  });
  it('history keeps names only (no phone numbers exist in it)', async () => {
    sb({ rpc: async () => ({ data: [{ id: 'b1', dest_label: 'Naran', recipient_names: ['Mom', 'Sara'], starts_at: 's', expires_at: 'e', arrived_at: 'a', stopped_at: 'a' }], error: null }) });
    const h = await history();
    expect(h[0]).toMatchObject({ destLabel: 'Naran', names: ['Mom', 'Sara'], arrivedAt: 'a' });
    expect(JSON.stringify(h)).not.toContain('+92');
  });
  it('notify maps the server answer and passes no phone numbers to it', async () => {
    const invoke = jest.fn(async () => ({ data: { smsAvailable: true, sent: 2, failed: 0, message: 'DOM: …', results: [{ name: 'Mom', ok: true }] }, error: null }));
    sb({ functions: { invoke } });
    const r = await notifyArrived();
    expect(r).toMatchObject({ smsAvailable: true, sent: 2, failed: 0 });
    expect(invoke).toHaveBeenCalledWith('beacon-notify', { body: { kind: 'arrived' } });
  });
  it('clear history calls the function', async () => {
    const rpc = jest.fn(async () => ({ data: null, error: null }));
    sb({ rpc });
    await clearHistory();
    expect(rpc).toHaveBeenCalledWith('clear_beacon_history', {});
  });
});
