import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { PlanResult } from '../PlanResult';
import type { Trip } from '../trip';
import type { RangeInfo } from '../range';

const range: RangeInfo = { fullKm: 137, usableKm: 110, source: 'fuel-log', kmPerL: 14 };
const cand = (name: string) => ({ id: name, name, lat: 0, lng: 0, alongM: 0, offM: 0 });
const trip = (fuel: Trip['fuel'], over: Partial<Trip> = {}): Trip => ({ route: { points: [], distanceM: 212_000, durationS: 20_400, curvature: 12.4, alternatives: 2 }, fuel, kind: 'fuel', noPlacesData: false, ...over });

describe('Plan result', () => {
  it('summary: distance, time and how many stops', async () => {
    await renderUI(<PlanResult range={range} trip={trip({ routeM: 212_000, usableM: 110_000, gaps: [], stops: [{ candidate: cand('Balakot'), alongM: 92_000, legM: 92_000, nextM: 80_000 }, { candidate: cand('Naran'), alongM: 172_000, legM: 80_000, nextM: 40_000 }] })} />);
    expect(screen.getByTestId('plan-summary')).toHaveTextContent(/^212 km · 5 h 40 min · 2 stops$/);
    expect(screen.getByTestId('plan-curvy')).toHaveTextContent(/about 12° of turning per km/);
  });

  it('each stop gives its REASON in plain words, and the last one says how far it is to the destination without claiming that is within range', async () => {
    await renderUI(<PlanResult range={range} trip={trip({ routeM: 212_000, usableM: 110_000, gaps: [], stops: [{ candidate: cand('Balakot'), alongM: 92_000, legM: 92_000, nextM: 80_000 }, { candidate: cand('Naran'), alongM: 172_000, legM: 80_000, nextM: 40_000 }] })} />);
    expect(screen.getByTestId('plan-stop-0')).toHaveTextContent(/^1\. Fill up at Balakot/);
    expect(screen.getByTestId('plan-stop-0')).toHaveTextContent(/92 km into the trip\. The next stop after it is 80 km away and your safe range is 110 km\./);
    expect(screen.getByTestId('plan-stop-1')).toHaveTextContent(/From here it is 40 km to the destination \(your safe range is 110 km\)/);
  });

  it('a gap longer than the range is a visible warning with the numbers and what to do', async () => {
    await renderUI(<PlanResult range={range} trip={trip({ routeM: 300_000, usableM: 110_000, stops: [], gaps: [{ fromAlongM: 100_000, toAlongM: 228_000, lengthM: 128_000, fromName: 'Naran', toName: 'Babusar' }] })} />);
    expect(screen.getByTestId('plan-gap-0')).toHaveTextContent(/Gap of 128 km without a petrol pump between Naran and Babusar, more than your 110 km safe range\. Carry extra fuel or add a stop\./);
    expect(screen.queryByTestId('plan-no-stops')).toBeNull();
  });

  it('an EV is told about chargers, not pumps', async () => {
    await renderUI(<PlanResult range={{ ...range, source: 'bike-range' }} trip={trip({ routeM: 200_000, usableM: 64_000, stops: [{ candidate: cand('Hub 1'), alongM: 60_000, legM: 60_000, nextM: 140_000 }], gaps: [{ fromAlongM: 60_000, toAlongM: 200_000, lengthM: 140_000, fromName: 'Hub 1', toName: null }] }, { kind: 'ev' })} />);
    expect(screen.getByTestId('plan-stop-0')).toHaveTextContent(/^1\. Charge at Hub 1/);
    expect(screen.getByTestId('plan-gap-0')).toHaveTextContent(/without a charger between Hub 1 and the destination/);
  });

  it('a trip within one tank says no stop is needed', async () => {
    await renderUI(<PlanResult range={range} trip={trip({ routeM: 80_000, usableM: 110_000, stops: [], gaps: [] })} />);
    expect(screen.getByTestId('plan-no-stops')).toHaveTextContent('No stop needed: the whole trip is within your safe range of 110 km.');
  });

  it('places that could not be loaded, or no bike: the route is shown and the reason is said', async () => {
    await renderUI(<PlanResult range={range} trip={trip(null, { noPlacesData: true })} />);
    expect(screen.getByTestId('plan-no-places')).toBeTruthy();
    await renderUI(<PlanResult range={null} trip={trip(null)} />);
    expect(screen.getByTestId('plan-no-range')).toBeTruthy();
  });

  it('says where the range figure came from, so the rider can correct it', async () => {
    await renderUI(<PlanResult range={{ fullKm: 440, usableKm: 352, source: 'default', kmPerL: 55 }} trip={trip({ routeM: 1, usableM: 1, stops: [], gaps: [] })} />);
    expect(screen.getByTestId('plan-range-source')).toHaveTextContent(/a typical figure for your bike's size/);
  });
});
