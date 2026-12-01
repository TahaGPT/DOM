import { createQuickSender } from '../sender';
import { createThrottle, parseQuickMsg, phraseFromSpeech, PHRASES, type QuickMsg } from '../phrases';
import { leadOrHostId } from '../../engineBridge';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

it('has eight phrases, each with an icon, in a fixed order', () => {
  expect(PHRASES.map((p) => p.id)).toEqual(['fuel_stop', 'pull_over', 'police_check', 'food_break', 'wait_for_me', 'slow_down', 'hazard_ahead', 'im_ok']);
  expect(PHRASES.every((p) => p.icon)).toBe(true);
});

it('understands what riders say, longest match first, in English and Roman Urdu', () => {
  expect(phraseFromSpeech('fuel stop')).toBe('fuel_stop');
  expect(phraseFromSpeech('petrol pump ahead')).toBe('fuel_stop');
  expect(phraseFromSpeech('police check ahead')).toBe('police_check');
  expect(phraseFromSpeech('chai break')).toBe('food_break');
  expect(phraseFromSpeech('slow down please')).toBe('slow_down');
  expect(phraseFromSpeech("i'm ok")).toBe('im_ok');
  expect(phraseFromSpeech('dheere')).toBe('slow_down');
  expect(phraseFromSpeech('banana')).toBeNull();
  expect(phraseFromSpeech('pumpkin')).toBeNull(); // whole words only
});

it('drops anything malformed or unknown from the channel, and cleans free text', () => {
  expect(parseQuickMsg(null)).toBeNull();
  expect(parseQuickMsg({ uid: 'a', id: 'm1', to: 'all' })).toBeNull();
  expect(parseQuickMsg({ uid: 'a', id: 'm1', to: 'all', phrase: 'launch_missiles' })).toBeNull();
  expect(parseQuickMsg({ uid: 'a', id: 'x'.repeat(65), phrase: 'fuel_stop' })).toBeNull();
  expect(parseQuickMsg({ uid: 'a', id: 'm1', to: 'lead', phrase: 'fuel_stop', text: 'ignored' })).toMatchObject({ to: 'lead', phrase: 'fuel_stop', text: null });
  const t = parseQuickMsg({ uid: 'a', id: 'm1', to: 'weird', text: `  hi\n${'x'.repeat(80)}` })!;
  expect(t.to).toBe('all');
  expect(t.text!.length).toBe(60);
  expect(t.text).not.toContain('\n');
  expect(parseQuickMsg({ uid: 'a', id: 'm1', retract: true })).toMatchObject({ retract: true, phrase: null });
});

it('lets a sender through once per gap, per sender', () => {
  const th = createThrottle(10_000);
  expect(th.allow('a', 0)).toBe(true);
  expect(th.allow('a', 9_999)).toBe(false);
  expect(th.allow('b', 5_000)).toBe(true);
  expect(th.allow('a', 10_000)).toBe(true);
});

describe('sender: undo window and the push', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());
  const make = (connected = true) => {
    const channel: QuickMsg[] = [];
    const pushed: QuickMsg[] = [];
    let n = 0;
    let t = 1_000_000;
    const s = createQuickSender({ myId: () => 'me', sendChannel: (m) => (connected ? !!channel.push(m) : false), pushLater: (m) => pushed.push(m), newId: () => `m${++n}`, now: () => t });
    return { s, channel, pushed, tick: (ms: number) => { t += ms; jest.advanceTimersByTime(ms); } };
  };

  it('sends at once and pushes only after the 5 s undo window', () => {
    const h = make();
    expect(h.s.send({ phrase: 'fuel_stop', to: 'all' })).toBe('sent');
    expect(h.channel).toHaveLength(1);
    expect(h.pushed).toHaveLength(0);
    h.tick(4_900);
    expect(h.pushed).toHaveLength(0);
    h.tick(200);
    expect(h.pushed.map((m) => m.id)).toEqual(['m1']);
    expect(h.s.undo()).toBe(false); // too late
  });

  it('undo within 5 s sends a retraction and the push never goes out', () => {
    const h = make();
    h.s.send({ phrase: 'police_check', to: 'lead' });
    h.tick(2_000);
    expect(h.s.undo()).toBe(true);
    expect(h.channel.at(-1)).toMatchObject({ id: 'm1', retract: true, to: 'lead' });
    h.tick(10_000);
    expect(h.pushed).toHaveLength(0);
  });

  it('is rate limited on the phone, refuses empty text, and says when it is not connected', () => {
    const h = make();
    expect(h.s.send({ phrase: 'fuel_stop', to: 'all' })).toBe('sent');
    h.tick(1_000);
    expect(h.s.send({ phrase: 'slow_down', to: 'all' })).toBe('tooFast');
    h.tick(2_500);
    expect(h.s.send({ text: '   ', to: 'all' })).toBe('empty');
    expect(h.s.send({ text: 'Hi all', to: 'all' })).toBe('sent');
    expect(h.pushed.map((m) => m.id)).toEqual(['m1']); // the first message's window closed when the next was sent
    expect(make(false).s.send({ phrase: 'im_ok', to: 'all' })).toBe('notConnected');
  });
});

it('"Lead only" goes to the Lead, or to the host when nobody is Lead or the Lead is not sharing', () => {
  const roster = { hostId: 'h', riders: [{ id: 'h', name: 'H', role: 'rider' as const }, { id: 'l', name: 'L', role: 'lead' as const }] };
  expect(leadOrHostId(roster, ['h', 'l'])).toBe('l');
  expect(leadOrHostId(roster, ['h'])).toBe('h');
  expect(leadOrHostId(roster, [])).toBeNull();
});
