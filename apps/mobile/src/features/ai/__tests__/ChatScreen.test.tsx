import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderUI } from '@test/render';
import { ChatScreen } from '../ChatScreen';
import type { Bike } from '@/features/garage/api';

const mockAsk = jest.fn();
const mockLoc: { latest: { speed: number } | null } = { latest: { speed: 0 } };
const mockPush = jest.fn();
const mockSaveRule = jest.fn(async () => ({}));
const mockStore: Record<string, string> = {};
jest.mock('../api', () => ({ askAssistant: (...a: unknown[]) => mockAsk(...a) }));
jest.mock('@/sim/sensors', () => ({ useCurrentLocation: () => mockLoc }));
jest.mock('expo-router', () => ({ router: { push: (...a: unknown[]) => mockPush(...a), back: jest.fn() } }));
jest.mock('@/features/maintenance/useBikeOdometer', () => ({ useBikeOdometer: () => 12843 }));
jest.mock('@/features/maintenance/api', () => ({ readAllMaintenance: () => ({ records: [{ bikeId: 'b1', type: 'oil', doneOn: '2026-11-01' }], rules: [], fills: [] }), saveRule: (...a: unknown[]) => (mockSaveRule as (...x: unknown[]) => Promise<unknown>)(...a) }));
jest.mock('@/lib/kv', () => ({
  kv: { get: (k: string) => mockStore[k] ?? null, set: (k: string, v: string) => void (mockStore[k] = v), getJson: <T,>(k: string, f: T): T => (k in mockStore ? (JSON.parse(mockStore[k]!) as T) : f) },
}));

const bike = { id: 'b1', make: 'Honda', model: 'CD70', nickname: null, engineCc: 70, fuelType: 'petrol', odometerKm: 12000 } as Bike;
const question = { type: 'question', question: 'When does it vibrate?', options: ['Accelerating', 'Braking', 'Both', 'Not sure'] };
const assessment = { type: 'assessment', urgency: 'check_soon', areas: [{ title: 'Tyre balance', why: 'Unbalanced wheels can cause vibration.' }], self_checks: ['Check tyre pressure'], provider_type: 'tyre', reminder_type: 'chain', source: 'model', flags: [] };
const send = async (text: string) => { await fireEvent.changeText(screen.getByTestId('ai-input'), text); await fireEvent.press(screen.getByTestId('ai-send')); };

describe('ChatScreen', () => {
  beforeEach(() => { jest.clearAllMocks(); for (const k of Object.keys(mockStore)) delete mockStore[k]; mockLoc.latest = { speed: 0 }; });

  it('first message: sends the bike, counts as a new conversation, shows the question with tappable answers', async () => {
    mockAsk.mockResolvedValue({ ok: true, reply: question });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    expect(screen.getByTestId('ai-bike-chip')).toHaveTextContent(/Honda CD70 · 12,843 km/);
    await send('my bike vibrates above 60');
    await waitFor(() => expect(screen.getByText('When does it vibrate?')).toBeTruthy());
    const arg = mockAsk.mock.calls[0]![0];
    expect(arg).toMatchObject({ newThread: true, locale: 'en', bike: { make: 'Honda', model: 'CD70', engineCc: 70, odometerKm: 12843 } });
    expect(arg.bike.recentServices).toEqual([{ type: 'oil', doneOn: '2026-11-01' }]);
    expect(arg.messages).toEqual([{ role: 'user', content: 'my bike vibrates above 60' }]);
  });
  it('a chip sends that answer as the next message, and the follow-up is NOT a new conversation', async () => {
    mockAsk.mockResolvedValueOnce({ ok: true, reply: question }).mockResolvedValueOnce({ ok: true, reply: assessment });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it vibrates');
    await waitFor(() => screen.getByTestId('opt-Braking'));
    await fireEvent.press(screen.getByTestId('opt-Braking'));
    await waitFor(() => expect(screen.getByTestId('assessment-card')).toBeTruthy());
    const second = mockAsk.mock.calls[1]![0];
    expect(second.newThread).toBe(false);
    expect(second.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant', 'user']);
    expect(second.messages[2].content).toBe('Braking');
  });
  it('DANGER is answered on the phone at once: no network call at all, and no quota used', async () => {
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('my brakes failed on the hill');
    await waitFor(() => expect(screen.getByTestId('safety-banner')).toBeTruthy());
    expect(mockAsk).not.toHaveBeenCalled();
    expect(screen.getByTestId('urgency')).toHaveTextContent('Stop riding');
    expect(screen.getByTestId('rules-note')).toBeTruthy();
  });
  it('a danger mentioned earlier still escalates a later, innocent-looking answer', async () => {
    mockAsk.mockResolvedValue({ ok: true, reply: question });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it feels odd at speed');
    await waitFor(() => screen.getByTestId('opt-Both'));
    expect(screen.queryByTestId('safety-banner')).toBeNull();
    await send('the handlebars wobble badly');
    await waitFor(() => expect(screen.getByTestId('safety-banner')).toBeTruthy());
  });
  it('unavailable: keeps the conversation, says so, offers retry, a mechanic search and the basic checklist', async () => {
    mockAsk.mockResolvedValue({ ok: false, kind: 'unavailable' });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it vibrates');
    await waitFor(() => expect(screen.getByTestId('ai-error')).toHaveTextContent(/isn't available right now/));
    expect(screen.getByTestId('msg-user-0')).toBeTruthy();
    expect(screen.getByTestId('check-1')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('fallback-find'));
    expect(mockPush).toHaveBeenCalledWith({ pathname: '/(tabs)/nearby', params: { category: 'mechanic' } });
  });
  it('retry after a server error does not use a second free chat (the first attempt was already counted)', async () => {
    mockAsk.mockResolvedValueOnce({ ok: false, kind: 'unavailable' }).mockResolvedValueOnce({ ok: true, reply: question });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it vibrates');
    await waitFor(() => screen.getByTestId('ai-retry'));
    await fireEvent.press(screen.getByTestId('ai-retry'));
    await waitFor(() => screen.getByText('When does it vibrate?'));
    expect([mockAsk.mock.calls[0]![0].newThread, mockAsk.mock.calls[1]![0].newThread]).toEqual([true, false]);
  });
  it('no signal is not counted: the retry is still a new conversation', async () => {
    mockAsk.mockResolvedValueOnce({ ok: false, kind: 'offline' }).mockResolvedValueOnce({ ok: true, reply: question });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it vibrates');
    await waitFor(() => expect(screen.getByTestId('ai-error')).toHaveTextContent(/needs internet/));
    await fireEvent.press(screen.getByTestId('ai-retry'));
    await waitFor(() => screen.getByText('When does it vibrate?'));
    expect(mockAsk.mock.calls[1]![0].newThread).toBe(true);
  });
  it('limit reached: says when it resets, and still offers non-AI help; safety warnings still work', async () => {
    mockAsk.mockResolvedValue({ ok: false, kind: 'limit', resetsOn: '2027-01-01', limit: 5 });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it vibrates');
    await waitFor(() => expect(screen.getByTestId('ai-limit')).toHaveTextContent(/resets on 2027-01-01/));
    expect(screen.getByTestId('fallback-find')).toBeTruthy();
    expect(screen.queryByTestId('ai-retry')).toBeNull();
    await send('and now the brakes failed');
    await waitFor(() => expect(screen.getByTestId('safety-banner')).toBeTruthy());
  });
  it('LOCKED while moving: typing disabled with the reason, nothing can be sent', async () => {
    mockLoc.latest = { speed: 10 }; // 36 km/h
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    expect(screen.getByTestId('ai-moving')).toBeTruthy();
    expect(screen.getByTestId('ai-input').props.editable).toBe(false);
    expect(screen.getByTestId('ai-send')).toBeDisabled();
    expect(mockAsk).not.toHaveBeenCalled();
  });
  it('the conversation is saved on the phone as it goes', async () => {
    mockAsk.mockResolvedValue({ ok: true, reply: question });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('it vibrates');
    await waitFor(() => screen.getByText('When does it vibrate?'));
    const saved = JSON.parse(mockStore['ai.threads.v1']!).b1;
    expect(saved.messages.map((m: { role: string }) => m.role)).toEqual(['user', 'assistant']);
    expect(saved.counted).toBe(true);
  });
  it('a saved conversation comes back when the screen opens', async () => {
    mockStore['ai.threads.v1'] = JSON.stringify({ b1: { id: 't1', updatedAt: 1, counted: true, messages: [{ role: 'user', content: 'it vibrates' }, { role: 'assistant', content: 'When does it vibrate?', reply: question }] } });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    expect(screen.getByText('When does it vibrate?')).toBeTruthy();
    expect(screen.getByTestId('opt-Braking')).toBeTruthy();
  });
  it('"Start over" clears it from the screen and from the phone', async () => {
    mockStore['ai.threads.v1'] = JSON.stringify({ b1: { id: 't1', updatedAt: 1, counted: true, messages: [{ role: 'user', content: 'it vibrates' }, { role: 'assistant', content: 'When does it vibrate?', reply: question }] } });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await fireEvent.press(screen.getByTestId('ai-reset'));
    expect(screen.queryByText('When does it vibrate?')).toBeNull();
    expect(screen.getByTestId('ai-intro')).toBeTruthy();
    expect(JSON.parse(mockStore['ai.threads.v1']!).b1).toBeUndefined();
  });
  it('a suggested reminder needs a Confirm: cancel does nothing, confirm adds it with the default interval', async () => {
    mockAsk.mockResolvedValue({ ok: true, reply: assessment });
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    await send('the chain is noisy');
    await waitFor(() => screen.getByTestId('suggest-reminder'));
    await fireEvent.press(screen.getByTestId('suggest-reminder'));
    expect(mockSaveRule).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Not now'));
    expect(mockSaveRule).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('suggest-reminder'));
    await fireEvent.press(screen.getByText('Add reminder'));
    await waitFor(() => expect(mockSaveRule).toHaveBeenCalledWith(expect.objectContaining({ bikeId: 'b1', type: 'chain', intervalKm: 500, intervalDays: 30 })));
  });
  it('tells the rider what is sent to the AI service', async () => {
    await renderUI(<ChatScreen bike={bike} locale="en" />);
    expect(screen.getByTestId('ai-privacy')).toHaveTextContent(/sent to an AI service/);
  });
});
