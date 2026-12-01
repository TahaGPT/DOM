/**
 * PreRideSheet — bottom sheet shown before starting a ride (F2.1 §5).
 * HCI: progressive disclosure (quick-checks collapsed), explicit confirmation,
 * GPS accuracy guard prevents accidental start with poor signal (error prevention).
 */
import { useState, useEffect } from 'react';
import { View, Pressable, Platform } from 'react-native';
import { useTranslation } from 'react-i18next';
import * as Battery from 'expo-battery';
import * as Location from 'expo-location';
import { AppText, Button, Sheet, SegmentedControl } from '@/design/components';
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
  const { colors: c } = useTheme();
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
        <View className="bg-caution-tint rounded-lg px-4 py-2 mb-3" testID="low-battery-banner">
          <AppText variant="caption" tone="cautionInk">
            {t('ride.lowBattery')}
          </AppText>
        </View>
      )}

      {/* Ride mode */}
      <AppText variant="label" tone="text2" style={{ marginBottom: 4 }}>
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

      {/* Quick checklist */}
      <Pressable
        onPress={() => setChecksOpen((o) => !o)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16, marginBottom: 4 }}
        testID="quick-checks-toggle"
        accessibilityRole="button"
        accessibilityLabel={t('ride.quickChecks')}
      >
        <AppText variant="label" tone="text1">{t('ride.quickChecks')}</AppText>
        <AppText variant="caption" tone="text2">{checksOpen ? '▲' : '▼'}</AppText>
      </Pressable>

      {checksOpen && (
        <View className="bg-surface rounded-lg px-4 py-3 mb-2" testID="quick-checks-list">
          {CHECKS.map((label) => (
            <AppText key={label} variant="body" tone="text1" style={{ paddingVertical: 2 }}>
              • {label}
            </AppText>
          ))}
          <AppText variant="caption" tone="text2" style={{ marginTop: 4 }}>
            {t('ride.checkNote')}
          </AppText>
        </View>
      )}

      {/* GPS status */}
      <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 12, marginBottom: 16 }} testID="gps-status">
        <View
          style={{
            width: 8, height: 8, borderRadius: 4, marginRight: 8,
            backgroundColor: gpsReady ? c.ok : c.caution,
          }}
        />
        <AppText variant="caption" tone="text2" style={{ flex: 1 }}>
          {gpsAccuracy === null
            ? t('ride.gpsSearching', { accuracy: '—' })
            : gpsReady
              ? t('ride.gpsReady', { accuracy: gpsAccuracy })
              : t('ride.gpsSearching', { accuracy: gpsAccuracy })}
        </AppText>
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
