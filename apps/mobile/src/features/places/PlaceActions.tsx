/** One-tap rider reports on a card (F5.3): confirm / closed for community spots, "Open now ✓" / "Closed" for anyone within 150 m. */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Button, useToast } from '@/design/components';
import { locationHub } from '@/sim/sensors';
import { checkInPlace, classifyCheckInError, reportPlace } from './api';
import type { Place } from './types';

export const CHECKIN_METRES = 150;

export function PlaceActions({ place, onChanged }: { place: Place; onChanged?: () => void }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const community = place.source === 'community' && !place.mine;
  const near = place.distanceM != null && place.distanceM <= CHECKIN_METRES;
  if (!community && !near) return null;

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      toast.show({ message: ok, tone: 'success' });
      onChanged?.();
    } catch (e) {
      const kind = classifyCheckInError(e);
      toast.show({ message: t(kind === 'unknown' ? 'places.actionFailed' : `places.checkinErrors.${kind}`), tone: 'error' });
    } finally {
      setBusy(false);
    }
  };
  const checkIn = (state: 'open' | 'closed') => {
    const fix = locationHub.snapshot().latest;
    if (!fix) return toast.show({ message: t('places.checkinErrors.too_far'), tone: 'error' });
    void run(() => checkInPlace(place.id, state, fix.lat, fix.lng), t('places.checkedIn'));
  };

  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }} testID={`actions-${place.id}`}>
      {community && (
        <>
          <Button testID={`confirm-${place.id}`} variant="ghost" label={t('places.stillHere')} icon="check" loading={busy} onPress={() => void run(() => reportPlace(place.id, 'confirm'), t('places.thanks'))} />
          <Button testID={`closed-${place.id}`} variant="ghost" label={t('places.reportClosed')} loading={busy} onPress={() => void run(() => reportPlace(place.id, 'closed'), t('places.thanks'))} />
        </>
      )}
      {near && (
        <>
          <Button testID={`open-now-${place.id}`} variant="ghost" label={t('places.openNowCheck')} icon="check" loading={busy} onPress={() => checkIn('open')} />
          <Button testID={`closed-now-${place.id}`} variant="ghost" label={t('places.reportClosed')} loading={busy} onPress={() => checkIn('closed')} />
        </>
      )}
    </View>
  );
}
