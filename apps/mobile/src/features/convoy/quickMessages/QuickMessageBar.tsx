/**
 * "Message the group" (F4.6), in the convoy panel. Chips and free text exist only below 5 km/h; while moving the
 * rider is pointed to the voice command instead (divided attention, Week 3). Same eight phrases in the same order.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Chip, SegmentedControl, TextField, blockedBy } from '@/design/components';
import { MAX_TEXT, MAX_TYPING_KMH, PHRASES, type PhraseId, type QuickTarget } from './phrases';

export function QuickMessageBar({ speedKmh, onSend, canSend = true }: { speedKmh: number | null; onSend: (m: { phrase?: PhraseId; text?: string; to: QuickTarget }) => void; canSend?: boolean }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const [to, setTo] = useState<QuickTarget>('all');
  const [text, setText] = useState('');
  // unknown speed counts as moving: the safe side
  const stopped = speedKmh !== null && speedKmh >= 0 && speedKmh < MAX_TYPING_KMH;

  if (!stopped) {
    return (
      <View testID="quick-hint" accessibilityLiveRegion="polite" style={{ gap: space[1] }}>
        <Chip label={t('convoy.quick.hintMoving')} onPress={() => {}} />
      </View>
    );
  }
  return (
    <View testID="quick-bar" style={{ gap: space[2] }}>
      <AppText variant="label" tone="text2" accessibilityRole="header">{t('convoy.quick.title')}</AppText>
      <SegmentedControl<QuickTarget>
        testID="quick-to"
        accessibilityLabel={t('convoy.quick.toLabel')}
        value={to}
        onChange={setTo}
        options={[
          { value: 'all', label: t('convoy.quick.to.all') },
          { value: 'lead', label: t('convoy.quick.to.lead') },
        ]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
        {PHRASES.map((p) => (
          <Chip key={p.id} testID={`quick-${p.id}`} label={t(`convoy.quick.phrases.${p.id}`)} icon={p.icon} onPress={() => onSend({ phrase: p.id, to })} />
        ))}
      </View>
      <TextField testID="quick-text" label={t('convoy.quick.textLabel')} value={text} onChangeText={setText} maxLength={MAX_TEXT} />
      <View style={{ flexDirection: 'row' }}>
        <Button
          testID="quick-send-text"
          label={t('convoy.quick.send')}
          variant="secondary"
          onPress={() => {
            onSend({ text, to });
            setText('');
          }}
          {...blockedBy(!canSend ? t('convoy.quick.notConnected') : !text.trim() ? t('convoy.quick.writeFirst') : null)}
        />
      </View>
    </View>
  );
}
