/** Connectivity (F1.1). `isOnline()` is a cheap synchronous read used by the offline queue. */
import NetInfo, { type NetInfoState } from '@react-native-community/netinfo';
import { useSyncExternalStore } from 'react';

let online = true;
const listeners = new Set<() => void>();

/** null `isInternetReachable` means "not checked yet" — treat as online until proven otherwise. */
export const isStateOnline = (s: Pick<NetInfoState, 'isConnected' | 'isInternetReachable'>) =>
  s.isConnected === true && s.isInternetReachable !== false;

export function startNetInfo() {
  return NetInfo.addEventListener((s) => {
    const next = isStateOnline(s);
    if (next !== online) {
      online = next;
      listeners.forEach((l) => l());
    }
  });
}

export const isOnline = () => online;

export function onConnectivityChange(l: () => void) {
  listeners.add(l);
  return () => void listeners.delete(l);
}

export function useIsOnline() {
  return useSyncExternalStore(onConnectivityChange, isOnline, isOnline);
}
