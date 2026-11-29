import { queue } from '@/lib/queue';
import { rsvpBar, setRsvp, type RsvpStats } from '../rsvp';

jest.mock('@/lib/queue', () => ({ queue: { enqueue: jest.fn(() => 'q1') }, registerQueueHandler: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));
jest.mock('../reminders', () => ({ scheduleReminders: jest.fn(async () => 2), cancelReminders: jest.fn(async () => {}) }));

const ev = { status: 'published' as const, capacity: 10, approvalRequired: false };
const stats = (over: Partial<RsvpStats> = {}): RsvpStats => ({ going: 3, maybe: 1, waitlist: 0, pending: 0, myStatus: 'none', myWaitlistPosition: null, myDeclineReason: null, ...over });

it('the RSVP bar states each situation in words and offers the right actions', () => {
  expect(rsvpBar(ev, stats(), false)).toMatchObject({ stateKey: 'none', primary: 'going', secondary: 'maybe' });
  expect(rsvpBar(ev, stats({ myStatus: 'going' }), false)).toMatchObject({ stateKey: 'going', secondary: 'leave' });
  expect(rsvpBar(ev, stats({ myStatus: 'waitlist', myWaitlistPosition: 3 }), false)).toMatchObject({ stateKey: 'waitlist', params: { n: 3 }, primary: null });
  expect(rsvpBar(ev, stats({ myStatus: 'pending' }), false)).toMatchObject({ stateKey: 'pending', primary: null, secondary: 'leave' });
  expect(rsvpBar(ev, stats({ myStatus: 'declined', myDeclineReason: 'Beginners only' }), false)).toMatchObject({ stateKey: 'declined', params: { reason: 'Beginners only' }, primary: null, secondary: null });
  expect(rsvpBar({ ...ev, capacity: 3 }, stats(), false)).toMatchObject({ stateKey: 'full', primary: 'going' });
  expect(rsvpBar({ ...ev, status: 'cancelled' }, stats(), false)).toMatchObject({ stateKey: 'closed', primary: null });
  expect(rsvpBar(ev, stats({ myStatus: 'host' }), false)).toMatchObject({ stateKey: 'host', primary: null });
  expect(rsvpBar(ev, stats(), true)).toMatchObject({ stateKey: 'queued', primary: null });
});

it('offline: the RSVP is queued (shown as “Saved on phone”), never claimed as going', async () => {
  const enqueue = queue.enqueue as jest.Mock;
  const r = await setRsvp({ id: 'e1', title: 'Run', startsAt: '2026-12-05T02:00:00Z' }, 'going', () => false);
  expect(r).toEqual({ status: 'none', waitlistPosition: null, queued: true });
  expect(enqueue).toHaveBeenCalledWith('rsvp.set', expect.objectContaining({ eventId: 'e1', choice: 'going' }));
});

it('online: the server’s answer is returned and promoted riders are notified', async () => {
  const invoke = jest.fn(async () => ({ error: null }));
  const rpc = jest.fn(async () => ({ data: [{ status: 'left', waitlist_position: null, promoted: ['u9'] }], error: null }));
  jest.requireMock('@/lib/supabase').getSupabase.mockReturnValue({ rpc, functions: { invoke } });
  const r = await setRsvp({ id: 'e1', title: 'Run', startsAt: '2026-12-05T02:00:00Z' }, 'leave', () => true);
  expect(r).toEqual({ status: 'left', waitlistPosition: null, queued: false });
  expect(rpc).toHaveBeenCalledWith('rsvp', { p_event: 'e1', p_choice: 'leave' });
  expect(invoke).toHaveBeenCalledWith('push-fanout', { body: { kind: 'rsvp_promoted', eventId: 'e1', userIds: ['u9'] } });
});
