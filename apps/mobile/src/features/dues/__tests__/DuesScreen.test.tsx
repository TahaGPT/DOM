import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking } from 'react-native';
import { renderUI } from '@test/render';
import DuesScreen from '@/app/garage/dues/[id]';

const mockSchedule = jest.fn(async () => ['r1']);
// the map lives inside the factory: the theme reads storage while modules load, before this file's own variables exist
jest.mock('@/lib/kv', () => {
  const mem = new Map<string, string>();
  return {
    kv: {
      __mem: mem,
      get: (k: string) => mem.get(k) ?? null,
      set: (k: string, v: string) => void mem.set(k, v),
      getJson: <T,>(k: string, f: T): T => (mem.has(k) ? (JSON.parse(mem.get(k)!) as T) : f),
    },
  };
});
const mockMem: Map<string, string> = (jest.requireMock('@/lib/kv') as { kv: { __mem: Map<string, string> } }).kv.__mem;
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: 'b1' }) }));
jest.mock('@/features/garage/useBikes', () => ({ useBikes: () => ({ bikes: [{ id: 'b1', make: 'Honda', model: 'CD70', nickname: null }] }) }));
jest.mock('@/features/documents/documentsStore', () => ({ listDocs: () => [] }));
jest.mock('@/features/documents/reminders', () => ({ rescheduleReminders: (...a: unknown[]) => (mockSchedule as (...x: unknown[]) => Promise<string[]>)(...a) }));

describe('Dues screen', () => {
  beforeEach(() => { mockMem.clear(); jest.clearAllMocks(); });

  it('saving a token tax date stores it, schedules reminders, and says it is only on this phone', async () => {
    await renderUI(<DuesScreen />);
    await fireEvent.changeText(screen.getByTestId('dues-token'), '2027-06-30');
    await fireEvent.press(screen.getByTestId('dues-token-save'));
    await waitFor(() => expect(mockSchedule).toHaveBeenCalledWith([], '2027-06-30', expect.any(Function)));
    expect(JSON.parse(mockMem.get('dues.v1')!).b1.tokenPaidUntil).toBe('2027-06-30');
    expect(screen.getByTestId('dues-entered-by')).toHaveTextContent(/Entered by you · updated/);
  });
  it('an impossible date is refused with a message and nothing is saved', async () => {
    await renderUI(<DuesScreen />);
    await fireEvent.changeText(screen.getByTestId('dues-token'), '2027-02-30');
    await fireEvent.press(screen.getByTestId('dues-token-save'));
    expect(screen.getByTestId('dues-error')).toHaveTextContent('Use the format YYYY-MM-DD');
    expect(mockMem.get('dues.v1')).toBeUndefined();
  });
  it('add a challan, see it unpaid with its total, mark it paid', async () => {
    await renderUI(<DuesScreen />);
    await fireEvent.changeText(screen.getByTestId('challan-number'), 'E-555');
    await fireEvent.changeText(screen.getByTestId('challan-amount'), '2000');
    await fireEvent.press(screen.getByTestId('challan-add'));
    expect(screen.getByTestId('dues-challan-summary')).toHaveTextContent('1 unpaid · PKR 2,000');
    const id = JSON.parse(mockMem.get('dues.v1')!).b1.challans[0].id;
    await fireEvent.press(screen.getByTestId(`challan-paid-${id}`));
    expect(screen.getByTestId('dues-challan-summary')).toHaveTextContent('All recorded challans are paid.');
  });
  it('a challan needs a number', async () => {
    await renderUI(<DuesScreen />);
    await fireEvent.press(screen.getByTestId('challan-add'));
    expect(screen.getByTestId('dues-error')).toHaveTextContent('Enter the challan number');
  });
  it('official links open the real address in the browser, with the review date and "needs internet"', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
    await renderUI(<DuesScreen />);
    await fireEvent.press(screen.getByTestId('portal-punjab-challan'));
    expect(open).toHaveBeenCalledWith('https://echallan.psca.gop.pk/');
    expect(screen.getAllByText(/needs internet · Checked 2026-12-01/).length).toBeGreaterThan(0);
  });
  it('says which regions have no confirmed link, instead of guessing', async () => {
    await renderUI(<DuesScreen />);
    expect(screen.getByTestId('dues-no-links')).toHaveTextContent(/Sindh, Khyber Pakhtunkhwa, Balochistan/);
  });
  it('never asks for a CNIC and says DOM does not check official records', async () => {
    await renderUI(<DuesScreen />);
    expect(screen.queryByText(/CNIC/i, { exact: false })).toBeTruthy(); // only in the "never asks for your CNIC" notice
    expect(screen.getByTestId('dues-entered-by')).toHaveTextContent(/does not check official records/);
    expect(screen.queryByTestId('dues-cnic')).toBeNull();
  });
});
