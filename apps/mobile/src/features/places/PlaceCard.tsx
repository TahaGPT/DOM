/**
 * One place in the Nearby list (F5.2). Everything a rider needs without opening details: distance + direction,
 * open/closed in words, where the data came from and how old it is, and Call / Navigate as big buttons.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Divider, StatusPill, useToast } from '@/design/components';
import { openCall, openNavigation } from './intents';
import { compass, etaMinutes, formatDistance, SOURCE_NAMES, updatedLabel } from './format';
import { placeStatus } from './status';
import { PlaceActions } from './PlaceActions';
import { trustOf } from './trust';
import type { Place } from './types';

// same text the import writes (supabase/functions/_shared/poi/categorize.ts)
const AUTO_WORKSHOP_NOTE = 'Auto workshop: may also repair bikes';
const CLINIC_NOTE = 'Clinic: may not treat emergencies';

export function PlaceCard({ place, index, now, onChanged }: { place: Place; index?: number; now?: Date; onChanged?: () => void }) {
  const { t } = useTranslation();
  const { colors: c, radius, space } = useTheme();
  const toast = useToast();
  const status = placeStatus(place, now);
  const trust = trustOf(place, now);
  const dir = place.bearingDeg == null ? null : compass(place.bearingDeg);
  const dist = place.distanceM == null ? null : formatDistance(place.distanceM);
  const statusText = t(`places.status.${status.key}`, status.params);
  const sourceLine = t('places.source', { source: SOURCE_NAMES[place.source], when: updatedLabel(place.verifiedAt) });

  const a11y = t('places.a11y', {
    name: place.name,
    dist: dist ?? '',
    dir: dir ? t(`places.direction.${dir}`) : '',
    status: statusText,
    actions: place.phone ? t('places.a11yActions') : t('places.a11yNavOnly'),
  });

  const call = async () => {
    if (!place.phone) return;
    toast.show({ message: t('places.calling'), tone: 'info' });
    await openCall(place.phone);
  };
  const navigate = async () => {
    toast.show({ message: t('places.navigating'), tone: 'info' });
    if (!(await openNavigation(place.lat, place.lng))) toast.show({ message: t('places.noMaps'), tone: 'error' });
  };

  return (
    <Card variant={index === 0 ? 'raised' : 'default'} ambient={index === 0} testID={`place-${place.id}`} style={{ gap: space[2] }}>
      <Pressable
        testID={`open-${place.id}`}
        accessibilityRole="button"
        accessibilityLabel={a11y}
        accessibilityHint={t('places.detail.title')}
        onPress={() => router.push(`/place/${place.id}`)}
        style={{ gap: space[2], minHeight: 48 }}
      >
        <View style={styles.titleRow}>
          {index != null && (
            <View style={[styles.pinBadge, { backgroundColor: c.brand, borderRadius: radius.pill }]}>
              <AppText variant="caption" tone="onBrand" style={styles.pinText}>{index + 1}</AppText>
            </View>
          )}
          <AppText variant="h2" style={styles.flex} numberOfLines={2}>{place.name}</AppText>
        </View>
        {dist && dir && (
          <AppText variant="label" tone="text2" testID="place-distance" style={styles.tabular}>
            {t('places.distanceLine', { dist, dir: t(`places.direction.${dir}`), min: etaMinutes(place.distanceM!) })}
          </AppText>
        )}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          <StatusPill testID="place-status" tone={status.tone} icon={status.icon} label={statusText} />
          {trust.kind === 'unverified' && <StatusPill testID="place-trust" tone="info" icon="info" label={t('places.trust.unverified')} />}
          {trust.kind === 'confirmed' && <StatusPill testID="place-trust" tone="ok" icon="check" label={t('places.trust.confirmed', { count: trust.count, ago: trust.ago })} />}
          {place.partnerTier && <StatusPill tone="info" icon="check" label={t('places.partner')} />}
          {place.emergency && <StatusPill tone="info" icon="hospital" label={t('places.emergencyDept')} />}
        </View>
        {place.note && <AppText variant="caption" tone="text2" testID="place-note">{place.note === AUTO_WORKSHOP_NOTE ? t('places.autoWorkshop') : place.note === CLINIC_NOTE ? t('places.clinicNote') : place.note}</AppText>}
        <AppText variant="caption" tone="text3" testID="place-source">{sourceLine}</AppText>
      </Pressable>
      <PlaceActions place={place} onChanged={onChanged} />
      <Divider />
      <View style={{ flexDirection: 'row', gap: space[2] }}>
        {place.phone && (
          <View style={styles.flex}>
            <Button testID={`call-${place.id}`} label={t('places.call')} icon="phone" variant="secondary" pill fullWidth onPress={() => void call()} />
          </View>
        )}
        <View style={styles.flex}>
          <Button testID={`navigate-${place.id}`} label={t('places.navigate')} icon="route" pill fullWidth onPress={() => void navigate()} />
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  titleRow: { flexDirection: 'row', gap: 10, alignItems: 'center' },
  pinBadge: { minWidth: 26, height: 26, paddingHorizontal: 7, alignItems: 'center', justifyContent: 'center' },
  pinText: { fontVariant: ['tabular-nums'], fontWeight: '700' },
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
});
