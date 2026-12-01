import { fireEvent, screen } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { AssessmentCard } from '../AssessmentCard';
import type { AssessmentReply } from '../types';

const base: AssessmentReply = { type: 'assessment', urgency: 'check_soon', areas: [{ title: 'Tyre balance', why: 'Unbalanced wheels can cause vibration.' }, { title: 'Wheel bearing', why: 'A worn bearing can hum.' }], self_checks: ['Check tyre pressure'], provider_type: 'tyre', reminder_type: 'none', source: 'model', flags: [] };
const noop = () => {};
const card = (r: Partial<AssessmentReply>, extra: { reminderLabel?: string | null; onFind?: (p: 'tyre' | 'mechanic') => void; onReminder?: () => void; onHelp?: () => void } = {}) =>
  renderUI(<AssessmentCard reply={{ ...base, ...r }} reminderLabel={extra.reminderLabel ?? null} onFind={extra.onFind ?? noop} onHelp={extra.onHelp ?? noop} onReminder={extra.onReminder ?? noop} />);

describe('AssessmentCard', () => {
  it('urgency is shown in words (with an icon), causes are numbered "areas to check", and the disclaimer is always there', async () => {
    await card({});
    expect(screen.getByTestId('urgency')).toHaveTextContent('Check soon');
    expect(screen.getByText('Possible areas to check')).toBeTruthy();
    expect(screen.getByTestId('area-0')).toHaveTextContent(/^1\. Tyre balance/);
    expect(screen.getByTestId('ai-disclaimer')).toHaveTextContent(/can be wrong\. It is not a mechanic's inspection\./);
    expect(screen.queryByTestId('safety-banner')).toBeNull();
  });
  it('safe self-checks are listed for non-dangerous answers', async () => {
    await card({});
    expect(screen.getByTestId('self-checks')).toHaveTextContent(/Check tyre pressure/);
  });
  it('STOP: a banner says stop riding, no self-checks are offered even if some are present, and help is one tap away', async () => {
    const onHelp = jest.fn();
    await card({ urgency: 'stop_now', self_checks: ['Ride it around the block'] }, { onHelp });
    expect(screen.getByTestId('urgency')).toHaveTextContent('Stop riding');
    expect(screen.getByTestId('safety-banner')).toHaveTextContent(/Stop riding\. Get this inspected before riding again\./);
    expect(screen.queryByTestId('self-checks')).toBeNull();
    await fireEvent.press(screen.getByTestId('get-help'));
    expect(onHelp).toHaveBeenCalled();
  });
  it('"Find nearby" opens the right kind of shop', async () => {
    const onFind = jest.fn();
    await card({ provider_type: 'tyre' }, { onFind });
    expect(screen.getByText('A tyre / puncture shop')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('find-nearby'));
    expect(onFind).toHaveBeenCalledWith('tyre');
  });
  it('no shop needed: no Find button', async () => {
    await card({ provider_type: 'none' });
    expect(screen.queryByTestId('find-nearby')).toBeNull();
  });
  it('a reminder is only an offer: nothing happens until the button is pressed', async () => {
    const onReminder = jest.fn();
    await card({}, { reminderLabel: 'chain', onReminder });
    expect(onReminder).not.toHaveBeenCalled();
    expect(screen.getByTestId('suggest-reminder')).toHaveTextContent('Add a chain reminder?');
    await fireEvent.press(screen.getByTestId('suggest-reminder'));
    expect(onReminder).toHaveBeenCalledTimes(1);
  });
  it('no reminder offer on a stop answer', async () => {
    await card({ urgency: 'stop_now' }, { reminderLabel: 'brakes' });
    expect(screen.queryByTestId('suggest-reminder')).toBeNull();
  });
  it('answers written by the rules say so (they are not AI)', async () => {
    await card({ source: 'rules', urgency: 'stop_now' });
    expect(screen.getByTestId('rules-note')).toHaveTextContent(/safety rules, not from AI/);
  });
});
