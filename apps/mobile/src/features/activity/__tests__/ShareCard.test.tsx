/**
 * Tests for ShareCard.tsx (F2.5)
 */
import React from 'react';
import { render } from '@testing-library/react-native';
import { ShareCard, type ShareCardData, type ShareTemplate } from '../ShareCard';

jest.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (k: string) => k }),
}));

jest.mock('@/design/components', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    AppText: ({ children, testID }: { children?: React.ReactNode; testID?: string; style?: unknown }) => (
      <Text testID={testID}>{children}</Text>
    ),
  };
});

jest.mock('@dom/tokens', () => ({
  colors: {
    dark: {
      bg: '#000000',
      surface2: '#17171A',
      text1: '#FFFFFF',
      text3: '#8A8A93',
      brand: '#FC6B05',
      onBrand: '#000000',
    },
  },
}));

const baseData: ShareCardData = {
  distanceKm: 42.5,
  avgKmh: 55.3,
  maxKmh: 90.1,
  movingS: 2760,
  polyline: '',
};

describe('ShareCard', () => {
  const templates: ShareTemplate[] = ['route_art', 'map', 'minimal'];

  it.each(templates)('renders template "%s" without crashing', async (template) => {
    const { getByTestId } = await render(
      <ShareCard data={baseData} template={template} aspect="9:16" />,
    );
    expect(getByTestId('share-card')).toBeTruthy();
  });

  it('shows the route art canvas for route_art template', async () => {
    const { getByTestId } = await render(<ShareCard data={baseData} template="route_art" />);
    expect(getByTestId('route-art-canvas')).toBeTruthy();
  });

  it('shows the map canvas for map template', async () => {
    const { getByTestId } = await render(<ShareCard data={baseData} template="map" />);
    expect(getByTestId('map-canvas')).toBeTruthy();
  });

  it('shows big km number for minimal template', async () => {
    const { getByTestId } = await render(<ShareCard data={baseData} template="minimal" />);
    expect(getByTestId('big-km-label')).toBeTruthy();
  });

  it('renders both 9:16 and 1:1 aspect ratios', async () => {
    const { getByTestId: get916 } = await render(
      <ShareCard data={baseData} template="minimal" aspect="9:16" />,
    );
    expect(get916('share-card')).toBeTruthy();

    const { getByTestId: get11 } = await render(
      <ShareCard data={baseData} template="minimal" aspect="1:1" />,
    );
    expect(get11('share-card')).toBeTruthy();
  });
});
