import { dispatchIncident, type DispatchDeps, type DispatchInput } from '../dispatch';

jest.mock('expo-sms', () => ({
  isAvailableAsync: jest.fn(async () => true),
  sendSMSAsync: jest.fn(async () => ({ result: 'sent' })),
}));

const BASE_INPUT: DispatchInput = {
  incidentId: 'inc-1',
  type: 'crash',
  userId: 'u1',
  riderName: 'Ali',
  riderPhone: '+923001112233',
  language: 'en',
  lat: 33.6844,
  lng: 73.0479,
  place: 'Margalla Rd',
};

describe('dispatchIncident (F3.2)', () => {
  it('retries until success within 30 s', async () => {
    let clock = 0;
    let attempts = 0;
    const composerCalls: string[][] = [];

    const deps: DispatchDeps = {
      isOnline: async () => true,
      postSosDispatch: async () => {
        attempts += 1;
        if (attempts < 3) throw new Error('network');
        return {
          ok: true,
          liveTrackToken: 'tok_retry',
          actions: [{ id: 'a1', incidentId: 'inc-1', kind: 'sms', targetLabel: 'Sara', status: 'sending', createdAt: '' }],
        };
      },
      getCachedContacts: async () => [],
      openNativeSmsComposer: async (recipients) => {
        composerCalls.push(recipients);
        return true;
      },
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
    };

    const res = await dispatchIncident(BASE_INPUT, deps);
    expect(res.ok).toBe(true);
    expect(res.liveTrackToken).toBe('tok_retry');
    expect(attempts).toBe(3);
    expect(composerCalls).toHaveLength(0);
  });

  it('opens native SMS composer after 10 s with no success', async () => {
    let clock = 0;
    const composerCalls: { recipients: string[]; body: string }[] = [];

    const deps: DispatchDeps = {
      isOnline: async () => true,
      postSosDispatch: async () => {
        throw new Error('timeout');
      },
      getCachedContacts: async () => [
        {
          id: 'c1',
          userId: 'u1',
          name: 'Sara',
          phoneE164: '+923001111111',
          relationship: 'sister',
          sortOrder: 0,
          smsEnabled: true,
          helpCircle: true,
        },
      ],
      openNativeSmsComposer: async (recipients, body) => {
        composerCalls.push({ recipients, body });
        return true;
      },
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
    };

    const res = await dispatchIncident(BASE_INPUT, deps);
    expect(res.ok).toBe(false);
    expect(res.offlineFallbackOpened).toBe(true);
    expect(composerCalls).toHaveLength(1);
    expect(composerCalls[0]!.recipients).toEqual(['+923001111111']);
    expect(composerCalls[0]!.body).toContain('maps.google.com');
  });

  it('opens native SMS composer immediately when offline', async () => {
    let clock = 0;
    const events: string[] = [];

    const deps: DispatchDeps = {
      isOnline: async () => false,
      postSosDispatch: async () => {
        events.push('post');
        throw new Error('offline');
      },
      getCachedContacts: async () => [
        {
          id: 'c1',
          userId: 'u1',
          name: 'Sara',
          phoneE164: '+923001111111',
          relationship: null,
          sortOrder: 0,
          smsEnabled: true,
          helpCircle: false,
        },
      ],
      openNativeSmsComposer: async () => {
        events.push('composer');
        return true;
      },
      sleep: async (ms) => {
        clock += ms;
      },
      now: () => clock,
    };

    const res = await dispatchIncident(BASE_INPUT, deps);
    expect(events[0]).toBe('composer');
    expect(res.offlineFallbackOpened).toBe(true);
    expect(res.actions.some((a) => a.kind === 'sms_native' && a.status === 'composer_opened')).toBe(true);
  });

  it('server reached but no SMS accepted (no provider / no contacts on server) → opens the phone’s SMS app', async () => {
    const composerCalls: string[][] = [];
    const deps: DispatchDeps = {
      isOnline: async () => true,
      postSosDispatch: async () => ({
        ok: true,
        liveTrackToken: 'tok',
        actions: [{ id: 'a1', incidentId: 'inc-1', kind: 'sms', targetLabel: 'Sara', status: 'failed', createdAt: '' }],
      }),
      getCachedContacts: async () => [
        { id: 'c1', userId: 'u1', name: 'Sara', phoneE164: '+923001111111', relationship: null, sortOrder: 0, smsEnabled: true, helpCircle: true },
      ],
      openNativeSmsComposer: async (recipients) => {
        composerCalls.push(recipients);
        return true;
      },
      sleep: async () => {},
      now: () => 0,
    };
    const res = await dispatchIncident(BASE_INPUT, deps);
    expect(res.ok).toBe(true);
    expect(res.offlineFallbackOpened).toBe(true);
    expect(composerCalls).toEqual([['+923001111111']]);
  });
});
