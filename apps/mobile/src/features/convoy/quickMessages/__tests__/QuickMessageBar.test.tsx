import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { QuickMessageBar } from '../QuickMessageBar';

it.each([[42], [null], [5]])('hides the chips and the text box at speed %s (5 km/h and above, or unknown) and points to voice', async (speed) => {
  await renderUI(<QuickMessageBar speedKmh={speed} onSend={() => {}} />);
  expect(screen.queryByTestId('quick-bar')).toBeNull();
  expect(screen.queryByTestId('quick-text')).toBeNull();
  expect(screen.queryByTestId('quick-fuel_stop')).toBeNull();
  expect(screen.getByText(/tell the group/)).toBeTruthy();
});

it('when stopped: eight chips with icon + words, Everyone/Lead choice, and a send per tap', async () => {
  const onSend = jest.fn();
  await renderUI(<QuickMessageBar speedKmh={0} onSend={onSend} />);
  expect(screen.getAllByTestId(/^quick-(fuel_stop|pull_over|police_check|food_break|wait_for_me|slow_down|hazard_ahead|im_ok)$/)).toHaveLength(8);
  await fireEvent.press(screen.getByTestId('quick-fuel_stop'));
  expect(onSend).toHaveBeenLastCalledWith({ phrase: 'fuel_stop', to: 'all' });
  await fireEvent.press(screen.getByRole('radio', { name: 'Lead' }));
  await fireEvent.press(screen.getByTestId('quick-police_check'));
  expect(onSend).toHaveBeenLastCalledWith({ phrase: 'police_check', to: 'lead' });
});

it('free text is blocked until something is typed, is limited to 60 characters, and clears after sending', async () => {
  const onSend = jest.fn();
  await renderUI(<QuickMessageBar speedKmh={0} onSend={onSend} />);
  expect(screen.getByTestId('quick-send-text')).toBeDisabled();
  expect(screen.getByTestId('quick-text').props.maxLength).toBe(60);
  await fireEvent.changeText(screen.getByTestId('quick-text'), 'Back in 5 minutes');
  await fireEvent.press(screen.getByTestId('quick-send-text'));
  expect(onSend).toHaveBeenCalledWith({ text: 'Back in 5 minutes', to: 'all' });
  expect(screen.getByTestId('quick-text').props.value).toBe('');
});
