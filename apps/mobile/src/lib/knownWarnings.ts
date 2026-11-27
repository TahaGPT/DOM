/**
 * Third-party warnings we have investigated and that need no action. Each entry is an EXACT message prefix with the
 * reason; anything else still shows. Review when upgrading the library named.
 */
import { LogBox } from 'react-native';

export const KNOWN_WARNINGS = [
  // NativeWind (react-native-css-interop 0.2) registers className support on every RN component at startup, which
  // touches RN 0.88's deprecated ImageBackground getter. DOM never renders ImageBackground.
  'ImageBackground is deprecated and will be removed in a future release.',
];

LogBox.ignoreLogs(KNOWN_WARNINGS);
