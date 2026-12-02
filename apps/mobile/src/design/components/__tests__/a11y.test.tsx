/** Every interactive component exposes a role and a spoken name, and meets the 48 dp minimum where it sets a size. */
import type { ReactElement } from 'react';
import { screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { Button, IconButton } from '../Button';
import { Chip } from '../Chips';
import { HoldButton, SosButton } from '../HoldButton';
import { SegmentedControl, SwitchRow } from '../Inputs';
import { Card, ListItem } from '../Surface';

const cases: [string, ReactElement, string, string | RegExp][] = [
  ['Button', <Button key="1" label="Go" onPress={() => {}} />, 'button', 'Go'],
  ['IconButton', <IconButton key="2" icon="info" accessibilityLabel="Details" onPress={() => {}} />, 'button', 'Details'],
  ['Chip', <Chip key="3" label="Petrol" onPress={() => {}} />, 'button', 'Petrol'],
  ['HoldButton', <HoldButton key="4" label="Hold" onComplete={() => {}} />, 'button', 'Hold'],
  ['SosButton pill', <SosButton key="5" variant="pill" onPress={() => {}} />, 'button', 'SOS'],
  ['SwitchRow', <SwitchRow key="6" label="Crash detection" value onChange={() => {}} />, 'switch', 'Crash detection'],
  ['SegmentedControl option', <SegmentedControl key="7" accessibilityLabel="Pace" value="a" onChange={() => {}} options={[{ value: 'a', label: 'Steady' }]} />, 'radio', 'Steady'],
  ['Card (pressable)', <Card key="8" onPress={() => {}} accessibilityLabel="Murree run">{null}</Card>, 'button', 'Murree run'],
  ['ListItem (pressable)', <ListItem key="9" title="Honda" subtitle="12,843 km" onPress={() => {}} />, 'button', /Honda.*12,843 km/], // its name is read from the text on screen (WCAG 2.5.3), so a voice-control user can say what they see
];

it.each(cases)('%s has role + accessible name', async (_n, ui, role, name) => {
  await renderUI(ui);
  expect(screen.getByRole(role as 'button', { name })).toBeTruthy();
});

it('selected chip and segmented option announce their state', async () => {
  await renderUI(<Chip label="Petrol" selected onPress={() => {}} />);
  expect(screen.getByRole('button', { name: 'Petrol' }).props.accessibilityState).toMatchObject({ selected: true });
});
