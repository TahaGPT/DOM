/**
 * Runs the live-location publisher while an SOS is dispatched (review fix 2026-11-29: the publisher existed but was
 * never started, so the "live" page only ever showed the position from the moment of the alert).
 *
 * Starts when the active incident is dispatched with a live token; stops on "I'm safe", cancel, a new incident, or
 * when the 2-hour link expires. It keeps the location hub subscribed for that time, so GPS keeps flowing even when no
 * ride is being recorded.
 */
import { locationHub } from '@/sim/sensors';
import type { GpsFix } from '@dom/engine';
import { useIncidentStore, type ActiveIncident } from './incidentStore';
import { createDefaultLivePublisherDeps, startLivePublisher, type LivePublisherDeps, type LivePoint } from './livePublisher';

export const LIVE_SHARING_MAX_MS = 2 * 60 * 60 * 1000;

type Running = { token: string; stop: () => void };

export function shouldShare(active: ActiveIncident | null, now = Date.now()): string | null {
  if (!active || active.phase !== 'dispatched' || !active.liveTrackToken) return null;
  const since = Date.parse(active.dispatchedAt ?? active.triggeredAt);
  if (Number.isFinite(since) && now - since >= LIVE_SHARING_MAX_MS) return null;
  return active.liveTrackToken;
}

export function startLiveSharingBinding(
  makeDeps: (getPoint: () => LivePoint | null) => LivePublisherDeps = createDefaultLivePublisherDeps,
  subscribeLocation: (fn: (fix: GpsFix) => void) => () => void = locationHub.subscribe,
): () => void {
  let running: Running | null = null;
  let expiry: ReturnType<typeof setTimeout> | null = null;

  const stop = () => {
    running?.stop();
    running = null;
    if (expiry) clearTimeout(expiry);
    expiry = null;
  };

  const sync = () => {
    const token = shouldShare(useIncidentStore.getState().active);
    if (token === running?.token) return;
    stop();
    if (!token) return;
    let latest: GpsFix | null = null;
    const unsubLoc = subscribeLocation((fix) => {
      latest = fix;
    });
    const getPoint = (): LivePoint | null =>
      latest ? { lat: latest.lat, lng: latest.lng, acc: latest.acc ?? null, speedKmh: Math.max(0, latest.speed) * 3.6 } : null;
    const pub = startLivePublisher(token, makeDeps(getPoint));
    running = {
      token,
      stop: () => {
        pub.stop();
        unsubLoc();
      },
    };
    expiry = setTimeout(() => {
      stop();
    }, LIVE_SHARING_MAX_MS);
  };

  sync();
  const unsub = useIncidentStore.subscribe(sync);
  return () => {
    unsub();
    stop();
  };
}
