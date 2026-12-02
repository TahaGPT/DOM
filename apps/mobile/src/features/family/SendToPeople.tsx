/**
 * "Send on WhatsApp" (F7.7): one button per person (opens their chat with the message ready) and one for a group or any app.
 * WhatsApp only lets a person's own phone send, so DOM prepares the message and the rider presses send. A ticked button means
 * WhatsApp was opened for that person, not that the message was sent (DOM cannot know), and the label says exactly that.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Button } from '@/design/components';
import { openWhatsApp, shareText } from './share';
import type { Recipient } from './types';

export function SendToPeople({ recipients, message, onAllOpened, testIDPrefix = 'wa' }: { recipients: Recipient[]; message: string; onAllOpened?: () => void; testIDPrefix?: string }) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const [opened, setOpened] = useState<Set<number>>(new Set());

  async function open(i: number) {
    const ok = await openWhatsApp(recipients[i]!, message);
    if (!ok) return;
    const next = new Set(opened).add(i);
    setOpened(next);
    if (next.size === recipients.length) onAllOpened?.();
  }

  return (
    <View style={{ gap: space[2] }}>
      {recipients.map((r, i) => (
        <Button
          key={`${r.phone}-${i}`}
          testID={`${testIDPrefix}-${i}`}
          label={opened.has(i) ? t('family.waOpened', { name: r.name }) : t('family.waSend', { name: r.name })}
          icon={opened.has(i) ? 'check' : 'phone'}
          variant={opened.has(i) ? 'secondary' : 'primary'}
          size="md"
          fullWidth
          onPress={() => open(i)}
        />
      ))}
      <Button testID={`${testIDPrefix}-share`} label={t('family.shareElsewhere')} icon="add" variant="ghost" size="md" fullWidth onPress={() => void shareText(message)} />
    </View>
  );
}
