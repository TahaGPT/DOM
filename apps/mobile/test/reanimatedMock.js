/**
 * Minimal Reanimated stand-in for Jest. Reanimated 4 needs its native UI runtime (not available under Jest) and its
 * official mock imports the real module. Components here only need: Animated.View / createAnimatedComponent, shared
 * values, animated styles/props, timing helpers and useReducedMotion (controllable via __setReducedMotion).
 */
const RN = jest.requireActual('react-native');
let reduced = false;
const passthrough = (v) => v;
module.exports = {
  __esModule: true,
  __setReducedMotion: (v) => (reduced = v),
  default: { View: RN.View, Text: RN.Text, createAnimatedComponent: (c) => c },
  createAnimatedComponent: (c) => c,
  useReducedMotion: () => reduced,
  useSharedValue: (v) => ({ value: v }),
  useAnimatedStyle: (f) => f(),
  useAnimatedProps: (f) => f(),
  withTiming: passthrough,
  withSpring: passthrough,
  withDelay: (_d, v) => v,
  withRepeat: passthrough,
  withSequence: (...v) => v[v.length - 1],
  cancelAnimation: () => {},
  Easing: { linear: () => 0, in: () => () => 0, out: () => () => 0, inOut: () => () => 0, cubic: () => 0 },
};
