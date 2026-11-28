import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { SosPill } from '../SosPill';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({ router: { push: (href: unknown) => mockPush(href) } }));

describe('SosPill', () => {
  beforeEach(() => mockPush.mockClear());

  it('navigates to /sos/manual and exposes TalkBack label and hold hint', async () => {
    await renderUI(<SosPill />);
    const pill = screen.getByRole('button', { name: 'SOS' });
    expect(pill.props.accessibilityHint).toBe('Hold to send emergency alert');

    await fireEvent.press(pill);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush).toHaveBeenCalledWith('/sos/manual');
  });
});

