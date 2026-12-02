import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Linking, Share } from 'react-native';
import { renderUI } from '@test/render';
import { SendToPeople } from '../SendToPeople';

const people = [{ name: 'Mom', phone: '+923001234567' }, { name: 'Sara', phone: '+923007654321' }];

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(true as never);
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction' } as never);
});
afterEach(() => jest.restoreAllMocks());

describe('Send on WhatsApp', () => {
  it('one button per person; it opens THEIR WhatsApp chat with the message ready (number without + or spaces)', async () => {
    await renderUI(<SendToPeople recipients={people} message="Follow along: https://x/y?t=1" />);
    await fireEvent.press(screen.getByTestId('wa-0'));
    expect(Linking.openURL).toHaveBeenCalledWith('https://wa.me/923001234567?text=Follow%20along%3A%20https%3A%2F%2Fx%2Fy%3Ft%3D1');
  });

  it('says "Opened", not "Sent": DOM cannot know whether the rider pressed send in WhatsApp', async () => {
    await renderUI(<SendToPeople recipients={people} message="hi" />);
    expect(screen.getByTestId('wa-0')).toHaveTextContent('Send to Mom on WhatsApp');
    await fireEvent.press(screen.getByTestId('wa-0'));
    await waitFor(() => expect(screen.getByTestId('wa-0')).toHaveTextContent('Opened for Mom ✓'));
    expect(screen.getByTestId('wa-1')).toHaveTextContent('Send to Sara on WhatsApp');
  });

  it('tells the screen when every person has been opened', async () => {
    const onAll = jest.fn();
    await renderUI(<SendToPeople recipients={people} message="hi" onAllOpened={onAll} />);
    await fireEvent.press(screen.getByTestId('wa-0'));
    await waitFor(() => expect(screen.getByTestId('wa-0')).toHaveTextContent(/Opened/));
    expect(onAll).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('wa-1'));
    await waitFor(() => expect(onAll).toHaveBeenCalledTimes(1));
  });

  it('if WhatsApp cannot be opened, the button stays as it was (nothing is claimed)', async () => {
    (Linking.openURL as jest.Mock).mockRejectedValueOnce(new Error('no app'));
    await renderUI(<SendToPeople recipients={people} message="hi" />);
    await fireEvent.press(screen.getByTestId('wa-0'));
    await waitFor(() => expect(Linking.openURL).toHaveBeenCalled());
    expect(screen.getByTestId('wa-0')).toHaveTextContent('Send to Mom on WhatsApp');
  });

  it('a share button covers groups and other apps', async () => {
    await renderUI(<SendToPeople recipients={people} message="hello group" />);
    await fireEvent.press(screen.getByTestId('wa-share'));
    expect(Share.share).toHaveBeenCalledWith({ message: 'hello group' });
  });
});
