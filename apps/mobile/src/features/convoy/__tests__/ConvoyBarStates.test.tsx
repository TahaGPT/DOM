import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { ConvoyBar, type ConvoyViewModel } from '@/features/ridemode/ConvoyBar';

const vm: ConvoyViewModel = {
  mode: 'group',
  yourId: 'me',
  riders: [
    { id: 'me', name: 'Me', isYou: true, isLead: false, isSweep: false, progressM: 5000 },
    { id: 'a', name: 'Ali', isYou: false, isLead: false, isSweep: false, progressM: 3500, state: 'behind', gapM: 1400 },
    { id: 'b', name: 'Sara', isYou: false, isLead: false, isSweep: false, progressM: 4000, state: 'signal_lost', gapM: 0 },
    { id: 'c', name: 'Hamza', isYou: false, isLead: true, isSweep: false, progressM: 7000, state: 'ahead', gapM: 2000 },
    { id: 'd', name: 'Bilal', isYou: false, isLead: false, isSweep: true, progressM: 4900, state: 'with_pack', gapM: 0 },
  ],
};

it('every flagged state has its own icon + words (signal lost is not “behind”)', async () => {
  await renderUI(<ConvoyBar convoy={vm} />);
  expect(screen.getByTestId('rider-a-behind')).toBeTruthy();
  expect(screen.getByTestId('rider-b-signal_lost')).toBeTruthy();
  expect(screen.getByTestId('rider-c-ahead')).toBeTruthy();
  expect(screen.queryByTestId('rider-d-with_pack')).toBeNull();
  expect(screen.getByText('1.4 km behind')).toBeTruthy();
  expect(screen.getByText('Signal lost')).toBeTruthy();
  expect(screen.getByText('2.0 km ahead')).toBeTruthy();
});
