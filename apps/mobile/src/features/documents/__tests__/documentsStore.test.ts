import { deleteAllDocs, deleteDoc, findSlot, getDoc, listDocs, originalsCheckEnabled, saveDoc, setOriginalsCheck, setReminderIds, storePhoto } from '../documentsStore';

const mockMem = new Map<string, string>();
const mockDeleted: string[] = [];
const mockCopies: string[] = [];
jest.mock('@/lib/kv', () => ({
  kv: {
    get: (k: string) => mockMem.get(k) ?? null,
    set: (k: string, v: string) => void mockMem.set(k, v),
    getJson: <T,>(k: string, f: T): T => (mockMem.has(k) ? (JSON.parse(mockMem.get(k)!) as T) : f),
  },
}));
jest.mock('expo-file-system', () => {
  class Directory { uri: string; constructor(...p: unknown[]) { this.uri = p.map((x) => (typeof x === 'string' ? x : (x as { uri: string }).uri)).join('/'); } create() {} }
  class File {
    uri: string;
    exists = true;
    constructor(...p: unknown[]) { this.uri = p.map((x) => (typeof x === 'string' ? x : (x as { uri: string }).uri)).join('/'); }
    async copy(dest: { uri: string }) { mockCopies.push(`${this.uri}->${dest.uri}`); }
    delete() { mockDeleted.push(this.uri); }
  }
  return { Directory, File, Paths: { document: { uri: 'file:///doc' } } };
});

const input = { type: 'licence' as const, bikeId: null, bikeLabel: null, photos: ['file:///doc/papers/a.jpg'], number: 'ABC123', issueDate: '2022-03-03', expiryDate: '2027-03-03', note: '' };

describe('documents store', () => {
  beforeEach(() => { mockMem.clear(); mockDeleted.length = 0; mockCopies.length = 0; });
  it('saves, lists and reads back (on this phone: no network is involved)', () => {
    const d = saveDoc(input, undefined, 1000);
    expect(listDocs()).toHaveLength(1);
    expect(getDoc(d.id)).toMatchObject({ type: 'licence', number: 'ABC123', updatedAt: 1000 });
  });
  it('editing keeps the id and the reminder ids', () => {
    const d = saveDoc(input);
    setReminderIds(d.id, ['r1']);
    const e = saveDoc({ ...input, expiryDate: '2028-01-01' }, d.id);
    expect(e.id).toBe(d.id);
    expect(e.reminderIds).toEqual(['r1']);
    expect(listDocs()).toHaveLength(1);
  });
  it('one slot per type and bike', () => {
    saveDoc({ ...input, type: 'insurance', bikeId: 'b1', bikeLabel: 'CD70' });
    expect(findSlot('insurance', 'b1')).not.toBeNull();
    expect(findSlot('insurance', 'b2')).toBeNull();
    expect(findSlot('licence', null)).toBeNull();
  });
  it('deleting removes the photos from the phone', () => {
    const d = saveDoc({ ...input, photos: ['file:///a.jpg', 'file:///b.jpg'] });
    deleteDoc(d.id);
    expect(listDocs()).toHaveLength(0);
    expect(mockDeleted).toEqual(['file:///a.jpg', 'file:///b.jpg']);
  });
  it('"also delete papers from this phone" removes everything', () => {
    saveDoc(input);
    saveDoc({ ...input, type: 'permit', photos: ['file:///p.jpg'] });
    deleteAllDocs();
    expect(listDocs()).toEqual([]);
    expect(mockDeleted).toHaveLength(2);
  });
  it('a photo is copied into DOM storage, not left in the camera cache', async () => {
    const uri = await storePhoto('file:///cache/camera.jpg');
    expect(uri).toMatch(/^file:\/\/\/doc\/papers\/p\d+\.jpg$/);
    expect(mockCopies[0]).toContain('file:///cache/camera.jpg->');
  });
  it('limits the notes and the number', () => {
    const d = saveDoc({ ...input, note: 'x'.repeat(500), number: 'y'.repeat(99) });
    expect(d.note).toHaveLength(200);
    expect(d.number).toHaveLength(40);
  });
  it('damaged saved data reads as an empty wallet', () => {
    mockMem.set('papers.v1', '{"not":"a list"}');
    expect(listDocs()).toEqual([]);
  });
  it('the originals reminder is off until switched on', () => {
    expect(originalsCheckEnabled()).toBe(false);
    setOriginalsCheck(true);
    expect(originalsCheckEnabled()).toBe(true);
  });
});
