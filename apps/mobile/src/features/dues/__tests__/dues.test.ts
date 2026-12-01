import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { addChallan, allDues, deleteAllDues, getDues, removeChallan, restoreChallan, setChallanPaid, setTokenPaidUntil } from '../store';
import { attentionItems, unpaid, unpaidTotal } from '../summary';

const mockMem = new Map<string, string>();
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));

const today = new Date(2026, 11, 1);
const day = (n: number) => { const d = new Date(2026, 11, 1 + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

describe('dues store (on this phone)', () => {
  beforeEach(() => mockMem.clear());
  it('token tax date is saved with when it was entered, and can be cleared', () => {
    const d = setTokenPaidUntil('b1', 'CD70', '2027-06-30', 1000);
    expect(d).toMatchObject({ tokenPaidUntil: '2027-06-30', tokenUpdatedAt: 1000, bikeLabel: 'CD70' });
    expect(setTokenPaidUntil('b1', 'CD70', null).tokenUpdatedAt).toBeNull();
  });
  it('a challan is added unpaid, then marked paid with the day', () => {
    const c = addChallan('b1', 'CD70', { number: ' E-123 ', amountPkr: 2000, date: '2026-11-12' });
    expect(c).toMatchObject({ number: 'E-123', paid: false });
    setChallanPaid('b1', c.id, true, '2026-12-01');
    expect(getDues('b1').challans[0]).toMatchObject({ paid: true, paidOn: '2026-12-01' });
    setChallanPaid('b1', c.id, false, '2026-12-02');
    expect(getDues('b1').challans[0]).toMatchObject({ paid: false, paidOn: null });
  });
  it('delete can be undone, once', () => {
    const c = addChallan('b1', 'CD70', { number: 'X', amountPkr: null, date: null });
    const gone = removeChallan('b1', c.id)!;
    expect(getDues('b1').challans).toHaveLength(0);
    restoreChallan('b1', gone);
    restoreChallan('b1', gone);
    expect(getDues('b1').challans).toHaveLength(1);
  });
  it('damaged saved data reads as nothing entered; delete-all empties it', () => {
    mockMem.set('dues.v1', '[1,2]');
    expect(allDues()).toEqual([]);
    addChallan('b1', 'CD70', { number: 'X', amountPkr: null, date: null });
    deleteAllDues();
    expect(allDues()).toEqual([]);
  });
  it('privacy: the store never imports Supabase, analytics, the network, or asks for a CNIC', () => {
    const src = readFileSync(join(__dirname, '../store.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(src).not.toMatch(/supabase|analytics|sentry|fetch\(|XMLHttpRequest|cnic/i);
  });
});

describe('what needs attention', () => {
  const dues = (o: object) => ({ bikeId: 'b1', bikeLabel: 'CD70', tokenPaidUntil: null, tokenUpdatedAt: null, reminderIds: [], challans: [], ...o }) as never;
  it('token tax: quiet beyond 30 days, shown within 30, shown when expired', () => {
    expect(attentionItems([dues({ tokenPaidUntil: day(31) })], today)).toEqual([]);
    expect(attentionItems([dues({ tokenPaidUntil: day(30) })], today)).toHaveLength(1);
    const e = attentionItems([dues({ tokenPaidUntil: day(-5) })], today)[0]!;
    expect(e).toMatchObject({ kind: 'token' });
    expect((e as { expiry: { level: string } }).expiry.level).toBe('expired');
  });
  it('an unpaid challan appears with its count and total; paid ones never do', () => {
    const d = dues({ challans: [{ id: 'a', number: '1', amountPkr: 2000, date: null, paid: false, paidOn: null }, { id: 'b', number: '2', amountPkr: 500, date: null, paid: false, paidOn: null }, { id: 'c', number: '3', amountPkr: 9999, date: null, paid: true, paidOn: day(-1) }] });
    expect(attentionItems([d], today)).toEqual([{ kind: 'challan', bikeId: 'b1', bikeLabel: 'CD70', count: 2, totalPkr: 2500 }]);
    expect(unpaid(d)).toHaveLength(2);
    expect(unpaidTotal(d)).toBe(2500);
  });
  it('marking the last challan paid clears the Home card', () => {
    const c = addChallan('b1', 'CD70', { number: 'X', amountPkr: 1000, date: null });
    expect(attentionItems(allDues(), today)).toHaveLength(1);
    setChallanPaid('b1', c.id, true, day(0));
    expect(attentionItems(allDues(), today)).toEqual([]);
  });
  it('challans first, then the soonest token expiry; expired before upcoming', () => {
    const list = attentionItems([
      dues({ bikeId: 'a', bikeLabel: 'A', tokenPaidUntil: day(20) }),
      dues({ bikeId: 'b', bikeLabel: 'B', tokenPaidUntil: day(-3) }),
      dues({ bikeId: 'c', bikeLabel: 'C', challans: [{ id: 'x', number: '1', amountPkr: 1, date: null, paid: false, paidOn: null }] }),
    ], today);
    expect(list.map((i) => i.bikeLabel)).toEqual(['B', 'C', 'A']);
  });
  it('nothing entered: nothing to show', () => expect(attentionItems([dues({})], today)).toEqual([]));
});
