import { buildStatuses, statusText, usedFraction } from '../status';
import { newlyDue, dateReminderAt } from '../alerts';
import type { ReminderRule, ServiceRecord } from '../api';

const rule = (o: Partial<ReminderRule>): ReminderRule => ({ id: 'r', bikeId: 'b', type: 'oil', intervalKm: 1000, intervalDays: 90, baseKm: 10000, baseDate: '2026-09-01', ...o });
const rec = (o: Partial<ServiceRecord>): ServiceRecord => ({ id: 'x', bikeId: 'b', type: 'oil', doneOn: '2026-11-01', odometerKm: 12000, costPkr: null, workshop: null, note: null, ...o });
const today = '2026-12-01';

jest.mock('expo-notifications', () => ({ getPermissionsAsync: async () => ({ granted: true }), scheduleNotificationAsync: jest.fn(async () => 'id'), cancelScheduledNotificationAsync: jest.fn(async () => {}), SchedulableTriggerInputTypes: { DATE: 'date' } }));
jest.mock('@/lib/kv', () => ({ kv: { get: () => null, set: () => {}, getJson: <T,>(_k: string, f: T) => f } }));

describe('buildStatuses', () => {
  it('counts from the last record of that type, not from set-up', () => {
    const [s] = buildStatuses([rule({})], [rec({ odometerKm: 12000 })], 12100, today);
    expect(s).toMatchObject({ lastKm: 12000, lastFrom: 'record' });
    expect(s!.due.kmLeft).toBe(900);
  });
  it('a service logged now recalculates the next due immediately', () => {
    const before = buildStatuses([rule({})], [], 13000, today)[0]!;
    expect(before.due.status).toBe('overdue');
    const after = buildStatuses([rule({})], [rec({ doneOn: today, odometerKm: 13000 })], 13000, today)[0]!;
    expect(after.due).toMatchObject({ status: 'ok', dueKm: 14000 });
  });
  it('with nothing logged it counts from when the reminder was set up', () => {
    const s = buildStatuses([rule({ intervalDays: null })], [], 10400, today)[0]!;
    expect(s).toMatchObject({ lastFrom: 'setup', lastKm: 10000 });
    expect(s.due.kmLeft).toBe(600);
  });
  it('another type of service does not reset it', () => {
    expect(buildStatuses([rule({})], [rec({ type: 'chain' })], 12100, today)[0]!.lastFrom).toBe('setup');
  });
  it('the most urgent comes first', () => {
    const list = buildStatuses([rule({ type: 'chain', intervalKm: 5000, intervalDays: null }), rule({ type: 'oil', intervalKm: 100, intervalDays: null })], [], 10150, today);
    expect(list.map((s) => s.type)).toEqual(['oil', 'chain']);
  });
});

describe('statusText', () => {
  const d = (o: object) => ({ status: 'ok', dueKm: null, dueDate: null, kmLeft: null, daysLeft: null, basis: null, ...o }) as never;
  it('words for every state', () => {
    expect(statusText(d({ basis: 'km', status: 'ok', kmLeft: 157 }))).toEqual({ key: 'maintenance.status.inKm', params: { km: 157 } });
    expect(statusText(d({ basis: 'km', status: 'due', kmLeft: 0 })).key).toBe('maintenance.status.dueNow');
    expect(statusText(d({ basis: 'km', status: 'overdue', kmLeft: -200 }))).toEqual({ key: 'maintenance.status.overdueKm', params: { km: 200 } });
    expect(statusText(d({ basis: 'date', status: 'ok', daysLeft: 23 }))).toEqual({ key: 'maintenance.status.inDays', params: { count: 23 } });
    expect(statusText(d({ basis: 'date', status: 'overdue', daysLeft: -3 }))).toEqual({ key: 'maintenance.status.overdueDays', params: { count: 3 } });
    expect(statusText(d({})).key).toBe('maintenance.status.none');
  });
});

describe('usedFraction', () => {
  it('uses whichever interval is further along, clamped to 0..1', () => {
    const s = buildStatuses([rule({})], [rec({ odometerKm: 12000, doneOn: '2026-11-01' })], 12500, today)[0]!;
    expect(usedFraction(s, 12500, today)).toBe(0.5);
    expect(usedFraction(s, 99999, today)).toBe(1);
  });
});

describe('notifications', () => {
  it('one notice per service per due point per level', () => {
    const st = buildStatuses([rule({ type: 'oil', intervalDays: null })], [], 10950, today); // soon
    const a = newlyDue('b', st, {});
    expect(a.fresh).toHaveLength(1);
    expect(newlyDue('b', st, a.seen).fresh).toHaveLength(0); // already told
    const worse = buildStatuses([rule({ type: 'oil', intervalDays: null })], [], 11200, today); // overdue: a new level, tell again
    expect(newlyDue('b', worse, a.seen).fresh).toHaveLength(1);
  });
  it('services that are fine never notify', () => {
    expect(newlyDue('b', buildStatuses([rule({})], [rec({ doneOn: today, odometerKm: 12000 })], 12010, today), {}).fresh).toEqual([]);
  });
  it('after a new service the next due point can notify again', () => {
    const first = newlyDue('b', buildStatuses([rule({ intervalDays: null })], [], 10950, today), {});
    const next = buildStatuses([rule({ intervalDays: null })], [rec({ doneOn: today, odometerKm: 11000 })], 11950, today);
    expect(newlyDue('b', next, first.seen).fresh).toHaveLength(1);
  });
  it('the date reminder is 7 days before at 09:00, and only while still in the future', () => {
    expect(dateReminderAt('2027-03-10', new Date(2026, 11, 1))).toEqual(new Date(2027, 2, 3, 9, 0, 0));
    expect(dateReminderAt('2026-12-05', new Date(2026, 11, 1))).toBeNull();
    expect(dateReminderAt(null)).toBeNull();
  });
});
