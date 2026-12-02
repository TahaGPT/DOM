import en from '@/locales/en/common.json';
import ur from '@/locales/ur/common.json';

const flat = (o: Record<string, unknown>, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? flat(v as Record<string, unknown>, `${p}${k}.`) : [`${p}${k}`]));

describe('planner strings', () => {
  it('Urdu has every planner string English has (including the ones chosen at run time), and none is empty', () => {
    const e = flat((en as unknown as { planner: Record<string, unknown> }).planner).sort();
    const u = flat((ur as unknown as { planner: Record<string, unknown> }).planner).sort();
    expect(u).toEqual(e);
    for (const key of e) {
      const get = (root: unknown) => key.split('.').reduce((a: any, k) => a?.[k], root as never);
      expect(String(get((en as any).planner)).length).toBeGreaterThan(0);
      expect(String(get((ur as any).planner)).length).toBeGreaterThan(0);
    }
  });
  it('the run-time keys the screens build all exist', () => {
    const p = (en as any).planner;
    for (const k of ['fastest', 'curvy', 'noHighways']) { expect(p.profiles[k]).toBeTruthy(); expect(p.profileHelp[k]).toBeTruthy(); }
    for (const k of ['bike-range', 'fuel-log', 'tank-default', 'default']) expect(p.rangeSource[k]).toBeTruthy();
    for (const k of ['fuel', 'ev', 'mechanic', 'tyre', 'hospital', 'police']) expect(p.cat[k]).toBeTruthy();
    for (const k of ['rescue', 'police', 'motorway', 'ambulance_edhi']) expect(p.service[k]).toBeTruthy();
  });
});
