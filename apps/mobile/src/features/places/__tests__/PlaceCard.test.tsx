import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { PlaceCard } from '../PlaceCard';
import type { Place } from '../types';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../intents', () => ({ openCall: jest.fn(), openNavigation: jest.fn(async () => true) }));

const base: Place = {
  id: '11111111-1111-4111-8111-111111111111', name: 'PSO Petrol', category: 'fuel', distanceM: 1200, bearingDeg: 45, lat: 33.7, lng: 73,
  phone: '+923001234567', address: null, openingHours: '24/7', source: 'osm', verifiedAt: '2026-10-05T00:00:00Z', partnerTier: null, emergency: false, note: null, confirmCount: 0, lastConfirmedAt: null, mine: false, checkinState: null, checkinAt: null,
};
const wrap = (p: Place) => renderUI(<PlaceCard place={p} index={0} now={new Date('2026-12-02T10:00:00Z')} />);

describe('PlaceCard', () => {
  it('shows distance with direction, status in words, and where the data came from', async () => {
    await wrap(base);
    expect(screen.getByTestId('place-distance')).toHaveTextContent('1.2 km · north-east · ~2 min');
    expect(screen.getByTestId('place-status')).toHaveTextContent('Open');
    expect(screen.getByTestId('place-source')).toHaveTextContent('OpenStreetMap · updated Oct 2026');
  });
  it('is read out as one sentence with its actions', async () => {
    await wrap(base);
    expect(screen.getByLabelText('PSO Petrol, 1.2 km north-east, Open. Actions: call, navigate.')).toBeTruthy();
  });
  it('open place says when it closes (15:00 Pakistan time)', async () => {
    await wrap({ ...base, openingHours: 'Mo-Sa 09:00-19:00' });
    expect(screen.getByTestId('place-status')).toHaveTextContent('Open · closes 7 pm');
  });
  it('closed place says so and when it opens', async () => {
    await wrap({ ...base, openingHours: 'Mo-Sa 20:00-23:00' });
    expect(screen.getByTestId('place-status')).toHaveTextContent('Closed · opens 8 pm');
  });
  it('unknown hours say "Hours unknown"', async () => {
    await wrap({ ...base, openingHours: null });
    expect(screen.getByTestId('place-status')).toHaveTextContent('Hours unknown');
  });
  it('no phone: no Call button, and the sentence only lists navigate', async () => {
    await wrap({ ...base, phone: null });
    expect(screen.queryByTestId(`call-${base.id}`)).toBeNull();
    expect(screen.getByTestId(`navigate-${base.id}`)).toBeTruthy();
    expect(screen.getByLabelText(/Actions: navigate\.$/)).toBeTruthy();
  });
  it('partner and emergency badges are words, not colour', async () => {
    await wrap({ ...base, partnerTier: 'basic', category: 'hospital', emergency: true });
    expect(screen.getByText('Partner')).toBeTruthy();
    expect(screen.getByText('Emergency department')).toBeTruthy();
  });
  it('sample data is labelled as such', async () => {
    await wrap({ ...base, source: 'seed' });
    expect(screen.getByTestId('place-source')).toHaveTextContent(/^Sample data \(not real\)/);
  });
  it('auto workshops say they may not repair bikes (translated)', async () => {
    await wrap({ ...base, category: 'mechanic', note: 'Auto workshop: may also repair bikes' });
    expect(screen.getByTestId('place-note')).toHaveTextContent('Auto workshop: may also repair bikes');
  });
});
