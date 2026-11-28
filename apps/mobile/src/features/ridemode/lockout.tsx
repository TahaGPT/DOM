/**
 * Speed lockout service (F2.2).
 *
 * HCI principle: Constraint (Lecture 04) — above 10 km/h sustained, text inputs, browsing and
 * settings are disabled; the reason is shown. Hysteresis (5 km/h, 3 s) prevents flicker.
 *
 * Usage:
 *   const { locked } = useSpeedLockout();
 *   // wrap any distracting screen content:
 *   <LockoutGuard>…</LockoutGuard>
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button } from '@/design/components';
import { useRideStore } from '@/features/ride/rideStore';

const LOCK_KMH = 10;   // lock above this (sustained)
const UNLOCK_KMH = 5;  // unlock candidate once below this
const UNLOCK_MS = 3000; // must stay below UNLOCK_KMH for this long to unlock

/** Returns true while speed is sustained above LOCK_KMH (with 5→10 hysteresis). */
export function useSpeedLockout(): { locked: boolean } {
  const speedKmh = useRideStore((s) => s.lastFix?.speed ?? 0) * 3.6; // m/s → km/h
  const [locked, setLocked] = useState(() => speedKmh > LOCK_KMH);
  const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  if (speedKmh > LOCK_KMH && !locked) {
    setLocked(true);
  }

  useEffect(() => {
    if (speedKmh >= UNLOCK_KMH) {
      if (unlockTimer.current) {
        clearTimeout(unlockTimer.current);
        unlockTimer.current = null;
      }
      return;
    }
    if (locked && !unlockTimer.current) {
      unlockTimer.current = setTimeout(() => {
        setLocked(false);
        unlockTimer.current = null;
      }, UNLOCK_MS);
    }
  }, [speedKmh, locked]);

  useEffect(() => () => { if (unlockTimer.current) clearTimeout(unlockTimer.current); }, []);

  return { locked };
}

export type LockoutGuardProps = {
  children: ReactNode;
  onVoice?: () => void;
};

/**
 * Wraps any screen region that must be blocked while moving.
 * When locked: covers children with the lockout message.
 * When unlocked: renders children as-is.
 */
export function LockoutGuard({ children, onVoice }: LockoutGuardProps) {
  const { locked } = useSpeedLockout();
  const { space } = useTheme();
  const { t } = useTranslation('common');

  if (!locked) return <>{children}</>;

  return (
    <View
      style={{ flex: 1 }}
      testID="lockout-guard"
    >
      {/* dim the content behind */}
      <View style={{ flex: 1, opacity: 0.15 }} pointerEvents="none">
        {children}
      </View>
      {/* lockout overlay */}
      <View
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          alignItems: 'center',
          justifyContent: 'center',
          padding: space[8],
          gap: space[4],
        }}
        accessibilityRole="alert"
        testID="lockout-overlay"
      >
        <AppText variant="h2" align="center" testID="lockout-title">
          {t('ridemode.lockoutTitle')}
        </AppText>
        <AppText variant="body" tone="text2" align="center" testID="lockout-body">
          {t('ridemode.lockoutBody')}
        </AppText>
        {onVoice && (
          <Button
            label={t('ridemode.lockoutAction')}
            variant="primary"
            onPress={onVoice}
            testID="lockout-voice-btn"
          />
        )}
      </View>
    </View>
  );
}
