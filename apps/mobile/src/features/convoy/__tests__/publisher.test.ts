import { createPublisher } from '../publisher';
import type { PosMessage } from '../protocol';

let now = 1_000_000;
const make = () => {
  const sent: PosMessage[] = [];
  return { sent, p: createPublisher({ uid: 'me', send: (m) => !!sent.push(m), battery: () => 80, now: () => now }) };
};
const fix = (speed: number, lat = 33.7) => ({ t: now, lat, lng: 73.05, speed, heading: 90, acc: 8 });
/** one GPS fix per second for `seconds` */
const drive = (p: ReturnType<typeof make>['p'], speed: number, seconds: number) => {
  for (let i = 0; i < seconds; i++) {
    p.offer(fix(speed));
    now += 1000;
  }
};

it('sends every 3 s while moving and every 10 s while stopped', () => {
  const moving = make();
  drive(moving.p, 12, 30);
  expect(moving.sent).toHaveLength(10);
  const still = make();
  drive(still.p, 0, 30);
  expect(still.sent).toHaveLength(3);
  expect(still.sent[0]).toMatchObject({ uid: 'me', battery: 80, fixAgeMs: 0 });
});

it('marks a re-sent fix with its age and stops re-sending after 60 s without GPS', () => {
  const { p, sent } = make();
  p.offer(fix(0));
  for (let i = 0; i < 12; i++) {
    now += 10_000;
    p.tick();
  }
  expect(sent.map((m) => m.fixAgeMs)).toEqual([0, 10_000, 20_000, 30_000, 40_000, 50_000, 60_000]);
});

it('sends nothing after stop()', () => {
  const { p, sent } = make();
  p.offer(fix(10));
  p.stop();
  now += 60_000;
  p.offer(fix(10));
  p.tick();
  expect(sent).toHaveLength(1);
});

it('a fix that could not go out does not delay the next try', () => {
  let online = false;
  const sent: PosMessage[] = [];
  const p = createPublisher({ uid: 'me', send: (m) => online && !!sent.push(m), battery: () => null, now: () => now });
  p.offer(fix(0));
  expect(p.lastSentAt()).toBeNull();
  online = true;
  now += 500;
  expect(p.tick()).toBe(true);
  expect(sent).toHaveLength(1);
});

it('the position the phone already had is sent with its real age', () => {
  const { p, sent } = make();
  p.offer(fix(0), 20_000);
  expect(sent[0]!.fixAgeMs).toBe(20_000);
});
