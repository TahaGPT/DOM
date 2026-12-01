/** Add or edit one paper (F6.5): photos, number, dates, notes. Saved on this phone only. */
import { useState } from 'react';
import { Alert, Image, Platform, ScrollView, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, StatusPill, TextField, useToast } from '@/design/components';
import { Header } from '@/features/shell/Header';
import { deleteDoc, deletePhoto, getDoc, saveDoc, setReminderIds, storePhoto } from '@/features/documents/documentsStore';
import { isoDay, parseDay } from '@/features/documents/expiry';
import { cancelReminders, rescheduleReminders } from '@/features/documents/reminders';
import type { DocType } from '@/features/documents/types';

const TYPES: DocType[] = ['licence', 'registration', 'insurance', 'permit', 'tokenTax'];

export default function EditPaper() {
  const p = useLocalSearchParams<{ type?: string; bikeId?: string; bikeLabel?: string; id?: string }>();
  const existing = p.id ? getDoc(p.id) : null;
  const type = (existing?.type ?? (TYPES.includes(p.type as DocType) ? (p.type as DocType) : 'licence')) as DocType;
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const toast = useToast();
  const [photos, setPhotos] = useState<string[]>(existing?.photos ?? []);
  const [added, setAdded] = useState<string[]>([]); // photos copied during this edit: removed again if the rider leaves without saving
  const [number, setNumber] = useState(existing?.number ?? '');
  const [issue, setIssue] = useState(existing?.issueDate ?? '');
  const [expiry, setExpiry] = useState(existing?.expiryDate ?? '');
  const [note, setNote] = useState(existing?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [iosPicker, setIosPicker] = useState<'issue' | 'expiry' | null>(null);

  const addPhoto = async (source: 'camera' | 'gallery') => {
    setError(null);
    try {
      if (source === 'camera') {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) return;
      }
      const res = source === 'camera' ? await ImagePicker.launchCameraAsync({ quality: 0.7 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
      if (res.canceled || !res.assets[0]) return;
      const stored = await storePhoto(res.assets[0].uri);
      setPhotos((l) => [...l, stored]);
      setAdded((l) => [...l, stored]);
    } catch {
      setError(t('documents.form.saveFailed'));
    }
  };
  const removePhoto = (uri: string) => {
    setPhotos((l) => l.filter((x) => x !== uri));
    if (added.includes(uri)) {
      deletePhoto(uri);
      setAdded((l) => l.filter((x) => x !== uri));
    }
  };

  const pickDate = (which: 'issue' | 'expiry') => {
    const current = parseDay(which === 'issue' ? issue : expiry) ?? new Date();
    const onChange = (_e: DateTimePickerEvent, d?: Date) => {
      if (Platform.OS === 'ios') setIosPicker(null);
      if (!d) return;
      (which === 'issue' ? setIssue : setExpiry)(isoDay(d));
    };
    if (Platform.OS === 'android') DateTimePickerAndroid.open({ value: current, mode: 'date', onChange });
    else setIosPicker(which);
  };

  const badIssue = issue !== '' && !parseDay(issue);
  const badExpiry = expiry !== '' && !parseDay(expiry);

  const save = async () => {
    if (photos.length === 0) return setError(t('documents.form.needPhoto'));
    if (badIssue || badExpiry) return setError(t('documents.form.badDate'));
    setBusy(true);
    try {
      const doc = saveDoc({ type, bikeId: p.bikeId || existing?.bikeId || null, bikeLabel: p.bikeLabel || existing?.bikeLabel || null, photos, number, issueDate: issue || null, expiryDate: expiry || null, note }, existing?.id);
      // photos the rider removed from an existing paper are deleted now that the change is saved
      (existing?.photos ?? []).filter((u) => !photos.includes(u)).forEach(deletePhoto);
      const renew = t(`documents.renew.${type}`);
      const ids = await rescheduleReminders(doc.reminderIds, doc.expiryDate, (n) => ({ title: t('documents.reminder.title', { doc: t(`documents.types.${type}`) }), body: t(`documents.reminder.body${n}`, { renew }) }));
      setReminderIds(doc.id, ids);
      toast.show({ message: t('documents.form.saved'), tone: 'success' });
      router.back();
    } catch {
      setError(t('documents.form.saveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const remove = () =>
    Alert.alert(t('documents.form.deleteTitle'), t('documents.form.deleteBody'), [
      { text: t('documents.form.cancel'), style: 'cancel' },
      {
        text: t('documents.form.deleteConfirm'),
        style: 'destructive',
        onPress: async () => {
          if (!existing) return;
          await cancelReminders(existing.reminderIds);
          deleteDoc(existing.id);
          toast.show({ message: t('documents.form.deleted'), tone: 'info' });
          router.back();
        },
      },
    ]);

  const leave = () => {
    added.forEach(deletePhoto);
    router.back();
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top', 'bottom']} testID="paper-edit-screen">
      <Header title={t(`documents.types.${type}`)} showBack onBack={leave} />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[3], paddingBottom: space[8] }} keyboardShouldPersistTaps="handled">
        <AppText variant="label" tone="text2">{t('documents.form.photos')}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {photos.map((uri, i) => (
            <View key={uri} style={{ gap: space[1] }}>
              <Image source={{ uri }} style={{ width: 120, height: 90, borderRadius: 12 }} accessibilityLabel={t('documents.officer.side', { n: i + 1 })} />
              <Button testID={`remove-photo-${i}`} label={t('documents.form.removePhoto')} variant="ghost" onPress={() => removePhoto(uri)} />
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
          <Button testID="paper-camera" label={t('documents.form.addPhoto')} variant="secondary" onPress={() => void addPhoto('camera')} />
          <Button testID="paper-gallery" label={t('documents.form.fromGallery')} variant="secondary" onPress={() => void addPhoto('gallery')} />
        </View>

        <TextField testID="paper-number" label={t('documents.form.number')} value={number} onChangeText={setNumber} maxLength={40} autoCapitalize="characters" />
        {(['issue', 'expiry'] as const).map((which) => {
          const value = which === 'issue' ? issue : expiry;
          const set = which === 'issue' ? setIssue : setExpiry;
          return (
            <View key={which} style={{ gap: space[1] }}>
              <TextField testID={`paper-${which}`} label={t(`documents.form.${which}`)} helper={t('documents.form.dateFormat')} value={value} onChangeText={set} maxLength={10} keyboardType="numbers-and-punctuation" error={(which === 'issue' ? badIssue : badExpiry) ? t('documents.form.badDate') : null} />
              <View style={{ flexDirection: 'row', gap: space[2] }}>
                {Platform.OS !== 'web' && <Button testID={`paper-pick-${which}`} label={t('documents.form.pick')} variant="ghost" onPress={() => pickDate(which)} />}
                {value !== '' && <Button label={t('documents.form.clear')} variant="ghost" onPress={() => set('')} />}
              </View>
            </View>
          );
        })}
        {iosPicker && <DateTimePicker value={parseDay(iosPicker === 'issue' ? issue : expiry) ?? new Date()} mode="date" display="inline" onChange={(_e, d) => { setIosPicker(null); if (d) (iosPicker === 'issue' ? setIssue : setExpiry)(isoDay(d)); }} />}

        <TextField testID="paper-note" label={t('documents.form.note')} value={note} onChangeText={setNote} maxLength={200} multiline />
        {error && <StatusPill testID="paper-error" tone="sos" icon="error" label={error} />}
        <Button testID="paper-save" label={t('documents.form.save')} size="lg" fullWidth loading={busy} onPress={() => void save()} />
        {existing && <Button testID="paper-delete" label={t('documents.delete')} variant="ghost" fullWidth onPress={remove} />}
        <AppText variant="caption" tone="text3">{t('documents.privacy')}</AppText>
      </ScrollView>
    </SafeAreaView>
  );
}
