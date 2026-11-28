/**
 * Dev-only overlay showing live CrashDetector state & sampling rate (F3.1).
 * Stripped from production builds via inline EXPO_PUBLIC_APP_ENV !== 'prod' check.
 */
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/design/components';
import { useTheme } from '@/design/theme';
import { crashService } from '@/features/safety/crashService';
import type { CrashDetectorState } from '@dom/engine/crash';

export function DevCrashOverlay() {
  const { colors: c } = useTheme();
  const [state, setState] = useState<CrashDetectorState>(() => crashService.getState());
  const [hz, setHz] = useState<0 | 10 | 50>(() => crashService.getSamplingHz());

  useEffect(() => {
    const unsubEv = crashService.subscribeEvents(() => {
      setState(crashService.getState());
      setHz(crashService.getSamplingHz());
    });
    const unsubHz = crashService.subscribeSamplingHz(setHz);
    return () => {
      unsubEv();
      unsubHz();
    };
  }, []);

  if (state === 'IDLE') return null;

  return (
    <View
      pointerEvents="none"
      testID="dev-crash-overlay"
      style={[styles.pill, { backgroundColor: c.surface2, borderColor: c.borderStrong }]}
    >
      <AppText variant="caption" tone="text2">
        {`CRASH: ${state} · ${hz} Hz`}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    position: 'absolute',
    bottom: 96,
    left: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    zIndex: 99,
  },
});

