/**
 * PreRideSheet — bottom sheet shown before starting a ride (F2.1 §5).
 * HCI: progressive disclosure (quick-checks collapsed), explicit confirmation,
 * GPS accuracy guard prevents accidental start with poor signal (error prevention).
 */
import { useState, useEffect } from 'react';
import { View, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import { AppText, Button, Card, Icon, PressableX, Sheet, SegmentedControl, StatusPill } from '@/design/components';
import { useTheme } from '@/design/theme';
import { originalsCheckEnabled } from '@/features/documents/documentsStore';
import { WeatherLine } from '@/features/weather/WeatherLine';
import { useWeather } from '@/features/weather/weatherApi';
import { useRideStore } from './rideStore';
import type { RideMode } from './rideStorage';

// ── Types ─────────────────────────────────────────────────────────────────────

export type PreRideSheetProps = {
  visible: boolean;
  onStart: (mode: RideMode) => void;
  onClose: () => void;
};

// ── Component ─────────────────────────────────────────────────────────────────

export function PreRideSheet({ visible, onStart, onClose }: PreRideSheetProps) {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();
  const lowBatteryWarning = useRideStore((s) => s.lowBatteryWarning);
  const rainLockPreferred = useRideStore((s) => s.rainLockPreferred);
  const setRainLockPreferred = useRideStore((s) => s.setRainLockPreferred);

  const [mode, setMode] = useState<RideMode>('solo');
  const [checksOpen, setChecksOpen] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [gpsReady, setGpsReady] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const weather = useWeather(coords?.lat ?? null, coords?.lng ?? null);

  // GPS accuracy polling (foreground only — intentional bypass of sensor hub)
  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    let cancelled = false;
    let sub: Location.LocationSubscription | null = null;

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted' || cancelled) return;
      sub = await Location.watchPositionAsync(
        { accuracy: Location.Accuracy.High, timeInterval: 2000, distanceInterval: 0 },
        (loc) => {
          if (cancelled) return;
          const acc = loc.coords.accuracy ?? 999;
          setGpsAccuracy(Math.round(acc));
          setGpsReady(acc < 30);
          setCoords({ lat: loc.coords.latitude, lng: loc.coords.longitude });
        },
      );
    })();

    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [visible]);

  // Battery monitoring
  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    const sub = Battery.addBatteryLevelListener(({ batteryLevel }) => {
      useRideStore.getState().setLowBatteryWarning(batteryLevel < 0.15);
    });
    // Immediate check
    Battery.getBatteryLevelAsync()
      .then((level) => useRideStore.getState().setLowBatteryWarning(level < 0.15))
      .catch(() => {});
    return () => sub.remove();
  }, [visible]);

  const handleStart = () => onStart(mode);

  const CHECKS = [
    t('ride.checkTyres'),
    t('ride.checkBrakes'),
    t('ride.checkLights'),
    t('ride.checkFuel'),
    t('ride.checkGear'),
    // F6.5: only when the rider turned it on in Papers
    ...(originalsCheckEnabled() ? [t('documents.originalsCheck')] : []),
  ];

  return (
    <Sheet visible={visible} title={t('ride.startRide')} onClose={onClose} testID="pre-ride-sheet">
      {/* Low-battery banner */}
      {lowBatteryWarning && (
        <StatusPill testID="low-battery-banner" tone="caution" icon="alert" label={t('ride.lowBattery')} />
      )}

      {/* Ride mode */}
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">
          {t('ride.modeLabel')}
        </AppText>
        <SegmentedControl
          options={[
            { label: t('ride.modeSolo'), value: 'solo' },
            { label: t('ride.modeGroup'), value: 'group' },
          ]}
          value={mode}
          onChange={(v) => setMode(v as RideMode)}
          accessibilityLabel={t('ride.modeLabel')}
          testID="ride-mode-control"
        />
      </View>

      {/* Quick checklist */}
      <Card style={{ gap: space[2] }}>
        <PressableX
          onPress={() => setChecksOpen((o) => !o)}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 36 }}
          testID="quick-checks-toggle"
          accessibilityRole="button"
          accessibilityLabel={t('ride.quickChecks')}
          accessibilityState={{ expanded: checksOpen }}
        >
          <AppText variant="label" tone="text1">{t('ride.quickChecks')}</AppText>
          <View style={{ transform: [{ rotate: checksOpen ? '-90deg' : '90deg' }] }}>
            <Icon name="chevron" size={18} color={c.text2} />
          </View>
        </PressableX>

        {checksOpen && (
          <View style={{ gap: 4, paddingTop: space[1] }} testID="quick-checks-list">
            {CHECKS.map((label) => (
              <AppText key={label} variant="body" tone="text1">
                • {label}
              </AppText>
            ))}
            <AppText variant="caption" tone="text2" style={{ marginTop: 4 }}>
              {t('ride.checkNote')}
            </AppText>
          </View>
        )}
      </Card>

      {/* GPS status (never colour alone) */}
      <View testID="gps-status">
        <StatusPill
          tone={gpsReady ? 'ok' : 'caution'}
          icon={gpsReady ? 'check' : 'location'}
          label={
            gpsAccuracy === null
              ? t('ride.gpsSearching', { accuracy: '—' })
              : gpsReady
                ? t('ride.gpsReady', { accuracy: gpsAccuracy })
                : t('ride.gpsSearching', { accuracy: gpsAccuracy })
          }
        />
      </View>

      {/* F2.6 weather line */}
      <WeatherLine
        forecast={weather.forecast}
        fromCache={weather.fromCache}
        loading={weather.loading}
        error={weather.error}
        rainLockEnabled={rainLockPreferred}
        onEnableRainLock={() => setRainLockPreferred(true)}
      />
      {/* F6.5 originals item slot — renders nothing until F6.5 exists */}

      {/* Start button */}
      {gpsReady ? (
        <Button
          variant="primary"
          size="ride"
          label={t('ride.startRide')}
          onPress={handleStart}
          testID="start-ride-button"
        />
      ) : (
        <Button
          variant="primary"
          size="ride"
          label={t('ride.startRide')}
          onPress={handleStart}
          disabled
          disabledReason={t('ride.gpsSearching', { accuracy: gpsAccuracy ?? '—' })}
          testID="start-ride-button"
        />
      )}

      {/* Start anyway (poor GPS) */}
      {!gpsReady && gpsAccuracy !== null && (
        <Button
          variant="ghost"
          label={t('ride.startAnyway')}
          onPress={handleStart}
          testID="start-anyway-button"
          style={{ marginTop: 8 }}
        />
      )}
    </Sheet>
  );
}
