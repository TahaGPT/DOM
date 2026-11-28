/**
 * Real permission adapters for expo-location and expo-sensors (F1.3).
 * Lives under src/sim/sources/real*.ts so ESLint's sensor-import rule keeps blocking direct imports everywhere else.
 */
import * as Location from 'expo-location';
import { DeviceMotion } from 'expo-sensors';

export type RawPermissionResponse = {
  granted: boolean;
  status?: string;
  canAskAgain?: boolean;
};

export const realLocationPermissions = {
  getForeground: (): Promise<RawPermissionResponse> => Location.getForegroundPermissionsAsync(),
  requestForeground: (): Promise<RawPermissionResponse> => Location.requestForegroundPermissionsAsync(),
  getBackground: (): Promise<RawPermissionResponse> => Location.getBackgroundPermissionsAsync(),
  requestBackground: (): Promise<RawPermissionResponse> => Location.requestBackgroundPermissionsAsync(),
};

export const realMotionPermissions = {
  isAvailable: (): Promise<boolean> => DeviceMotion.isAvailableAsync(),
  getPermissions: (): Promise<RawPermissionResponse> => DeviceMotion.getPermissionsAsync(),
  requestPermissions: (): Promise<RawPermissionResponse> => DeviceMotion.requestPermissionsAsync(),
};

