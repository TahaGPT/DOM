import { render, screen } from '@testing-library/react-native';
import { initI18n } from '@/lib/i18n';
import Welcome from '../index';

beforeAll(() => initI18n('en'));

it('renders the translated welcome copy and shows the environment in non-prod builds', async () => {
  await render(<Welcome />);
  expect(screen.getByRole('header')).toHaveTextContent('Ride together. Ride safe.');
  expect(screen.getByTestId('env-label')).toHaveTextContent('Environment: local');
});
