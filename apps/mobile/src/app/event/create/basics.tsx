/** Create ride — Step 1 Basics (F4.1): title, date & time, cover. */
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as ImagePicker from 'expo-image-picker';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Chip, TextField, useToast, blockedBy, PressableX } from '@/design/components';
import { secureUuid } from '@/lib/random';
import { useSession } from '@/features/auth/session';
import { uploadCover } from '@/features/events/api';
import { COVER_PRESETS, Cover } from '@/features/events/covers';
import { TITLE_MAX, stepReasons, useCreateRide } from '@/features/events/createStore';
import { formatWhen } from '@/features/events/editDiff';
import { WizardFrame } from '@/features/events/WizardFrame';

export default function Basics() {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const toast = useToast();
  const uid = useSession((s) => s.userId);
  const { draft, set, resumable, editing, open, resume, discard } = useCreateRide();
  const [touched, setTouched] = useState(false);
  const [iosPicker, setIosPicker] = useState<'date' | 'time' | null>(null);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (uid && !editing && useCreateRide.getState().uid !== uid) open(uid);
  }, [uid, editing, open]);

  const reasons = stepReasons('basics', draft);
  const titleError = touched && (reasons.includes('title') || reasons.includes('titleLong')) ? t(`events.create.reasons.${reasons.includes('title') ? 'title' : 'titleLong'}`) : null;

  const pick = (mode: 'date' | 'time') => {
    const value = new Date(draft.startsAt);
    const onChange = (_e: DateTimePickerEvent, d?: Date) => {
      if (Platform.OS === 'ios') setIosPicker(null);
      if (!d) return;
      const next = new Date(draft.startsAt);
      if (mode === 'date') next.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
      else next.setHours(d.getHours(), d.getMinutes(), 0, 0);
      set({ startsAt: next.toISOString() });
    };
    if (Platform.OS === 'android') DateTimePickerAndroid.open({ value, mode, onChange, is24Hour: true, minimumDate: new Date() });
    else setIosPicker(mode);
  };

  const uploadPhoto = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [16, 9] });
    if (res.canceled || !res.assets[0]) return;
    setUploading(true);
    try {
      set({ coverPath: await uploadCover(res.assets[0].uri, secureUuid()), coverPreset: null });
    } catch {
      toast.show({ message: t('events.create.coverFailed'), tone: 'error' });
    } finally {
      setUploading(false);
    }
  };

  const next = () => {
    setTouched(true);
    if (reasons.length === 0) router.push('/event/create/route');
  };

  return (
    <WizardFrame
      step={1}
      title={t('events.create.basicsTitle')}
      testID="create-basics"
      footer={
        <Button
          testID="basics-next"
          label={t('common.next')}
          fullWidth
          size="lg"
          onPress={next}
          {...blockedBy(touched && reasons.length ? reasons.map((r) => t(`events.create.reasons.${r}`)).join(' ') : null)}
        />
      }
    >
      {resumable && (
        <Card testID="resume-draft">
          <View style={{ gap: space[2] }}>
            <AppText variant="label">{t('events.create.resumeTitle')}</AppText>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              <Button testID="resume-yes" label={t('events.create.resume')} onPress={resume} />
              <Button testID="resume-no" label={t('events.create.startFresh')} variant="ghost" onPress={discard} />
            </View>
          </View>
        </Card>
      )}
      <TextField
        testID="event-title"
        label={t('events.create.titleLabel')}
        helper={t('events.create.titleHelper')}
        value={draft.title}
        maxLength={TITLE_MAX}
        error={titleError}
        onChangeText={(v) => set({ title: v })}
        onBlur={() => setTouched(true)}
      />
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('events.create.whenLabel')}</AppText>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <Button testID="pick-date" label={formatWhen(draft.startsAt).split(',')[0] ?? ''} variant="secondary" icon="calendar" onPress={() => pick('date')} />
          <Button testID="pick-time" label={new Date(draft.startsAt).toTimeString().slice(0, 5)} variant="secondary" icon="clock" onPress={() => pick('time')} />
        </View>
        {touched && reasons.includes('timePast') && <AppText variant="caption" tone="sosInk">{t('events.create.reasons.timePast')}</AppText>}
        {iosPicker && (
          <DateTimePicker value={new Date(draft.startsAt)} mode={iosPicker} minimumDate={new Date()} onChange={(e: DateTimePickerEvent, d?: Date) => {
            setIosPicker(null);
            if (!d) return;
            const n = new Date(draft.startsAt);
            if (iosPicker === 'date') n.setFullYear(d.getFullYear(), d.getMonth(), d.getDate());
            else n.setHours(d.getHours(), d.getMinutes(), 0, 0);
            set({ startsAt: n.toISOString() });
            void e;
          }} />
        )}
      </View>
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('events.create.coverLabel')}</AppText>
        <Cover preset={draft.coverPreset} path={draft.coverPath} height={120} />
        <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
          {COVER_PRESETS.map((p) => (
            <PressableX
              key={p}
              testID={`cover-${p}`}
              accessibilityRole="radio"
              accessibilityLabel={t(`events.covers.${p}`)}
              accessibilityState={{ selected: draft.coverPreset === p && !draft.coverPath }}
              onPress={() => set({ coverPreset: p, coverPath: null })}
              style={{ width: 64, height: 48, borderRadius: radius.sm, overflow: 'hidden', borderWidth: 2, borderColor: draft.coverPreset === p && !draft.coverPath ? c.brandInk : 'transparent' }}
            >
              <Cover preset={p} path={null} height={44} radius={6} />
            </PressableX>
          ))}
          <Chip testID="cover-upload" icon="add" label={uploading ? t('common.loading') : t('events.create.coverUpload')} onPress={() => void uploadPhoto()} />
        </View>
      </View>
    </WizardFrame>
  );
}
