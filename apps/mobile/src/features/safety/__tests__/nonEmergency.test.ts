import { sendNonEmergencyHelp, type GroupHelpPingPayload, type NonEmergencyDeps } from '../nonEmergency';
import * as env from '@/lib/env';

describe('nonEmergency help (F3.3)', () => {
  it('never calls emergencyNumber(), sends group ping payload when in a group, and opens share sheet when solo', async () => {
    const emergencySpy = jest.spyOn(env, 'emergencyNumber');
    const pings: GroupHelpPingPayload[] = [];
    const shares: string[] = [];
    const assists: string[] = [];

    const deps: NonEmergencyDeps = {
      broadcastGroupPing: async (p) => {
        pings.push(p);
      },
      openShareSheet: async (text) => {
        shares.push(text);
      },
      recordAssist: (helpType) => {
        assists.push(helpType);
      },
    };

    const groupRes = await sendNonEmergencyHelp(
      {
        helpType: 'flat_tyre',
        message: 'Flat tyre near Margalla',
        lat: 33.6844,
        lng: 73.0479,
        eventId: 'evt-1',
      },
      deps,
    );
    expect(groupRes.mode).toBe('group');
    expect(groupRes.nearbyCategory).toBe('tyre');
    expect(pings).toEqual([
      {
        kind: 'help',
        helpType: 'flat_tyre',
        message: 'Flat tyre near Margalla',
        lat: 33.6844,
        lng: 73.0479,
        eventId: 'evt-1',
      },
    ]);
    expect(shares).toHaveLength(0);

    const soloRes = await sendNonEmergencyHelp(
      {
        helpType: 'out_of_fuel',
        message: 'Need fuel',
        lat: 33.6844,
        lng: 73.0479,
      },
      deps,
    );
    expect(soloRes.mode).toBe('solo');
    expect(soloRes.nearbyCategory).toBe('fuel');
    expect(shares).toHaveLength(1);
    expect(shares[0]).toContain('maps.google.com');
    expect(assists).toEqual(['flat_tyre', 'out_of_fuel']);
    expect(emergencySpy).not.toHaveBeenCalled();
    emergencySpy.mockRestore();
  });
});

