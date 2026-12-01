import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import PapersScreen from '@/app/papers/index';
import ShowToOfficer from '@/app/papers/show';
import type { PaperDoc } from '../types';

const mockDocs: { list: PaperDoc[] } = { list: [] };
const mockPush = jest.fn();
const mockParams: { id?: string } = {};
jest.mock('../documentsStore', () => ({
  listDocs: () => mockDocs.list,
  originalsCheckEnabled: () => false,
  setOriginalsCheck: jest.fn(),
}));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() }, useFocusEffect: (f: () => void) => require('react').useEffect(f, []), useLocalSearchParams: () => mockParams }));
jest.mock('@/features/garage/useBikes', () => ({ useBikes: () => ({ bikes: [] }) }));
jest.mock('expo-brightness', () => ({ getBrightnessAsync: async () => 0.4, setBrightnessAsync: jest.fn(async () => {}) }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => {} }));

const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const doc = (over: Partial<PaperDoc>): PaperDoc => ({ id: 'd1', type: 'licence', bikeId: null, bikeLabel: null, photos: ['file:///a.jpg'], number: '', issueDate: null, expiryDate: day(12), note: '', reminderIds: [], updatedAt: 1, ...over });

describe('Papers screen', () => {
  beforeEach(() => { mockDocs.list = []; mockPush.mockClear(); delete mockParams.id; });
  it('empty: explains itself and offers to add the licence; the originals note is always there', async () => {
    await renderUI(<PapersScreen />);
    expect(screen.getByTestId('papers-empty')).toBeTruthy();
    expect(screen.getByTestId('add-licence-me')).toBeTruthy();
    expect(screen.getByTestId('papers-originals-note')).toHaveTextContent(/Carry the originals/);
    expect(screen.queryByTestId('papers-show-all')).toBeNull();
  });
  it('a saved licence shows its expiry in words and opens the officer view', async () => {
    mockDocs.list = [doc({})];
    await renderUI(<PapersScreen />);
    expect(screen.getByTestId('doc-expiry-d1')).toHaveTextContent('Expires in 12 days');
    expect(screen.queryByTestId('add-licence-me')).toBeNull();
    await fireEvent.press(screen.getByTestId('doc-show-d1'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/papers/show', params: { id: 'd1' } });
  });
  it('papers of a bike that could not be loaded (no signal) still appear, under its saved name', async () => {
    mockDocs.list = [doc({ id: 'd2', type: 'insurance', bikeId: 'b1', bikeLabel: 'Honda CD70' })];
    await renderUI(<PapersScreen />);
    expect(screen.getByText('Honda CD70')).toBeTruthy();
    expect(screen.getByTestId('doc-expiry-d2')).toBeTruthy();
    expect(screen.getByTestId('add-registration-b1')).toBeTruthy();
  });
  it('singular and plural read correctly (1 day / 2 days; ride history had the same plural fault)', async () => {
    mockDocs.list = [doc({ expiryDate: day(1) })];
    await renderUI(<PapersScreen />);
    expect(screen.getByTestId('doc-expiry-d1')).toHaveTextContent('Expires in 1 day');
  });
  it('an expired paper says so', async () => {
    mockDocs.list = [doc({ expiryDate: day(-3) })];
    await renderUI(<PapersScreen />);
    expect(screen.getByTestId('doc-expiry-d1')).toHaveTextContent('Expired 3 days ago');
  });
});

describe('Show to officer', () => {
  beforeEach(() => { mockDocs.list = []; delete mockParams.id; });
  it('nothing saved: says so', async () => {
    await renderUI(<ShowToOfficer />);
    expect(screen.getByText('No papers saved yet.')).toBeTruthy();
  });
  it('shows the paper with its expiry and the originals note pinned', async () => {
    mockDocs.list = [doc({}), doc({ id: 'd2', type: 'registration', bikeId: 'b1', bikeLabel: 'CD70' })];
    mockParams.id = 'd2';
    await renderUI(<ShowToOfficer />);
    expect(screen.getByTestId('officer-note')).toHaveTextContent('A photo may not be accepted. Carry the originals.');
    expect(screen.getByTestId('officer-page-d2')).toBeTruthy();
  });
  it('a paper with no photo is not shown as if it could be', async () => {
    mockDocs.list = [doc({ photos: [] })];
    await renderUI(<ShowToOfficer />);
    expect(screen.getByText('No papers saved yet.')).toBeTruthy();
  });
});

