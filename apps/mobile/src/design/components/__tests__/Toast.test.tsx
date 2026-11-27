import { act, fireEvent, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { renderUI } from '@test/render';
import { Button } from '../Button';
import { UNDO_TOAST_MS, useToast } from '../Toast';

function Demo({ onUndo }: { onUndo: () => void }) {
  const toast = useToast();
  return <Button label="Remove bike" onPress={() => toast.showUndo('Bike removed', onUndo)} />;
}

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it('undo toast: announced, Undo calls the handler once and dismisses', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  const onUndo = jest.fn();
  await renderUI(<Demo onUndo={onUndo} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove bike' }));
  expect(screen.getByTestId('toast')).toHaveTextContent(/Bike removed/);
  expect(announce).toHaveBeenCalledWith('Bike removed. Undo');
  await fireEvent.press(screen.getByRole('button', { name: 'Undo' }));
  expect(onUndo).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId('toast')).toBeNull();
});

it('undo toast auto-dismisses after 5 s', async () => {
  await renderUI(<Demo onUndo={() => {}} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Remove bike' }));
  await act(async () => {
    jest.advanceTimersByTime(UNDO_TOAST_MS - 1);
  });
  expect(screen.getByTestId('toast')).toBeTruthy();
  await act(async () => {
    jest.advanceTimersByTime(1);
  });
  expect(screen.queryByTestId('toast')).toBeNull();
});
