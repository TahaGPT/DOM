/** Navigation shell state (F1.6): tracks whether RideMode is active so the bottom tab bar hides cleanly. */
import { create } from 'zustand';

type ShellState = {
  inRideMode: boolean;
};

export const useShellStore = create<ShellState>(() => ({ inRideMode: false }));

export function setRideMode(active: boolean) {
  useShellStore.setState({ inRideMode: active });
}

