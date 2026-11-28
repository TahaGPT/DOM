/**
 * Three-finger long-press gesture to open the Simulation menu (F1.7 / F1.6, dev builds only).
 * Shake is deliberately avoided because it collides with crash detection.
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import { router } from 'expo-router';

const HOLD_MS = 600;

export function DevGesture({ children }: { children: ReactNode }) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  useEffect(() => clear, []);

  const checkTouches = (e: GestureResponderEvent) => {
    if (e.nativeEvent.touches.length >= 3) {
      if (!timer.current) {
        timer.current = setTimeout(() => {
          timer.current = null;
          router.push('/dev/menu');
        }, HOLD_MS);
      }
    } else {
      clear();
    }
  };

  return (
    <View style={{ flex: 1 }} onTouchStart={checkTouches} onTouchMove={checkTouches} onTouchEnd={checkTouches} onTouchCancel={clear}>
      {children}
    </View>
  );
}

