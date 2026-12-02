/** Home card (F7.7): shown only when the "reached safely" text could not be sent by the server. One tap opens the rider's messages app. */
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card } from '@/design/components';
import { usePendingTell } from './arrivalNotice';
import { sendFromMyPhone } from './share';

export function TellFamilyCard() {
  const { t } = useTranslation();
  const { space } = useTheme();
  const pending = usePendingTell((s) => s.pending);
  if (!pending) return null;
  const names = pending.recipients.map((r) => r.name).join(', ');
  return (
    <Card variant="glow" testID="tell-family-card" style={{ gap: space[2] }}>
      <AppText variant="label">{t('family.tellTitle', { names })}</AppText>
      <AppText variant="caption" tone="text2">{t('family.tellBody')}</AppText>
      <Button testID="tell-family-send" label={t('family.tellSend')} icon="phone" onPress={async () => { const r = await sendFromMyPhone(pending.recipients, pending.message); if (r !== 'failed') usePendingTell.getState().clear(); }} />
      <Button testID="tell-family-dismiss" label={t('family.tellDismiss')} variant="ghost" size="md" onPress={() => usePendingTell.getState().clear()} />
    </Card>
  );
}
