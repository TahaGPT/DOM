import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { AnalyticsCard, hardBrakeMarks, TOP_CORNERS } from '../AnalyticsCard';
import type { Corner, PointEvent, RideAnalytics } from '../types';

const brake = (atS: number): PointEvent => ({ lat: 33.7, lng: 73.1, atS, durationS: 4, peakG: 0.38, deltaKmh: -54, startKmh: 72 });
const corner = (n: number, lean: number, direction: 'L' | 'R'): Corner => ({ lat: 33.7, lng: 73.1, atS: 60 * n, durationS: 6, direction, leanDeg: lean, entryKmh: 52, minKmh: 44, exitKmh: 50, turnDeg: 80 });
const base: RideAnalytics = { v: 1, quality: 'ok', km: 42.5, hardBrakes: [brake(754), brake(1200)], hardAccels: [], corners: [corner(1, 35, 'R'), corner(2, 38, 'L'), corner(3, 41, 'R'), corner(4, 20, 'L'), corner(5, 18, 'R'), corner(6, 12, 'L'), corner(7, 10, 'R')], maxLeanL: 38, maxLeanR: 41, smoothness: { score: 82, brakePenalty: 3, accelPenalty: 0, harshPenalty: 12 } };

describe('Analytics card', () => {
  it('shows the max lean left and right, always marked ≈, and says it is an estimate', async () => {
    await renderUI(<AnalyticsCard analytics={base} />);
    expect(screen.getByTestId('analytics-lean')).toHaveTextContent('Left ≈ 38° · Right ≈ 41°');
    expect(screen.getByText('Estimate')).toBeTruthy();
    expect(screen.getByTestId('analytics-note')).toHaveTextContent(/Estimated from your GPS track .* not from a sensor/);
  });

  it('lists the hard brakes with when, how fast and how much speed was lost', async () => {
    await renderUI(<AnalyticsCard analytics={base} />);
    expect(screen.getByText('2 hard brakes')).toBeTruthy();
    expect(screen.getByTestId('analytics-brake-0')).toHaveTextContent('12:34 into the ride · from 72 km/h, slowed by 54 km/h in 4 s');
  });

  it('lists the five strongest corners, strongest first, with direction in words', async () => {
    await renderUI(<AnalyticsCard analytics={base} />);
    expect(screen.getByText('7 corners')).toBeTruthy();
    expect(screen.getByTestId('analytics-corner-0')).toHaveTextContent(/^Corner 1 · ≈ 41° right · in at 52 km\/h · 6 s/);
    expect(screen.getByTestId('analytics-corner-1')).toHaveTextContent(/≈ 38° left/);
    expect(screen.queryByTestId(`analytics-corner-${TOP_CORNERS}`)).toBeNull();
  });

  it('the smoothness score can explain itself with this ride\'s own numbers, and there is no ranking', async () => {
    await renderUI(<AnalyticsCard analytics={base} />);
    expect(screen.getByTestId('analytics-smoothness')).toHaveTextContent('82 / 100');
    expect(screen.queryByTestId('analytics-how')).toBeNull();
    await fireEvent.press(screen.getByTestId('analytics-how-toggle'));
    expect(screen.getByTestId('analytics-how')).toHaveTextContent(/lost 3 for braking, 0 for acceleration and 12 for its hardest brake/);
    expect(screen.getByTestId('analytics-how')).toHaveTextContent(/no ranking/);
  });

  it('a ride with nothing hard says so kindly', async () => {
    await renderUI(<AnalyticsCard analytics={{ ...base, hardBrakes: [], corners: [], maxLeanL: null, maxLeanR: null }} />);
    expect(screen.getByText('No hard braking. Smooth.')).toBeTruthy();
    expect(screen.getByTestId('analytics-no-corners')).toBeTruthy();
    expect(screen.getByTestId('analytics-lean')).toHaveTextContent('Left none · Right none');
  });

  it('coarse GPS adds a caution; too little GPS shows words, not numbers', async () => {
    await renderUI(<AnalyticsCard analytics={{ ...base, quality: 'limited' }} />);
    expect(screen.getByTestId('analytics-limited')).toBeTruthy();
    await renderUI(<AnalyticsCard analytics={{ ...base, quality: 'unavailable' }} />);
    expect(screen.getByTestId('analytics-unavailable')).toBeTruthy();
    expect(screen.queryByTestId('analytics-lean')).toBeNull();
  });

  it('a ride recorded before this existed (or on another phone) says why there is nothing', async () => {
    await renderUI(<AnalyticsCard analytics={null} />);
    expect(screen.getByTestId('analytics-none')).toHaveTextContent(/only on the phone that recorded it/);
  });

  it('rides under 2 km get no score and say so', async () => {
    await renderUI(<AnalyticsCard analytics={{ ...base, smoothness: null }} />);
    expect(screen.getByTestId('analytics-noscore')).toBeTruthy();
  });

  it('hard-brake spots become map pins (none when the ride has too little GPS)', () => {
    expect(hardBrakeMarks(base, 'Hard brake')).toEqual([{ lat: 33.7, lng: 73.1, label: 'Hard brake' }, { lat: 33.7, lng: 73.1, label: 'Hard brake' }]);
    expect(hardBrakeMarks({ ...base, quality: 'unavailable' }, 'x')).toEqual([]);
    expect(hardBrakeMarks(null, 'x')).toEqual([]);
  });
});
