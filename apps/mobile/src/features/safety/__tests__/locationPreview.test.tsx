import { render, screen } from '@testing-library/react-native';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider } from '@/design/theme';
import { LocationPreview } from '../LocationPreview';

beforeAll(() => {
  initI18n('en');
});

describe('LocationPreview (F3.3)', () => {
  it('shows coordinates and accuracy for fresh GPS fix', async () => {
    const now = 1_000_000;
    await render(
      <ThemeProvider>
        <LocationPreview
          fix={{ lat: 33.6844, lng: 73.0479, speed: 0, heading: 0, acc: 8.4, t: now - 5000 }}
          nowMs={now}
        />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('location-preview-coords').props.children).toBe('33.68440, 73.04790');
    expect(screen.getByTestId('location-preview-accuracy').props.children).toContain('±8 m');
  });

  it('shows last-known age when GPS is stale', async () => {
    const now = 1_000_000;
    await render(
      <ThemeProvider>
        <LocationPreview
          fix={{ lat: 33.6844, lng: 73.0479, speed: 0, heading: 0, acc: 12, t: now - 120_000 }}
          nowMs={now}
        />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('location-preview-stale').props.children).toContain('2 min ago');
  });
});

