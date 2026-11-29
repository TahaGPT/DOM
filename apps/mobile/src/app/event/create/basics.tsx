/**
 * F4.1 Step 1 — Basics:
 *   Title, Date & time (smart default: next Saturday 07:00), Cover preset or upload.
 */
import { useState } from 'react';
import { ScrollView, TouchableOpacity, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import * as ImagePicker from 'expo-image-picker';
import { AppText, Button, Card, SectionHeader, TextField } from '@/design/components';
import { useTheme } from '@/design/theme';
import { Header } from '@/features/shell/Header';
import {
  useEventCreateStore,
  validateBasics,
  type CoverPreset,
} from '@/features/events/createStore';
import { saveServerDraft } from '@/features/events/api';

const PRESETS: CoverPreset[] = ['sunset', 'midnight', 'canyon', 'city'];

export default function EventCreateBasicsScreen() {
  const { t } = useTranslation();
  const { colors: c, space, radius } = useTheme();
  const draft = useEventCreateStore((s) => s.draft);
  const patchDraft = useEventCreateStore((s) => s.patchDraft);

  const [dateInput, setDateInput] = useState(() => draft.startsAtIso.slice(0, 10));
  const [timeInput, setTimeInput] = useState(() => {
    const d = new Date(draft.startsAtIso);
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
  });

  const applyDateTime = (nextDate: string, nextTime: string) => {
    setDateInput(nextDate);
    setTimeInput(nextTime);
    const parsed = new Date(`${nextDate}T${nextTime}:00`);
    if (!Number.isNaN(parsed.getTime())) {
      patchDraft({ startsAtIso: parsed.toISOString() });
    }
  };

  const pickCoverImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [16, 9],
      quality: 0.8,
    });
    if (!res.canceled && res.assets[0]?.uri) {
      patchDraft({ coverLocalUri: res.assets[0].uri });
    }
  };

  const validation = validateBasics(draft);

  const handleNext = async () => {
    if (!validation.ok) return;
    try {
      const saved = await saveServerDraft(draft);
      patchDraft({ serverId: saved.id, shareCode: saved.shareCode });
    } catch {
      // Offline-first: local kv draft is already saved
    }
    router.push('/event/create/route');
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} edges={['top']} testID="event-create-basics">
      <Header title={t('events.step1Title')} showBack />
      <ScrollView contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}>
        <Card>
          <View style={{ gap: space[3] }}>
            <TextField
              testID="event-title-input"
              label={t('events.titleLabel')}
              placeholder={t('events.titlePlaceholder')}
              helper={t('events.titleHelper')}
              value={draft.title}
              onChangeText={(title) => patchDraft({ title })}
              maxLength={120}
            />

            <View style={{ flexDirection: 'row', gap: space[3] }}>
              <View style={{ flex: 1 }}>
                <TextField
                  testID="event-date-input"
                  label={t('events.dateLabel')}
                  placeholder="YYYY-MM-DD"
                  value={dateInput}
                  onChangeText={(d) => applyDateTime(d, timeInput)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <TextField
                  testID="event-time-input"
                  label={t('events.timeLabel')}
                  placeholder="07:00"
                  value={timeInput}
                  onChangeText={(tm) => applyDateTime(dateInput, tm)}
                />
              </View>
            </View>
          </View>
        </Card>

        <SectionHeader title={t('events.coverSection')} />
        <Card>
          <View style={{ gap: space[3] }}>
            <View style={{ flexDirection: 'row', gap: space[2], flexWrap: 'wrap' }}>
              {PRESETS.map((preset) => {
                const selected = draft.coverPreset === preset && !draft.coverLocalUri;
                return (
                  <TouchableOpacity
                    key={preset}
                    testID={`event-cover-${preset}`}
                    onPress={() => patchDraft({ coverPreset: preset, coverLocalUri: null })}
                    style={{
                      paddingVertical: space[2],
                      paddingHorizontal: space[3],
                      borderRadius: radius.md,
                      backgroundColor: selected ? c.brand : c.surface2,
                      borderWidth: 1,
                      borderColor: selected ? c.brand : c.border,
                    }}
                  >
                    <AppText variant="label" tone={selected ? 'onBrand' : 'text1'}>
                      {t(`events.cover.${preset}`)}
                    </AppText>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Button
              testID="event-cover-upload"
              label={draft.coverLocalUri ? t('events.coverPicked') : t('events.coverUpload')}
              variant="secondary"
              fullWidth
              onPress={pickCoverImage}
            />
          </View>
        </Card>

        {validation.ok ? (
          <Button
            testID="event-basics-next"
            label={t('events.nextRoute')}
            variant="primary"
            fullWidth
            onPress={handleNext}
          />
        ) : (
          <View style={{ gap: space[2] }}>
            <Button
              testID="event-basics-next"
              label={t('events.nextRoute')}
              variant="primary"
              fullWidth
              disabled
              disabledReason={t(validation.reasons[0] ?? 'events.completeBasics')}
              onPress={() => {}}
            />
            <AppText variant="caption" tone="text3">
              {validation.reasons.map((reason) => t(reason)).join(' · ')}
            </AppText>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
