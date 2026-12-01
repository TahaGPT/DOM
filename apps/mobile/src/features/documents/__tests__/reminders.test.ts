import { cancelReminders, plannedReminders, rescheduleReminders } from '../reminders';

const mockSchedule = jest.fn(async () => `id${Math.random()}`);
const mockCancel = jest.fn(async () => {});
const mockPerm = jest.fn(async () => ({ granted: true }));
jest.mock('expo-notifications', () => ({
  getPermissionsAsync: () => mockPerm(),
  scheduleNotificationAsync: (...a: unknown[]) => (mockSchedule as (...x: unknown[]) => Promise<string>)(...a),
  cancelScheduledNotificationAsync: (...a: unknown[]) => (mockCancel as (...x: unknown[]) => Promise<void>)(...a),
  SchedulableTriggerInputTypes: { DATE: 'date' },
}));

const txt = (n: number) => ({ title: 'T', body: `in ${n}` });

describe('plannedReminders (fake clock)', () => {
  it('30, 7 and 1 day before, at 09:00', () => {
    const r = plannedReminders('2027-03-03', new Date(2026, 11, 1));
    expect(r.map((x) => x.daysBefore)).toEqual([30, 7, 1]);
    expect(r[0]!.at).toEqual(new Date(2027, 1, 1, 9, 0, 0));
    expect(r[2]!.at).toEqual(new Date(2027, 2, 2, 9, 0, 0));
  });
  it('skips the ones already in the past', () => {
    expect(plannedReminders('2026-12-05', new Date(2026, 11, 1)).map((x) => x.daysBefore)).toEqual([1]);
    expect(plannedReminders('2026-11-30', new Date(2026, 11, 1))).toEqual([]);
  });
  it('no date, no reminders', () => expect(plannedReminders(null)).toEqual([]));
});

describe('rescheduleReminders', () => {
  beforeEach(() => jest.clearAllMocks());
  it('cancels the old ones, schedules the new ones, returns their ids', async () => {
    const ids = await rescheduleReminders(['old1', 'old2'], '2027-03-03', txt, new Date(2026, 11, 1));
    expect(mockCancel).toHaveBeenCalledTimes(2);
    expect(mockSchedule).toHaveBeenCalledTimes(3);
    expect(ids).toHaveLength(3);
  });
  it('changing the date to the past leaves nothing scheduled', async () => {
    expect(await rescheduleReminders(['old'], '2020-01-01', txt, new Date(2026, 11, 1))).toEqual([]);
    expect(mockCancel).toHaveBeenCalledTimes(1);
    expect(mockSchedule).not.toHaveBeenCalled();
  });
  it('notifications off: nothing scheduled, and no crash', async () => {
    mockPerm.mockResolvedValueOnce({ granted: false });
    expect(await rescheduleReminders([], '2027-03-03', txt, new Date(2026, 11, 1))).toEqual([]);
    expect(mockSchedule).not.toHaveBeenCalled();
  });
  it('a failing notification service is not fatal', async () => {
    mockSchedule.mockRejectedValueOnce(new Error('boom'));
    expect(await rescheduleReminders([], '2027-03-03', txt, new Date(2026, 11, 1))).toEqual([]);
  });
  it('cancel survives an already-fired id', async () => {
    mockCancel.mockRejectedValueOnce(new Error('gone'));
    await expect(cancelReminders(['x'])).resolves.toBeUndefined();
  });
});
