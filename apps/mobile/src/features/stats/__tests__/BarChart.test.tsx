import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { BarChart, niceMax, topRounded } from '../BarChart';

const data = [
  { key: 'a', label: 'Week of 11-16', segments: [10] },
  { key: 'b', label: 'Week of 11-23', segments: [40] },
  { key: 'c', label: 'Week of 11-30', segments: [85.2] },
];
const props = { testID: 'ch', series: [{ name: 'Distance', color: '#FC6B05' }], format: (n: number) => `${Math.round(n * 10) / 10} km`, valueName: 'Distance', chartLabel: 'Chart', tableLabel: { show: 'Show as table', hide: 'Show as chart' } };

describe('niceMax / topRounded', () => {
  it('rounds the top of the axis to a clean number', () => expect([niceMax(0), niceMax(7), niceMax(85.2), niceMax(130), niceMax(0.3)]).toEqual([1, 10, 100, 200, 0.5]));
  it('only the top corners are rounded', () => {
    const d = topRounded(0, 0, 20, 50, 4);
    expect(d.startsWith('M0,50 L0,4 Q0,0 4,0')).toBe(true);
    expect(d.endsWith('L20,50 Z')).toBe(true);
  });
  it('a tiny bar does not get a radius bigger than itself', () => expect(topRounded(0, 0, 20, 2, 4)).toContain('L0,2 Q0,0 2,0'));
});

describe('BarChart', () => {
  it('starts on the newest bar and reads its exact value', async () => {
    await renderUI(<BarChart {...props} data={data} />);
    expect(screen.getByTestId('ch-readout')).toHaveTextContent('Week of 11-30: 85.2 km');
  });
  it('tapping another bar reads that one', async () => {
    await renderUI(<BarChart {...props} data={data} />);
    await fireEvent.press(screen.getByTestId('ch-bar-1'));
    expect(screen.getByTestId('ch-readout')).toHaveTextContent('Week of 11-23: 40 km');
  });
  it('a table view lists every value in words, and goes back', async () => {
    await renderUI(<BarChart {...props} data={data} />);
    await fireEvent.press(screen.getByTestId('ch-toggle'));
    expect(screen.getByTestId('ch-table')).toHaveTextContent(/Week of 11-16: 10 km/);
    expect(screen.queryByTestId('ch-chart')).toBeNull();
    await fireEvent.press(screen.getByTestId('ch-toggle'));
    expect(screen.getByTestId('ch-chart')).toBeTruthy();
  });
  it('one series: no legend box; two series: a legend with the names, and both values in the readout', async () => {
    await renderUI(<BarChart {...props} data={data} />);
    expect(screen.queryByRole('list')).toBeNull();
  });
  it('stacked: legend names and per-series values', async () => {
    await renderUI(<BarChart {...props} series={[{ name: 'Fuel', color: '#FC6B05' }, { name: 'Service', color: '#3FA0E8' }]} data={[{ key: 'a', label: '2026-11', segments: [2000, 1500] }]} format={(n) => `PKR ${n}`} />);
    expect(screen.getByText('Fuel')).toBeTruthy();
    expect(screen.getByText('Service')).toBeTruthy();
    expect(screen.getByTestId('ch-readout')).toHaveTextContent('2026-11: Fuel PKR 2000 · Service PKR 1500');
  });
  it('all zeros does not crash and reads as zero', async () => {
    await renderUI(<BarChart {...props} data={[{ key: 'a', label: 'W', segments: [0] }]} />);
    expect(screen.getByTestId('ch-readout')).toHaveTextContent('W: 0 km');
  });
});
