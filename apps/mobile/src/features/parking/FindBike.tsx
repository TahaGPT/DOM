/** Find my bike (F5.4): big distance, an arrow that points at the bike, the note and photo, walking directions, and "Got my bike" with undo. */
import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, StatusPill, SwitchRow, TextField, useToast } from '@/design/components';
import { storePhoto } from '@/features/documents/documentsStore';
import { openNavigation } from '@/features/places/intents';
import { useCurrentLocation } from '@/sim/sensors';
import { arrowRotation, bearingDeg, distanceM, formatWalk } from './geo';
import { useHeading } from './heading';
import { cancelParkingReminder, REMINDER_OPTIONS_MIN, scheduleParkingReminder } from './reminder';
import { saveParkingHere } from './saveParking';
import { autoParkingEnabled, clearParking, forgetCleared, getParking, setAutoParking, undoClear, updateParking, type ParkingSpot } from './store';

export const WEAK_GPS_M = 30;

export function FindBike() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const { latest } = useCurrentLocation();
  const heading = useHeading();
  const [spot, setSpot] = useState<ParkingSpot | null>(() => getParking());
  const [note, setNote] = useState(() => getParking()?.note ?? '');
  const [auto, setAuto] = useState(() => autoParkingEnabled());

  const save = () => {
    const s = saveParkingHere();
    if (!s) return toast.show({ message: t('parking.noFix'), tone: 'error' });
    setSpot(s);
    setNote('');
    toast.show({ message: t('parking.saved'), tone: 'success' });
  };

  const gotIt = async () => {
    if (!spot) return;
    await cancelParkingReminder(spot.reminderId);
    clearParking();
    setSpot(null);
    toast.showUndo(t('parking.cleared'), () => {
      const back = undoClear();
      if (back) {
        setSpot(back);
        setNote(back.note);
      }
    });
    setTimeout(() => forgetCleared(), 6000);
  };

  const photo = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) return toast.show({ message: t('parking.cameraDenied'), tone: 'error' });
      const r = await ImagePicker.launchCameraAsync({ quality: 0.5 });
      const uri = r.canceled ? null : r.assets[0]?.uri;
      if (uri) setSpot(updateParking({ photoUri: await storePhoto(uri) })); // copied into DOM's own storage so it survives the camera cache being cleaned
    } catch {
      toast.show({ message: t('parking.cameraDenied'), tone: 'error' });
    }
  };

  const remind = async (min: number) => {
    if (!spot) return;
    await cancelParkingReminder(spot.reminderId);
    const id = await scheduleParkingReminder(min, t('parking.reminderTitle'), t('parking.reminderBody'));
    if (!id) return toast.show({ message: t('parking.reminderOff'), tone: 'error' });
    setSpot(updateParking({ reminderId: id }));
    toast.show({ message: t('parking.reminderSet', { min }), tone: 'success' });
  };

  if (!spot) {
    return (
      <View style={{ padding: space[4], gap: space[4] }} testID="parking-empty">
        <AppText variant="h2">{t('parking.emptyTitle')}</AppText>
        <AppText variant="body" tone="text2">{t('parking.emptyBody')}</AppText>
        <Button testID="parking-save" label={t('parking.save')} icon="location" size="lg" fullWidth onPress={save} />
        <SwitchRow testID="parking-auto" label={t('parking.autoLabel')} description={t('parking.autoHint')} value={auto} onChange={(v) => { setAuto(v); setAutoParking(v); }} />
      </View>
    );
  }

  const here = latest ? { lat: latest.lat, lng: latest.lng } : null;
  const dist = here ? distanceM(here, spot) : null;
  const rot = here && heading != null ? arrowRotation(bearingDeg(here, spot), heading) : null;
  const weak = spot.acc > WEAK_GPS_M;

  return (
    <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4] }} keyboardShouldPersistTaps="handled" testID="parking-find">
      <Card variant="glow">
        <View style={{ alignItems: 'center', gap: space[2] }}>
          <View style={{ transform: [{ rotate: `${rot ?? 0}deg` }], opacity: rot == null ? 0.3 : 1 }} testID="parking-arrow" accessibilityLabel={rot == null ? t('parking.noCompass') : t('parking.arrowLabel', { deg: Math.round(rot) })}>
            <Icon name="route" size={72} color={c.brandInk} />
          </View>
          <AppText variant="display" testID="parking-distance" accessibilityLiveRegion="polite">{dist == null ? '…' : formatWalk(dist)}</AppText>
          <AppText variant="caption" tone="text2">
            {spot.auto ? t('parking.autoSaved') : t('parking.savedAt', { when: new Date(spot.savedAt).toLocaleTimeString('en', { hour: 'numeric', minute: '2-digit' }) })}
          </AppText>
        </View>
      </Card>
      {weak && <StatusPill testID="parking-weak" tone="caution" icon="alert" label={t('parking.weakGps', { acc: Math.round(spot.acc) })} />}
      {spot.photoUri && <Image source={{ uri: spot.photoUri }} style={{ width: '100%', height: 200, borderRadius: 16 }} accessibilityLabel={t('parking.photoLabel')} />}
      <TextField testID="parking-note" label={t('parking.note')} placeholder={t('parking.notePlaceholder')} value={note} maxLength={140} onChangeText={setNote} onBlur={() => updateParking({ note })} />
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        <Button testID="parking-photo" label={t('parking.addPhoto')} variant="secondary" onPress={() => void photo()} />
        <Button testID="parking-navigate" label={t('parking.navigate')} icon="route" onPress={() => void openNavigation(spot.lat, spot.lng, undefined, true)} />
      </View>
      <AppText variant="label" tone="text2">{t('parking.remindMe')}</AppText>
      <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
        {REMINDER_OPTIONS_MIN.map((m) => (
          <Button key={m} testID={`parking-remind-${m}`} label={t('parking.minutes', { min: m })} variant="ghost" onPress={() => void remind(m)} />
        ))}
      </View>
      <Button testID="parking-got-it" label={t('parking.gotIt')} variant="secondary" icon="check" fullWidth onPress={() => void gotIt()} />
      <Button testID="parking-resave" label={t('parking.saveHere')} variant="ghost" fullWidth onPress={save} />
      <SwitchRow testID="parking-auto" label={t('parking.autoLabel')} description={t('parking.autoHint')} value={auto} onChange={(v) => { setAuto(v); setAutoParking(v); }} />
      <Button testID="parking-close" label={t('common.close')} variant="ghost" fullWidth onPress={() => router.back()} />
    </ScrollView>
  );
}
