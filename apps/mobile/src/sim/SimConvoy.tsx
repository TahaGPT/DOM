/** Keeps the simulated convoy in step with the bots (dev builds only; mounted once in the root layout). */
import { useEffect } from 'react';
import { useSession } from '@/features/auth/session';
import { useConvoy } from '@/features/convoy/convoyStore';
import { applyDevCommand } from './commands';
import { syncSimConvoy } from './convoyBridge';
import { getSim, useSim } from './simStore';

// a handle for testers working in a browser console or driving the app with a script (dev builds only)
(globalThis as { __domDev?: unknown }).__domDev = { apply: applyDevCommand, sim: getSim, convoy: () => useConvoy.getState() };

export function SimConvoy() {
  const sim = useSim();
  const myId = useSession((s) => s.userId);
  useEffect(() => {
    syncSimConvoy(sim.bots, myId);
  }, [sim.bots, myId]);
  return null;
}
