import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { TabBar } from '@/design/components/TabBar';
import { setRideMode } from '@/features/shell/shellStore';

function makeProps(activeIndex = 0) {
  const routes = [
    { key: 'index-k', name: 'index' },
    { key: 'rides-k', name: 'rides' },
    { key: 'ride-k', name: 'ride' },
    { key: 'nearby-k', name: 'nearby' },
    { key: 'you-k', name: 'you' },
  ];
  const descriptors = Object.fromEntries(routes.map((r) => [r.key, { options: {} }]));
  const navigateToTab = jest.fn();
  const emit = jest.fn(() => ({ defaultPrevented: false }));
  return {
    state: { index: activeIndex, routes },
    descriptors: descriptors as never,
    emitter: { emit } as never,
    navigateToTab,
    insets: { top: 0, right: 0, bottom: 16, left: 0 },
  };
}

describe('TabBar', () => {
  afterEach(() => setRideMode(false));

  it('renders all 5 tabs with visible text labels and accessible RIDE button', async () => {
    const props = makeProps(0);
    await renderUI(<TabBar {...props} />);

    for (const label of ['Home', 'Rides', 'RIDE', 'Nearby', 'You']) {
      expect(screen.getByText(label)).toBeTruthy();
    }
    expect(screen.getByRole('button', { name: 'Start a ride' })).toBeTruthy();
  });

  it('marks the active tab with selected state, text and active indicator dot', async () => {
    const props = makeProps(1); // Rides active
    await renderUI(<TabBar {...props} />);

    const ridesTab = screen.getByRole('tab', { name: 'Rides' });
    expect(ridesTab.props.accessibilityState).toMatchObject({ selected: true });
    expect(screen.getByTestId('tab-dot-rides')).toBeTruthy();
    expect(screen.queryByTestId('tab-dot-index')).toBeNull();
  });

  it('navigates when pressing tabs and the centre RIDE button', async () => {
    const props = makeProps(0);
    await renderUI(<TabBar {...props} />);

    await fireEvent.press(screen.getByTestId('tab-nearby'));
    expect(props.navigateToTab).toHaveBeenCalledWith('nearby-k');

    await fireEvent.press(screen.getByRole('button', { name: 'Start a ride' }));
    expect(props.navigateToTab).toHaveBeenCalledWith('ride-k');
  });

  it('hides completely during RideMode', async () => {
    setRideMode(true);
    const props = makeProps(0);
    await renderUI(<TabBar {...props} />);
    expect(screen.queryByTestId('tab-bar')).toBeNull();
  });
});

