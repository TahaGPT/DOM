/** Runs the convoy engine while I'm sharing (F4.5) and delivers its alerts. Mount once, on the RideMode screen. */
import { useEffect, useRef, useState } from 'react';
import type { AlertEvent } from '@dom/engine/convoy';
import { useSession } from '@/features/auth/session';
import { getEvent } from '@/features/events/api';
import { fetchLobby } from '@/features/events/lobby';
import type { ConvoyViewModel } from '@/features/ridemode/ConvoyBar';
import { useIncidentStore } from '@/features/safety/incidentStore';
import { locationHub } from '@/sim/sensors';
import { isSharing, useConvoy, type PingKind } from './convoyStore';
import type { QuickMsg } from './quickMessages/phrases';
import { leadOrHostId, routeFromPolyline, shouldSpeak, type Roster } from './engineBridge';
import { createEngineLoop } from './engineLoop';
import { sendConvoyAlert } from './fanout';
import type { GapAlertScope } from '@/features/voice/settingsStore';

// dev builds only: a simulated ride takes its roster, route and (optionally) this phone's position from the bots
const simConvoy: typeof import('@/sim/convoyBridge') | null =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/convoyBridge') : null;

const TICK_MS = 3_000;
const ROSTER_MS = 15_000;
const SOLO: ConvoyViewModel = { mode: 'solo' };

export function useConvoyEngine(opts: { onAlert: (e: AlertEvent) => void; onPing: (kind: PingKind, fromName: string) => void; onQuick: (msg: QuickMsg, fromName: string) => void; scope: GapAlertScope }): ConvoyViewModel {
  const myId = useSession((s) => s.userId);
  const sharing = useConvoy(isSharing);
  const eventId = useConvoy((s) => s.eventId);
  const [vm, setVm] = useState<ConvoyViewModel>(SOLO);
  const live = useRef(opts);
  useEffect(() => {
    live.current = opts;
  });

  useEffect(() => {
    if (!sharing || !eventId || !myId) return;
    let alive = true;
    const simmed = !!simConvoy && eventId === simConvoy.SIM_EVENT_ID;
    let roster: Roster = { hostId: '', riders: [] };
    let planned: ReturnType<typeof routeFromPolyline> = null;
    const rosterNow = (): Roster => (simmed ? simConvoy!.currentSimRoster(myId) : roster);
    const loadRoster = () =>
      simmed ? Promise.resolve() : Promise.all([getEvent(eventId), fetchLobby(eventId)])
        .then(([ev, list]) => {
          if (!alive || !ev) return;
          planned = routeFromPolyline(ev.route?.polyline);
          roster = { hostId: ev.hostId, riders: list.map((r) => ({ id: r.userId, name: r.displayName ?? '', role: r.role })) };
        })
        .catch(() => {});
    const loop = createEngineLoop({
      myId,
      eventId,
      get planned() {
        return simmed ? simConvoy!.currentSimRoute() : planned;
      },
      roster: rosterNow,
      sharers: () => useConvoy.getState().sharers,
      riders: () => useConvoy.getState().riders,
      myFix: () => {
        const simFix = simmed ? simConvoy!.currentSimMyFix() : null;
        if (simFix) return simFix;
        const f = locationHub.snapshot().latest;
        return f ? { t: f.t, lat: f.lat, lng: f.lng, speed: f.speed } : null;
      },
      incidents: () => {
        const a = useIncidentStore.getState().active;
        return new Set(a && (a.phase === 'countdown' || a.phase === 'dispatching' || a.phase === 'dispatched') ? [myId] : []);
      },
      onAlerts: (events) => {
        const ros = rosterNow();
        const me = ros.riders.find((r) => r.id === myId);
        const who = { id: myId, role: me?.role ?? 'rider', isHost: ros.hostId === myId } as const;
        for (const e of events) if (shouldSpeak(e, who, live.current.scope)) live.current.onAlert(e);
      },
      onViewModel: (next) => alive && setVm(next),
      fanout: (e) => sendConvoyAlert(eventId, e),
    } as Parameters<typeof createEngineLoop>[0]);
    void loadRoster();
    const unsubPing = useConvoy.subscribe((s, prev) => {
      if (s.ping && s.ping !== prev.ping) live.current.onPing(s.ping.kind, rosterNow().riders.find((r) => r.id === s.ping!.fromId)?.name ?? '');
      if (s.quick && s.quick !== prev.quick) {
        const m = s.quick.msg;
        // a message for the Lead is for the Lead's phone only (retractions pass so a shown banner can be removed)
        if (m.to === 'lead' && !m.retract && leadOrHostId(rosterNow(), s.sharers) !== myId) return;
        live.current.onQuick(m, rosterNow().riders.find((r) => r.id === m.uid)?.name ?? '');
      }
    });
    const t1 = setInterval(() => loop.tick(Date.now()), TICK_MS);
    const t2 = setInterval(() => void loadRoster(), ROSTER_MS);
    return () => {
      alive = false;
      clearInterval(t1);
      clearInterval(t2);
      unsubPing();
      loop.reset();
      setVm(SOLO);
    };
  }, [sharing, eventId, myId]);

  return sharing ? vm : SOLO;
}
