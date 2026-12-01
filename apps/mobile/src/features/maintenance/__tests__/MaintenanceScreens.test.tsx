import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import MaintenanceScreen from '@/app/garage/maintenance/[id]';
import AddService from '@/app/garage/service/[id]';
import FuelLog from '@/app/garage/fuel/[id]';
import type { FuelFill, ReminderRule, ServiceRecord } from '../api';

const mockData: { records: ServiceRecord[]; rules: ReminderRule[]; fills: FuelFill[] } = { records: [], rules: [], fills: [] };
const mockAddRecord = jest.fn();
const mockSaveRule = jest.fn();
const mockDelete = jest.fn(async () => {});
const mockRestore = jest.fn(async () => {});
const mockAddFill = jest.fn(async () => ({}));
const mockParams: { id: string; type?: string } = { id: 'b1' };
jest.mock('../api', () => ({
  fetchMaintenance: async () => mockData,
  addRecord: (...a: unknown[]) => mockAddRecord(...a),
  saveRule: (...a: unknown[]) => mockSaveRule(...a),
  deleteRecord: (...a: unknown[]) => (mockDelete as (...x: unknown[]) => Promise<void>)(...a),
  restoreRecord: (...a: unknown[]) => (mockRestore as (...x: unknown[]) => Promise<void>)(...a),
  addFill: (...a: unknown[]) => (mockAddFill as (...x: unknown[]) => Promise<unknown>)(...a),
  deleteFill: jest.fn(async () => {}),
}));
jest.mock('../alerts', () => ({ scheduleDateReminders: jest.fn(async () => {}) }));
jest.mock('expo-router', () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => mockParams }));
jest.mock('@/features/garage/useBikes', () => ({ useBikes: () => ({ bikes: [{ id: 'b1', make: 'Honda', model: 'CD70', nickname: null, engineCc: 70, fuelType: 'petrol', odometerKm: 12100 }] }) }));

const rule = (o: Partial<ReminderRule> = {}): ReminderRule => ({ id: 'r1', bikeId: 'b1', type: 'oil', intervalKm: 1000, intervalDays: null, baseKm: 12000, baseDate: '2026-11-01', ...o });

describe('Maintenance screen', () => {
  beforeEach(() => { jest.clearAllMocks(); mockData.records = []; mockData.rules = []; mockData.fills = []; mockParams.id = 'b1'; delete mockParams.type; });
  it('nothing set up: explains, offers setup with labelled defaults, and sets up every applicable service', async () => {
    await renderUI(<MaintenanceScreen />);
    await waitFor(() => expect(screen.getByTestId('maint-empty')).toBeTruthy());
    expect(screen.getByText(/common guidance, not your manual/)).toBeTruthy();
    mockSaveRule.mockResolvedValue({});
    await fireEvent.press(screen.getByTestId('maint-setup'));
    await waitFor(() => expect(mockSaveRule).toHaveBeenCalled());
    const types = mockSaveRule.mock.calls.map((c) => c[0].type);
    expect(types).toContain('oil');
    expect(types).not.toContain('other'); // "Other" has no default
    expect(mockSaveRule.mock.calls[0]![0]).toMatchObject({ bikeId: 'b1', baseKm: 12100 });
  });
  it('shows what is due in words and icon, most urgent first', async () => {
    mockData.rules = [rule({ type: 'chain', intervalKm: 5000, intervalDays: null }), rule({ type: 'oil', intervalKm: 50, intervalDays: null })];
    await renderUI(<MaintenanceScreen />);
    await waitFor(() => expect(screen.getByTestId('maint-pill-oil')).toHaveTextContent(/^Overdue by 50 km$/)); // 12,100 km on the bike, due at 12,050
    expect(screen.getByTestId('maint-pill-chain')).toHaveTextContent(/^Due in 4900 km$/);
    expect(screen.getAllByTestId(/^maint-status-/)[0]!.props.testID).toBe('maint-status-oil'); // most urgent first
  });
  it('history lists services and delete can be undone', async () => {
    mockData.rules = [rule({})];
    mockData.records = [{ id: 'x1', bikeId: 'b1', type: 'oil', doneOn: '2026-11-01', odometerKm: 12000, costPkr: 1500, workshop: null, note: null }];
    await renderUI(<MaintenanceScreen />);
    await waitFor(() => expect(screen.getByTestId('maint-record-x1')).toBeTruthy());
    expect(screen.getByTestId('maint-record-x1')).toHaveTextContent(/PKR 1,500/);
    await fireEvent.press(screen.getByTestId('maint-delete-x1'));
    await waitFor(() => expect(mockDelete).toHaveBeenCalledWith('x1'));
    await fireEvent.press(screen.getByText('Undo'));
    await waitFor(() => expect(mockRestore).toHaveBeenCalledTimes(1));
  });
});

describe('Add service', () => {
  beforeEach(() => { jest.clearAllMocks(); mockData.records = []; mockData.rules = []; mockData.fills = []; delete mockParams.type; });
  it('pre-fills today, the odometer and the labelled default interval', async () => {
    await renderUI(<AddService />);
    expect(screen.getByTestId('svc-odo').props.value).toBe('12100');
    expect(screen.getByTestId('svc-int-km').props.value).toBe('1000');
    expect(screen.getByTestId('svc-int-days').props.value).toBe('90');
    expect(screen.getByTestId('svc-interval-note')).toHaveTextContent(/Default: every 1,000 km or 90 days.*not your manual/);
  });
  it('a rider\'s own saved interval is labelled as theirs', async () => {
    mockData.rules = [rule({ intervalKm: 1500, intervalDays: null })];
    await renderUI(<AddService />);
    await waitFor(() => expect(screen.getByTestId('svc-int-km').props.value).toBe('1500'));
    expect(screen.getByTestId('svc-interval-note')).toHaveTextContent(/^Your interval/);
  });
  it('saving logs the service and sets the reminder from the odometer of that service', async () => {
    mockAddRecord.mockResolvedValue({ id: 'n', bikeId: 'b1', type: 'oil', doneOn: '2026-12-01', odometerKm: 12100 });
    mockSaveRule.mockResolvedValue(rule({ intervalKm: 1000, intervalDays: 90 }));
    await renderUI(<AddService />);
    await fireEvent.changeText(screen.getByTestId('svc-cost'), '1500');
    await fireEvent.press(screen.getByTestId('svc-save'));
    await waitFor(() => expect(mockAddRecord).toHaveBeenCalledWith(expect.objectContaining({ bikeId: 'b1', type: 'oil', odometerKm: 12100, costPkr: 1500 })));
    expect(mockSaveRule).toHaveBeenCalledWith(expect.objectContaining({ intervalKm: 1000, intervalDays: 90 }));
    await waitFor(() => expect(screen.getByText(/Next engine oil at 13,100 km or on/)).toBeTruthy());
  });
  it('an impossible date or odometer is refused with a message, and nothing is saved', async () => {
    await renderUI(<AddService />);
    await fireEvent.changeText(screen.getByTestId('svc-date'), '2026-02-30');
    await fireEvent.press(screen.getByTestId('svc-save'));
    expect(screen.getByTestId('svc-error')).toHaveTextContent('Use the format YYYY-MM-DD');
    expect(mockAddRecord).not.toHaveBeenCalled();
  });
  it('a failed save keeps what was typed and says so', async () => {
    mockAddRecord.mockRejectedValue(new Error('offline'));
    await renderUI(<AddService />);
    await fireEvent.changeText(screen.getByTestId('svc-cost'), '900');
    await fireEvent.press(screen.getByTestId('svc-save'));
    await waitFor(() => expect(screen.getByTestId('svc-error')).toHaveTextContent(/Couldn.t save/));
    expect(screen.getByTestId('svc-cost').props.value).toBe('900');
  });
});

describe('Fuel log', () => {
  beforeEach(() => { jest.clearAllMocks(); mockData.fills = []; });
  it('km per litre from two full tanks; a partial fill is labelled', async () => {
    mockData.fills = [
      { id: 'f2', bikeId: 'b1', filledOn: '2026-11-20', litres: 6, costPkr: null, odometerKm: 12300, fullTank: true },
      { id: 'f1', bikeId: 'b1', filledOn: '2026-11-01', litres: 8, costPkr: null, odometerKm: 12000, fullTank: true },
      { id: 'f0', bikeId: 'b1', filledOn: '2026-10-20', litres: 2, costPkr: null, odometerKm: 11900, fullTank: false },
    ];
    await renderUI(<FuelLog />);
    await waitFor(() => expect(screen.getByTestId('fuel-kmpl')).toHaveTextContent(/^50 km per litre$/));
    expect(screen.getByTestId('fill-f0')).toHaveTextContent(/partial/);
  });
  it('one fill says what is needed', async () => {
    await renderUI(<FuelLog />);
    expect(screen.getByTestId('fuel-kmpl')).toHaveTextContent(/Fill the tank twice/);
  });
  it('adding needs litres and an odometer', async () => {
    await renderUI(<FuelLog />);
    await fireEvent.press(screen.getByTestId('fuel-save'));
    expect(screen.getByTestId('fuel-error')).toBeTruthy();
    expect(mockAddFill).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByTestId('fuel-litres'), '6.5');
    await fireEvent.press(screen.getByTestId('fuel-save'));
    await waitFor(() => expect(mockAddFill).toHaveBeenCalledWith(expect.objectContaining({ litres: 6.5, odometerKm: 12100, fullTank: true })));
  });
});
