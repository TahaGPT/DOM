import { fireEvent, render, screen } from '@testing-library/react-native';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider } from '@/design/theme';
import { HelpMenu } from '../HelpMenu';

beforeAll(() => {
  initI18n('en');
});

describe('HelpMenu (F3.3)', () => {
  it('hides tiles when moving (>= 5 km/h)', async () => {
    await render(
      <ThemeProvider>
        <HelpMenu speedKmh={12} onEmergency={jest.fn()} onNonUrgent={jest.fn()} />
      </ThemeProvider>,
    );

    expect(screen.queryByTestId('help-menu')).toBeNull();
  });

  it('routes accident/medical to emergency SOS and non-urgent tiles to Help Circle', async () => {
    const onEmergency = jest.fn();
    const onNonUrgent = jest.fn();

    await render(
      <ThemeProvider>
        <HelpMenu speedKmh={0} onEmergency={onEmergency} onNonUrgent={onNonUrgent} />
      </ThemeProvider>,
    );

    await fireEvent.press(screen.getByTestId('help-tile-accident'));
    await fireEvent.press(screen.getByTestId('help-tile-medical'));
    expect(onEmergency).toHaveBeenNthCalledWith(1, 'accident');
    expect(onEmergency).toHaveBeenNthCalledWith(2, 'medical');
    expect(onNonUrgent).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByTestId('help-tile-breakdown'));
    await fireEvent.press(screen.getByTestId('help-tile-flat_tyre'));
    await fireEvent.press(screen.getByTestId('help-tile-out_of_fuel'));
    await fireEvent.press(screen.getByTestId('help-tile-lost'));
    expect(onNonUrgent).toHaveBeenNthCalledWith(1, 'breakdown');
    expect(onNonUrgent).toHaveBeenNthCalledWith(2, 'flat_tyre');
    expect(onNonUrgent).toHaveBeenNthCalledWith(3, 'out_of_fuel');
    expect(onNonUrgent).toHaveBeenNthCalledWith(4, 'lost');
  });
});

