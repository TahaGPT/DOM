import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { Dialog } from '../Overlays';

it('names the effect on its buttons and routes confirm / cancel', async () => {
  const onConfirm = jest.fn();
  const onCancel = jest.fn();
  await renderUI(
    <Dialog visible testID="d" title="Discard this ride?" confirmLabel="Discard ride" cancelLabel="Keep ride" destructive onConfirm={onConfirm} onCancel={onCancel} />,
  );
  await fireEvent.press(screen.getByRole('button', { name: 'Keep ride' }));
  expect(onCancel).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByRole('button', { name: 'Discard ride' }));
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

it('warns developers about generic labels like "OK"', async () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
  await renderUI(<Dialog visible title="x" confirmLabel="OK" cancelLabel="Cancel" onConfirm={() => {}} onCancel={() => {}} />);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('generic'));
  warn.mockRestore();
});
