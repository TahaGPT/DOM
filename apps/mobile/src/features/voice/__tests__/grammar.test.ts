/**
 * grammar.test.ts (F2.4 §9)
 *
 * Table-driven test with ≥ 40 phrases covering English + Roman Urdu synonyms,
 * fillers, low-confidence clarification, and unrecognised phrases.
 */
import { parseVoiceCommand, type VoiceIntent } from '../grammar';

const CASES: [string, VoiceIntent['intent'], string?][] = [
  ['status', 'status'],
  ['what is my speed', 'status'],
  ['hey dom status please', 'status'],
  ['distance', 'status'],
  ['kitni speed hai', 'status'],
  ['kya haal', 'status'],

  ['find fuel', 'find', 'fuel'],
  ['fuel', 'find', 'fuel'],
  ['petrol', 'find', 'fuel'],
  ['find petrol', 'find', 'fuel'],
  ['petrol pump', 'find', 'fuel'],
  ['nearest petrol pump please', 'find', 'fuel'],
  ['pso', 'find', 'fuel'],
  ['shell', 'find', 'fuel'],
  ['diesel', 'find', 'fuel'],
  ['tel dhundo bhai', 'find', 'fuel'],

  ['mechanic', 'find', 'mechanic'],
  ['find mechanic', 'find', 'mechanic'],
  ['mistri', 'find', 'mechanic'],
  ['zara mistri dhundo', 'find', 'mechanic'],
  ['workshop', 'find', 'mechanic'],
  ['garage', 'find', 'mechanic'],

  ['tyre', 'find', 'tyre'],
  ['tire', 'find', 'tyre'],
  ['puncture', 'find', 'tyre'],
  ['puncture wala', 'find', 'tyre'],
  ['pancher', 'find', 'tyre'],
  ['flat', 'find', 'tyre'],

  ['ev', 'find', 'ev'],
  ['charger', 'find', 'ev'],
  ['charging station', 'find', 'ev'],

  ['hospital', 'find', 'hospital'],
  ['haspatal', 'find', 'hospital'],
  ['doctor', 'find', 'hospital'],

  ['regroup', 'regroup'],
  ['pulling over', 'regroup'],
  ['ruk raha hoon', 'regroup'],
  ['ruko', 'regroup'],

  ["I'm OK", 'im_ok'],
  ['im ok', 'im_ok'],
  ['theek hoon', 'im_ok'],

  ['SOS', 'sos'],
  ['emergency', 'sos'],
  ['bachao', 'sos'],

  ['stop ride', 'stop_ride'],
  ['ride band karo', 'stop_ride'],

  ['yes, send', 'confirm_yes'],
  ['haan bhejo', 'confirm_yes'],
  ['cancel', 'cancel'],
  ['choro', 'cancel'],
];

describe('parseVoiceCommand', () => {
  it.each(CASES.map(([phrase, expectedIntent, expectedSlot]) => ({ phrase, expectedIntent, expectedSlot })))(
    'parses "$phrase" -> $expectedIntent ($expectedSlot)',
    ({ phrase, expectedIntent, expectedSlot }) => {
      const res = parseVoiceCommand(phrase);
      expect(res.intent).toBe(expectedIntent);
      if (expectedSlot && res.intent === 'find') {
        expect(res.slot).toBe(expectedSlot);
      }
    },
  );

  it('returns clarify for unrecognised gibberish', () => {
    expect(parseVoiceCommand('blargle flargle').intent).toBe('clarify');
    expect(parseVoiceCommand('').intent).toBe('clarify');
  });

  it('returns clarify when STT confidence is below 0.6', () => {
    expect(parseVoiceCommand('find fuel', 0.4).intent).toBe('clarify');
  });
});


describe('quick message commands (F4.6)', () => {
  it.each([
    ['tell the group fuel stop', 'fuel_stop', 'all'],
    ['tell everyone police check ahead', 'police_check', 'all'],
    ['Tell lead I\'m OK', 'im_ok', 'lead'],
    ['message the group chai break', 'food_break', 'all'],
    ['send the leader slow down', 'slow_down', 'lead'],
    ['group ko batao petrol pump', 'fuel_stop', 'all'],
    ['lead ko bolo wait for me', 'wait_for_me', 'lead'],
  ])('%s', (said, phrase, to) => {
    expect(parseVoiceCommand(said)).toMatchObject({ intent: 'quick_msg', phrase, to });
  });

  it('is not confused with commands that share words, and never guesses', () => {
    expect(parseVoiceCommand('find fuel')).toMatchObject({ intent: 'find' });
    expect(parseVoiceCommand("i'm ok")).toMatchObject({ intent: 'im_ok' });
    expect(parseVoiceCommand('regroup')).toMatchObject({ intent: 'regroup' });
    expect(parseVoiceCommand('tell the group banana')).toMatchObject({ intent: 'clarify' });
    expect(parseVoiceCommand('tell the group fuel stop', 0.4)).toMatchObject({ intent: 'clarify' });
  });
});
