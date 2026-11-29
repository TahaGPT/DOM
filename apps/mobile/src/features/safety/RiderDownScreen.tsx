/**
 * Full-screen Rider-Down alert for convoy members (F3.5):
 *   - Shows "⚠ <NAME> MAY HAVE CRASHED" + distance & direction ("1.2 km behind you")
 *   - Speaks alert once on mount (never repeats)
 *   - Navigate (Google Maps two-wheeler intent + geo fallback), Call, I'm going
 *   - Displays responders list ("Hamza is going to Ali")
 */
import { useEffect, useRef, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Icon } from '@/design/components';
import { useTheme } from '@/design/theme';
import { speak } from '@/features/voice/tts';

export type RiderDownScreenProps = {
  incidentId: string;
  riderName: string;
  riderPhone: string;
  /** null when this phone has no position (never invent a distance) */
  distanceKm: number | null;
  /** null until the convoy engine (F4.5) knows who is ahead/behind */
  direction: 'behind' | 'ahead' | null;
  lat: number | null;
  lng: number | null;
  responders: string[];
  onRespond: () => Promise<void> | void;
  onDismiss?: () => void;
};

export function formatRiderDistance(distanceKm: number): string {
  if (distanceKm < 1) {
    return `${Math.round(distanceKm * 1000)} m`;
  }
  return `${distanceKm.toFixed(1)} km`;
}

export function buildNavigationUri(lat: number, lng: number, platform: string = Platform.OS): string {
  if (platform === 'android') {
    return `google.navigation:q=${lat},${lng}&mode=l`;
  }
  return `geo:${lat},${lng}?q=${lat},${lng}`;
}

export function RiderDownScreen({
  riderName,
  riderPhone,
  distanceKm,
  direction,
  lat,
  lng,
  responders,
  onRespond,
  onDismiss,
}: RiderDownScreenProps) {
  const { t, i18n } = useTranslation();
  const { colors: c, space } = useTheme();
  const [goingSent, setGoingSent] = useState(false);
  const spokenOnceRef = useRef(false);

  const distLabel = distanceKm === null ? t('riderDown.distanceUnknown') : formatRiderDistance(distanceKm);
  const dirLabel =
    direction === 'behind'
      ? t('sos.riderDown.behindYou')
      : direction === 'ahead'
        ? t('sos.riderDown.aheadOfYou')
        : t('sos.riderDown.awayFromYou');

  useEffect(() => {
    if (spokenOnceRef.current) return;
    spokenOnceRef.current = true;
    speak(
      t('sos.riderDown.spokenOnce', {
        name: riderName,
        distance: distLabel,
        direction: dirLabel,
      }),
      { priority: 'critical', interrupt: true, language: i18n.language },
    );
  }, [dirLabel, distLabel, i18n.language, riderName, t]);

  const handleNavigate = async () => {
    if (lat === null || lng === null) return;
    const navUri = buildNavigationUri(lat, lng);
    try {
      await Linking.openURL(navUri);
    } catch {
      await Linking.openURL(`https://maps.google.com/?q=${lat},${lng}`);
    }
  };

  const handleCall = () => {
    if (!riderPhone) return;
    void Linking.openURL(`tel:${riderPhone}`);
  };

  const handleGoing = async () => {
    if (goingSent) return;
    setGoingSent(true);
    await onRespond();
  };

  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: c.bg }}
      edges={['top', 'bottom']}
      testID="rider-down-screen"
    >
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }}>
        <View style={[styles.banner, { backgroundColor: c.sos }]}>
          <Icon name="alert" size={28} color={c.onSos} />
          <View style={{ flex: 1 }}>
            <AppText variant="h1" tone="onSos" testID="rider-down-title">
              {t('sos.riderDown.title', { name: riderName.toUpperCase() })}
            </AppText>
            <AppText variant="h2" tone="onSos" testID="rider-down-distance">
              {`${distLabel} ${dirLabel}`}
            </AppText>
          </View>
        </View>

        <View style={{ gap: space[3] }}>
          {lat === null || lng === null ? (
            <Button
              testID="rider-down-navigate"
              label={t('sos.riderDown.navigate', { name: riderName })}
              variant="primary"
              size="ride"
              fullWidth
              disabled
              disabledReason={t('sos.help.noLocation')}
              onPress={() => void handleNavigate()}
            />
          ) : (
            <Button
              testID="rider-down-navigate"
              label={t('sos.riderDown.navigate', { name: riderName })}
              variant="primary"
              size="ride"
              fullWidth
              onPress={() => void handleNavigate()}
            />
          )}
          {!riderPhone ? (
            <Button
              testID="rider-down-call"
              label={t('sos.riderDown.call', { name: riderName })}
              variant="secondary"
              size="lg"
              fullWidth
              disabled
              disabledReason={t('sos.riderDown.noPhone')}
              onPress={handleCall}
            />
          ) : (
            <Button
              testID="rider-down-call"
              label={t('sos.riderDown.call', { name: riderName })}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={handleCall}
            />
          )}
          {goingSent ? (
            <Button
              testID="rider-down-going"
              label={t('sos.riderDown.goingSent')}
              variant="secondary"
              size="lg"
              fullWidth
              disabled
              disabledReason={t('sos.riderDown.goingSent')}
              onPress={() => void handleGoing()}
            />
          ) : (
            <Button
              testID="rider-down-going"
              label={t('sos.riderDown.imGoing')}
              variant="secondary"
              size="lg"
              fullWidth
              onPress={() => void handleGoing()}
            />
          )}
        </View>

        {responders.length > 0 ? (
          <Card testID="rider-down-responders">
            <View style={{ gap: space[1] }}>
              <AppText variant="label" tone="text2">
                {t('sos.riderDown.respondersTitle')}
              </AppText>
              {responders.map((r, i) => (
                <AppText key={`${r}-${i}`} variant="body">
                  {t('sos.riderDown.responderLine', { responder: r, name: riderName })}
                </AppText>
              ))}
            </View>
          </Card>
        ) : null}

        {onDismiss ? (
          <Button label={t('common.cancel')} variant="ghost" fullWidth onPress={onDismiss} />
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 18,
    borderRadius: 16,
  },
});

