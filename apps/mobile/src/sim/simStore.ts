/**
 * Simulation configuration (F1.7). Which source each hub uses, plus the bot convoy state.
 * In production builds `setSim` is a no-op and everything stays 'real' (see isSimAllowed).
 */
import { useSyncExternalStore } from 'react';
import type { BotState } from '@dom/engine';

export type SimState = {
  location: { mode: 'real' } | { mode: 'replay'; fixture: string; speed: number; loop: boolean } | { mode: 'bot' };
  motion: { mode: 'real' } | { mode: 'replay'; fixture: string };
  bots: { running: boolean; route: string; count: number; states: BotState[]; /** the bot this phone plays ("Ride as bot N"), or null */ me: number | null };
};

export const INITIAL_SIM: SimState = {
  location: { mode: 'real' },
  motion: { mode: 'real' },
  bots: { running: false, route: 'isb-murree', count: 0, states: [], me: null },
};

/** Dot access so Expo inlines the value and the minifier can drop dev-only branches from production bundles. */
export const isSimAllowed = () => process.env.EXPO_PUBLIC_APP_ENV !== 'prod';

let state: SimState = INITIAL_SIM;
const listeners = new Set<() => void>();
const changeHooks = new Set<(next: SimState, prev: SimState) => void>();

export const getSim = () => state;

export function setSim(update: (s: SimState) => SimState) {
  if (!isSimAllowed()) return;
  const prev = state;
  state = update(state);
  if (state === prev) return;
  changeHooks.forEach((h) => h(state, prev));
  listeners.forEach((l) => l());
}

export const subscribeSim = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

/** Internal: hubs restart their source when the relevant part of the config changes. */
export const onSimChange = (fn: (next: SimState, prev: SimState) => void) => {
  changeHooks.add(fn);
  return () => void changeHooks.delete(fn);
};

export const useSim = () => useSyncExternalStore(subscribeSim, getSim, getSim);

/** True whenever ANY simulated input is active → the SIMULATION badge shows. */
export const isSimulating = (s: SimState) => s.location.mode !== 'real' || s.motion.mode !== 'real' || s.bots.running;

export function resetSim() {
  setSim(() => INITIAL_SIM);
}
