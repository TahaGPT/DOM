/**
 * GestureLayer (F2.3).
 *
 * Wraps the RideMode HUD content with a full-screen GestureDetector using
 * Gesture.Exclusive(doubleTap, panGesture) and renders ButtonTwins when enabled.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { AccessibilityInfo, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { classifyPanGesture } from './thresholds';
import { executeGesture, type GestureContext } from './actions';
import { useGestureSettings } from './settingsStore';
import { ButtonTwins } from './ButtonTwins';

export type GestureLayerProps = {
  children: ReactNode;
  ctx: GestureContext;
  enabled?: boolean;
};

export function GestureLayer({ children, ctx, enabled = true }: GestureLayerProps) {
  const { width, height } = useWindowDimensions();
  const { sensitivity, showActionButtons, leftHandedMirror, customMappings, isPro } =
    useGestureSettings();

  const [screenReaderOn, setScreenReaderOn] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isScreenReaderEnabled()
      .then(setScreenReaderOn)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', setScreenReaderOn);
    return () => sub.remove();
  }, []);

  const mappingOpts = { isPro, customMappings, leftHandedMirror };

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .enabled(enabled)
    .runOnJS(true)
    .onEnd((_e, success) => {
      if (success) {
        executeGesture('doubleTap', ctx, mappingOpts);
      }
    });

  const pan = Gesture.Pan()
    .enabled(enabled)
    .runOnJS(true)
    .onEnd((e) => {
      const startX = e.x - e.translationX;
      const gesture = classifyPanGesture({
        dx: e.translationX,
        dy: e.translationY,
        vx: e.velocityX,
        vy: e.velocityY,
        width,
        height,
        startX,
        sensitivity,
      });
      if (gesture) {
        executeGesture(gesture, ctx, mappingOpts);
      }
    });

  const composed = Gesture.Exclusive(doubleTap, pan);

  return (
    <GestureDetector gesture={composed}>
      <View style={styles.root} testID="gesture-layer">
        {children}
        <ButtonTwins
          visible={showActionButtons || screenReaderOn}
          ctx={ctx}
          leftHandedMirror={leftHandedMirror}
        />
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
});

