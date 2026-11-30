/** One convoy-engine pass every few seconds (F4.5). Pure core, so it runs the same in tests and in the app. */
import { createAlertDecider, createConvoyTracker, type AlertEvent, type RiderStatus } from '@dom/engine/convoy';
import type { LatLng } from '@dom/engine/geo';
import type { Route } from '@dom/engine/route';
import type { ConvoyViewModel } from '@/features/ridemode/ConvoyBar';
import { buildReadings, isFanoutDevice, pickTrack, toViewModel, trailOwner, wantsFanout, type MyFix, type Roster } from './engineBridge';
import type { RiderMap } from './subscriber';

export type LoopDeps = {
  myId: string;
  eventId: string;
  planned: Route | null;
  roster: () => Roster;
  sharers: () => string[];
  riders: () => RiderMap;
  myFix: () => MyFix | null;
  /** ids with a crash/SOS in progress (the SOS flow owns them) */
  incidents: () => ReadonlySet<string>;
  onAlerts: (events: AlertEvent[]) => void;
  onViewModel: (vm: ConvoyViewModel, statuses: RiderStatus[]) => void;
  /** called once per (rider, state) for the one phone that sends pushes */
  fanout: (e: AlertEvent) => void;
};

const TRAIL_MAX = 4000;

export function createEngineLoop(deps: LoopDeps) {
  const name = (id: string) => deps.roster().riders.find((r) => r.id === id)?.name || '';
  const tracker = createConvoyTracker({ leadId: () => deps.roster().riders.find((r) => r.role === 'lead')?.id ?? null, incidents: deps.incidents });
  const decider = createAlertDecider({ selfId: deps.myId, rideKey: deps.eventId, nameOf: (id) => name(id) || 'A rider' });
  const trail: LatLng[] = [];
  const pushed = new Set<string>();

  function tick(now: number) {
    const roster = deps.roster();
    const sharers = deps.sharers();
    const riders = deps.riders();
    const mine = deps.myFix();
    const owner = trailOwner(roster, sharers);
    const ownerPos = owner === deps.myId ? mine : owner ? riders[owner] : null;
    if (ownerPos && !deps.planned) {
      const last = trail[trail.length - 1];
      if (!last || last.lat !== ownerPos.lat || last.lng !== ownerPos.lng) trail.push({ lat: ownerPos.lat, lng: ownerPos.lng });
      if (trail.length > TRAIL_MAX) trail.splice(0, trail.length - TRAIL_MAX);
    }
    const track = pickTrack(deps.planned, trail);
    const readings = buildReadings({ now, myId: deps.myId, mine, riders, sharers, track, extend: !deps.planned });
    const { riders: statuses } = tracker.update(now, readings);
    deps.onViewModel(toViewModel(statuses, roster, deps.myId), statuses);
    const events = decider.decide(now, statuses);
    if (events.length) deps.onAlerts(events);
    if (isFanoutDevice(roster, sharers, deps.myId)) {
      for (const e of events) {
        if (wantsFanout(e, deps.myId) && !pushed.has(e.key + '|' + Math.floor(now / 300_000))) {
          pushed.add(e.key + '|' + Math.floor(now / 300_000));
          deps.fanout(e);
        }
      }
    }
    return statuses;
  }

  return { tick, reset: () => { tracker.reset(); decider.reset(); trail.length = 0; pushed.clear(); } };
}
