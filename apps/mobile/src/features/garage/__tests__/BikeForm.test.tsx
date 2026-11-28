/**
 * BikeForm component tests (F1.4).
 * - Make selection filters available models
 * - Fuel type drives Tank vs Range field visibility
 * - Errors appear on blur, not on keystroke
 */
import { screen, fireEvent } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { BikeForm } from '../BikeForm';

// Silence console.error for expected warnings in tests
const originalWarn = console.warn;
beforeAll(() => { console.warn = jest.fn(); });
afterAll(() => { console.warn = originalWarn; });

async function renderForm(overrides: Partial<React.ComponentProps<typeof BikeForm>> = {}) {
  const onSubmit = jest.fn().mockResolvedValue(undefined);
  const onCancel = jest.fn();
  await renderUI(
    <BikeForm
      testID="test-form"
      submitLabel="Add bike"
      onSubmit={onSubmit}
      onCancel={onCancel}
      {...overrides}
    />,
  );
  return { onSubmit, onCancel };
}

describe('BikeForm — make filters models', () => {
  it('shows Honda models after selecting Honda', async () => {
    await renderForm();
    // Tap the Honda make chip
    const hondaChip = screen.getByTestId('test-form-make-Honda');
    await fireEvent.press(hondaChip);
    // CG 125 should now be visible in model chips
    expect(screen.queryByTestId('test-form-model-CG 125')).not.toBeNull();
  });

  it('does not show Yamaha models when Honda is selected', async () => {
    await renderForm();
    await fireEvent.press(screen.getByTestId('test-form-make-Honda'));
    expect(screen.queryByTestId('test-form-model-YBR 125')).toBeNull();
  });
});

describe('BikeForm — EV shows Range, petrol shows Tank', () => {
  it('shows Tank field for petrol', async () => {
    await renderForm();
    expect(screen.queryByTestId('test-form-tank')).not.toBeNull();
    expect(screen.queryByTestId('test-form-range')).toBeNull();
  });

  it('shows Range field after switching to EV', async () => {
    await renderForm();
    // Switch to EV via SegmentedControl
    const evOption = screen.getByTestId('test-form-fuel-type-ev');
    await fireEvent.press(evOption);
    expect(screen.queryByTestId('test-form-range')).not.toBeNull();
    expect(screen.queryByTestId('test-form-tank')).toBeNull();
  });
});

describe('BikeForm — validation errors appear on blur, not on keystroke', () => {
  it('does not show year error while typing', async () => {
    await renderForm();
    const yearField = screen.getByTestId('test-form-year');
    await fireEvent.changeText(yearField, '196'); // invalid but not blurred yet
    expect(screen.queryByTestId('test-form-year-error')).toBeNull();
  });

  it('shows year error after blur with invalid value', async () => {
    await renderForm();
    const yearField = screen.getByTestId('test-form-year');
    await fireEvent.changeText(yearField, '1900');
    await fireEvent(yearField, 'blur');
    const err = screen.getByTestId('test-form-year-error');
    expect(err).toHaveTextContent(/1970/);
  });

  it('shows odometer error when lower than previous reading', async () => {
    await renderForm({ previousOdometerKm: 10000 });
    const odoField = screen.getByTestId('test-form-odometer');
    await fireEvent.changeText(odoField, '5000');
    await fireEvent(odoField, 'blur');
    const err = screen.getByTestId('test-form-odometer-error');
    expect(err).toHaveTextContent(/10,000/);
  });
});

