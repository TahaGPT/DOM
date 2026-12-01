import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { AddSpot } from '../AddSpot';

const mockLoc: { latest: { lat: number; lng: number; acc: number; speed: number } | null } = { latest: null };
const mockAdd = jest.fn();
const mockDups = jest.fn();
const mockReport = jest.fn();
jest.mock('@/sim/sensors', () => ({ useCurrentLocation: () => mockLoc }));
jest.mock('expo-router', () => ({ router: { back: jest.fn(), push: jest.fn() } }));
jest.mock('../api', () => ({
  addSpot: (...a: unknown[]) => mockAdd(...a),
  findDuplicates: (...a: unknown[]) => mockDups(...a),
  reportPlace: (...a: unknown[]) => mockReport(...a),
  classifySpotError: (e: Error) => (/RATE/.test(e.message) ? 'rate_limited' : 'unknown'),
}));

describe('AddSpot', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLoc.latest = { lat: 33.7, lng: 73, acc: 8, speed: 0 };
    mockDups.mockResolvedValue([]);
    mockAdd.mockResolvedValue('id');
  });

  it('cannot be submitted without a name', async () => {
    await renderUI(<AddSpot />);
    expect(screen.getByTestId('spot-submit')).toBeDisabled();
    await fireEvent.changeText(screen.getByTestId('spot-name'), 'Ali Puncture');
    expect(screen.getByTestId('spot-submit')).not.toBeDisabled();
  });
  it('is locked while moving, and says why', async () => {
    mockLoc.latest = { lat: 33.7, lng: 73, acc: 8, speed: 10 }; // 36 km/h
    await renderUI(<AddSpot />);
    expect(screen.getByTestId('spot-moving')).toBeTruthy();
    expect(screen.getByTestId('spot-name').props.editable).toBe(false);
    expect(screen.getByTestId('spot-submit')).toBeDisabled();
  });
  it('waits for a position', async () => {
    mockLoc.latest = null;
    await renderUI(<AddSpot />);
    expect(screen.getByTestId('spot-submit')).toBeDisabled();
  });
  it('adds the spot with the rider position and shows the unverified message', async () => {
    await renderUI(<AddSpot />);
    await fireEvent.press(screen.getByTestId('spot-cat-mechanic'));
    await fireEvent.changeText(screen.getByTestId('spot-name'), '  Raza Motors ');
    await fireEvent.press(screen.getByTestId('spot-submit'));
    await waitFor(() => expect(screen.getByTestId('spot-added')).toBeTruthy());
    expect(mockAdd).toHaveBeenCalledWith({ category: 'mechanic', name: 'Raza Motors', lat: 33.7, lng: 73, phone: undefined, note: '' });
  });
  it('offers existing spots within 40 m first; "confirm this one" confirms instead of adding', async () => {
    mockDups.mockResolvedValue([{ id: 'dup1', name: 'Ali Puncture', source: 'community' }]);
    await renderUI(<AddSpot />);
    await fireEvent.changeText(screen.getByTestId('spot-name'), 'Ali Puncture Shop');
    await fireEvent.press(screen.getByTestId('spot-submit'));
    await waitFor(() => expect(screen.getByTestId('spot-duplicates')).toBeTruthy());
    expect(mockAdd).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('dup-confirm-dup1'));
    await waitFor(() => expect(mockReport).toHaveBeenCalledWith('dup1', 'confirm'));
    expect(mockAdd).not.toHaveBeenCalled();
  });
  it('"No, add a new spot" adds it anyway', async () => {
    mockDups.mockResolvedValue([{ id: 'dup1', name: 'Other', source: 'osm' }]);
    await renderUI(<AddSpot />);
    await fireEvent.changeText(screen.getByTestId('spot-name'), 'Another');
    await fireEvent.press(screen.getByTestId('spot-submit'));
    await waitFor(() => screen.getByTestId('dup-add-new'));
    await fireEvent.press(screen.getByTestId('dup-add-new'));
    await waitFor(() => expect(mockAdd).toHaveBeenCalledTimes(1));
  });
  it('the 6th spot of the day shows a clear message and keeps what was typed', async () => {
    mockAdd.mockRejectedValue(new Error('RATE_LIMITED'));
    await renderUI(<AddSpot />);
    await fireEvent.changeText(screen.getByTestId('spot-name'), 'Sixth');
    await fireEvent.press(screen.getByTestId('spot-submit'));
    await waitFor(() => expect(screen.getByTestId('spot-error')).toHaveTextContent(/5 spots today/));
    expect(screen.getByTestId('spot-name').props.value).toBe('Sixth');
  });
});
