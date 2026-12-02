import { screen } from '@testing-library/react-native';
import { encodePolyline } from '@dom/engine/ride';
import { renderUI } from '@test/render';
import { pointsOf, RideMap } from '../RideMap';

jest.mock('@/features/events/MapPicker', () => ({ MapPicker: ({ route, testID }: { route: unknown[]; testID: string }) => { const { Text } = require('react-native'); return <Text testID={testID}>{`map with ${route.length} points`}</Text>; } }));

const line = encodePolyline([{ lat: 33.7, lng: 73.0 }, { lat: 33.71, lng: 73.01 }, { lat: 33.72, lng: 73.02 }] as never);

describe('RideMap', () => {
  it('decodes a ride\'s polyline into points', () => {
    expect(pointsOf(line)).toHaveLength(3);
    expect(pointsOf('')).toEqual([]);
    expect(pointsOf(null)).toEqual([]);
  });
  it('draws the ridden route on the map', async () => {
    await renderUI(<RideMap polyline={line} />);
    expect(screen.getByTestId('ride-map')).toHaveTextContent('map with 3 points');
  });
  it('a ride with no recorded path says so instead of showing an empty map', async () => {
    await renderUI(<RideMap polyline="" />);
    expect(screen.getByTestId('ride-map-empty')).toHaveTextContent('No route was recorded for this ride.');
    expect(screen.queryByTestId('ride-map')).toBeNull();
  });
});
