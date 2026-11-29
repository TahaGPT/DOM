import { act, fireEvent, screen } from '@testing-library/react-native';
import { colors } from '@dom/tokens';
import { renderUI } from '@test/render';
import { Button } from '../Button';

const flat = (s: unknown) => Object.assign({}, ...[s].flat(Infinity as 1).filter(Boolean));

describe('Button', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('primary renders a BLACK label on DOM Orange (white on orange is forbidden)', async () => {
    await renderUI(<Button label="Start ride" onPress={() => {}} />);
    const label = screen.getByText('Start ride');
    expect(flat(label.props.style).color).toBe(colors.dark.onBrand);
    expect(colors.dark.onBrand).toBe('#000000');
  });

  it('renders its token fill and pressed fill', async () => {
    await renderUI(<Button label="Start ride" onPress={() => {}} />);
    const button = screen.getByRole('button', { name: 'Start ride' });
    expect(flat(button.props.style).backgroundColor).toBe(colors.dark.brand);

    await fireEvent(button, 'pressIn');
    expect(flat(screen.getByRole('button', { name: 'Start ride' }).props.style).backgroundColor).toBe(colors.dark.brandPressed);

    await fireEvent(button, 'pressOut');
    expect(flat(screen.getByRole('button', { name: 'Start ride' }).props.style).backgroundColor).toBe(colors.dark.brand);
  });

  it('loading: announced as busy and ignores presses (no duplicate submissions)', async () => {
    const onPress = jest.fn();
    await renderUI(<Button label="Publishing" loading onPress={onPress} />);
    const btn = screen.getByRole('button', { name: 'Publishing' });
    expect(btn.props.accessibilityState).toMatchObject({ busy: true });
    await fireEvent.press(btn);
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('a double-tap in the same frame fires once', async () => {
    const onPress = jest.fn();
    await renderUI(<Button label="Save" onPress={onPress} />);
    const btn = screen.getByRole('button', { name: 'Save' });
    await fireEvent.press(btn);
    await fireEvent.press(btn);
    expect(onPress).toHaveBeenCalledTimes(1);
    await act(async () => {
    jest.advanceTimersByTime(1);
  });
    await fireEvent.press(btn);
    expect(onPress).toHaveBeenCalledTimes(2);
  });

  it('disabled: never calls onPress, announces the reason, and shows it in a toast when tapped', async () => {
    const onPress = jest.fn();
    await renderUI(<Button label="Publish ride" disabled disabledReason="Add a meeting point to publish." onPress={onPress} />);
    const btn = screen.getByRole('button', { name: 'Publish ride' });
    expect(btn.props.accessibilityState).toMatchObject({ disabled: true });
    expect(btn.props.accessibilityHint).toBe('Add a meeting point to publish.');
    await fireEvent.press(btn);
    expect(onPress).not.toHaveBeenCalled();
    expect(screen.getByTestId('toast')).toHaveTextContent('Add a meeting point to publish.');
  });
});
