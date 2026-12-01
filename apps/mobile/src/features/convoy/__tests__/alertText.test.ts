import type { AlertEvent } from '@dom/engine/convoy';
import i18n, { initI18n } from '@/lib/i18n';
import { alertText, pingText } from '../alertDelivery';

jest.mock('@/lib/supabase', () => ({ getSupabase: jest.fn(), isSupabaseConfigured: () => true }));

// The real translations, not a stand-in: a missing key would be SPOKEN to the rider ("convoy dot dist dot km").
const ev = (kind: string, target: string, params: Record<string, string | number>): AlertEvent =>
  ({ key: 'k', riderId: 'r', kind, target, priority: 'high', textKey: `convoy.alert.${kind}.${target}`, params, text: 'ENGLISH FALLBACK' }) as never;

const cases: [string, string, Record<string, string | number>][] = [
  ['behind', 'self', { gapM: 1400, distance: 'x' }],
  ['behind', 'leadSweep', { name: 'Ali', gapM: 800, distance: 'x' }],
  ['ahead', 'self', { gapM: 2000, distance: 'x' }],
  ['ahead', 'leadSweep', { name: 'Hamza', gapM: 1000, distance: 'x' }],
  ['back', 'self', {}],
  ['signal_lost', 'leadSweep', { name: 'Ali', minutes: 3 }],
  ['stopped', 'leadSweep', { name: 'Ali', gapM: 1800, distance: 'x' }],
];

describe.each(['en', 'ur'] as const)('spoken alert text (%s)', (lang) => {
  beforeAll(() => initI18n(lang));
  const t = (k: string, o?: Record<string, unknown>) => String(i18n.getFixedT(lang)(k as never, o as never));

  it.each(cases)('%s → %s reads as words, with no key or placeholder left in it', (kind, target, params) => {
    const text = alertText(ev(kind, target, params), t);
    expect(text).not.toMatch(/convoy\.|\{\{|ENGLISH FALLBACK/);
    expect(text.length).toBeGreaterThan(8);
  });

  it('says one kilometre, 1.4 kilometres and metres properly', () => {
    const behind = (gapM: number) => alertText(ev('behind', 'self', { gapM, distance: 'x' }), t);
    if (lang === 'en') {
      expect(behind(1000)).toBe("You're 1 kilometre behind the group.");
      expect(behind(1400)).toBe("You're 1.4 kilometres behind the group.");
      expect(behind(800)).toBe("You're 800 metres behind the group.");
    } else {
      expect(behind(1400)).toContain('1.4');
      expect(behind(800)).toContain('800');
    }
  });

  it('pings read as words too', () => {
    for (const kind of ['regroup', 'regroup_cancel', 'pulling_over'] as const) expect(pingText(kind, 'Ali', t)).not.toMatch(/convoy\./);
  });
});
