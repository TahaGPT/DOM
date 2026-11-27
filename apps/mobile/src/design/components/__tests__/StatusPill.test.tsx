import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { StatusPill } from '../Chips';

it.each(['ok', 'caution', 'sos', 'info', 'neutral', 'live'] as const)('%s pill shows text and is announced by its label (never colour alone)', async (tone) => {
  await renderUI(<StatusPill testID="p" tone={tone} icon="info" label={`status ${tone}`} />);
  const pill = screen.getByTestId('p');
  expect(pill.props.accessibilityLabel).toBe(`status ${tone}`);
  expect(screen.getByText(`status ${tone}`)).toBeTruthy();
});
