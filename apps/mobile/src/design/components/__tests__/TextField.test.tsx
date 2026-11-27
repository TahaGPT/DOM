import { fireEvent, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { renderUI } from '@test/render';
import { TextField } from '../Inputs';

function Phone() {
  const [v, setV] = useState('');
  return <TextField testID="phone" label="Mobile number" value={v} onChangeText={setV} error={v && !/^3\d{9}$/.test(v) ? 'Pakistani mobile numbers start with 3 and have 10 digits.' : null} />;
}

it('keeps the label visible while typing (no placeholder-only fields)', async () => {
  await renderUI(<Phone />);
  await fireEvent.changeText(screen.getByTestId('phone'), '30012');
  expect(screen.getByText('Mobile number')).toBeTruthy();
});

it('shows the error under the field, announced (alert + live region), and keeps what was typed', async () => {
  await renderUI(<Phone />);
  await fireEvent.changeText(screen.getByTestId('phone'), '12345');
  const err = screen.getByTestId('phone-error');
  expect(err.props.accessibilityRole).toBe('alert');
  expect(err.props.accessibilityLiveRegion).toBe('polite');
  expect(err).toHaveTextContent(/start with 3/);
  expect(screen.getByTestId('phone').props.value).toBe('12345');
  await fireEvent.changeText(screen.getByTestId('phone'), '3001234567');
  expect(screen.queryByTestId('phone-error')).toBeNull();
});
