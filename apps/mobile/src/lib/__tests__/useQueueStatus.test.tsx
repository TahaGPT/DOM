import { act, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

// Use the in-memory store instead of native SQLite in tests.
jest.mock('../offlineQueueStore', () => ({ sqliteQueueStore: () => jest.requireActual('../offlineQueue').memoryStore() }));
jest.mock('../netinfo', () => ({ isOnline: () => true, onConnectivityChange: () => () => {} }));

import { queue, registerQueueHandler, useQueueStatus, QUEUE_STATUS_KEY } from '../queue';

function Status({ id }: { id: string }) {
  const item = useQueueStatus(id);
  return <Text testID="status">{item ? QUEUE_STATUS_KEY[item.status] : 'none'}</Text>;
}

it('useQueueStatus re-renders through pending → sent with the agreed vocabulary keys', async () => {
  registerQueueHandler('test.hook', async () => {});
  const id = queue.enqueue('test.hook', {});
  await render(<Status id={id} />);
  expect(screen.getByTestId('status')).toHaveTextContent('queue.pending');
  await act(() => queue.flush());
  expect(screen.getByTestId('status')).toHaveTextContent('queue.sent');
});
