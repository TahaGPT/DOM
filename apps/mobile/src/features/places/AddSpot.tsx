/**
 * Add a community spot (F5.3). Four things to fill in (type, name, optional phone and note), the position comes from GPS.
 * Locked while moving; a duplicate within 40 m is offered before anything is added.
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, StatusPill, TextField } from '@/design/components';
import { blockedBy } from '@/design/components/Button';
import { useCurrentLocation } from '@/sim/sensors';
import { addSpot, classifySpotError, findDuplicates, reportPlace, type SpotError } from './api';
import type { PlaceCategory } from './types';

export const SPOT_CATEGORIES: PlaceCategory[] = ['tyre', 'mechanic', 'fuel', 'ev'];
/** same rule as the quick messages: typing is for when the bike is stopped */
export const MAX_ADD_KMH = 5;

type Dup = { id: string; name: string; source: string };

export function AddSpot({ initialCategory = 'tyre' }: { initialCategory?: PlaceCategory }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const { latest } = useCurrentLocation();
  const [category, setCategory] = useState<PlaceCategory>(SPOT_CATEGORIES.includes(initialCategory) ? initialCategory : 'tyre');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SpotError | null>(null);
  const [dups, setDups] = useState<Dup[] | null>(null);
  const [done, setDone] = useState(false);

  const kmh = latest ? Math.max(0, latest.speed) * 3.6 : 0;
  const moving = kmh >= MAX_ADD_KMH;
  const canSubmit = !!latest && !moving && name.trim().length >= 2 && !busy;

  const create = async () => {
    if (!latest) return;
    setBusy(true);
    setError(null);
    try {
      await addSpot({ category, name: name.trim(), lat: latest.lat, lng: latest.lng, phone: phone.trim() ? `+${phone.replace(/\D/g, '')}` : undefined, note: note.trim() });
      setDone(true);
    } catch (e) {
      setError(classifySpotError(e));
    } finally {
      setBusy(false);
      setDups(null);
    }
  };

  const submit = async () => {
    if (!latest) return;
    setBusy(true);
    setError(null);
    try {
      const found = await findDuplicates(latest.lat, latest.lng, category);
      if (found.length > 0) {
        setDups(found);
        setBusy(false);
        return;
      }
    } catch {
      // the duplicate check is a courtesy: if it fails we still let the rider add
    }
    await create();
  };

  const confirmInstead = async (id: string) => {
    setBusy(true);
    try {
      await reportPlace(id, 'confirm');
      router.back();
    } catch (e) {
      setError(classifySpotError(e));
      setDups(null);
      setBusy(false);
    }
  };

  if (done) {
    return (
      <View style={{ padding: space[4], gap: space[4] }} testID="spot-added">
        <StatusPill tone="ok" icon="check" label={t('places.add.added')} />
        <Button testID="spot-done" label={t('places.add.done')} pill fullWidth onPress={() => router.back()} />
      </View>
    );
  }

  if (dups) {
    return (
      <View style={{ padding: space[4], gap: space[3] }} testID="spot-duplicates">
        <AppText variant="h2">{t('places.add.duplicateTitle')}</AppText>
        <AppText variant="body" tone="text2">{t('places.add.duplicateBody')}</AppText>
        {dups.map((d) => (
          <Card key={d.id} style={{ gap: space[2] }}>
            <AppText variant="label">{d.name}</AppText>
            {d.source === 'community' && <Button testID={`dup-confirm-${d.id}`} label={t('places.add.confirmInstead')} variant="secondary" pill fullWidth loading={busy} onPress={() => void confirmInstead(d.id)} />}
          </Card>
        ))}
        <Button testID="dup-add-new" label={t('places.add.addNew')} pill fullWidth loading={busy} onPress={() => void create()} />
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3] }} keyboardShouldPersistTaps="handled">
      <AppText variant="label" tone="text2">{t('places.add.category')}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {SPOT_CATEGORIES.map((c) => (
          <Chip key={c} testID={`spot-cat-${c}`} label={t(`places.chips.${c}`)} icon={c} selected={category === c} onPress={() => setCategory(c)} />
        ))}
      </View>
      <TextField testID="spot-name" label={t('places.add.name')} placeholder={t('places.add.namePlaceholder')} value={name} onChangeText={setName} maxLength={80} editable={!moving} />
      <TextField testID="spot-phone" label={t('places.add.phone')} prefix="+" keyboardType="phone-pad" value={phone} onChangeText={setPhone} maxLength={15} editable={!moving} />
      <TextField testID="spot-note" label={t('places.add.note')} helper={t('places.add.noteHint', { n: note.length })} value={note} onChangeText={setNote} maxLength={140} editable={!moving} />
      <AppText variant="caption" tone="text2" testID="spot-where">
        {latest ? t('places.add.where', { acc: Math.round(latest.acc) }) : t('places.add.noLocation')}
      </AppText>
      <AppText variant="caption" tone="text3">{t('places.add.rule')}</AppText>
      {moving && <StatusPill testID="spot-moving" tone="caution" icon="alert" label={t('places.add.moving')} />}
      {error && <StatusPill testID="spot-error" tone="sos" icon="error" label={t(`places.add.errors.${error}`)} />}
      <Button
        testID="spot-submit"
        label={t('places.add.submit')}
        pill
        fullWidth
        loading={busy}
        {...blockedBy(canSubmit ? null : moving ? t('places.add.moving') : !latest ? t('places.add.noLocation') : t('places.add.name'))}
        onPress={() => void submit()}
      />
    </ScrollView>
  );
}
