/** Home card (F7.7): after arriving, one WhatsApp button per person with "I reached … safely" ready to send. */
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card } from '@/design/components';
import { usePendingTell } from './arrivalNotice';
import { SendToPeople } from './SendToPeople';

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
      <SendToPeople recipients={pending.recipients} message={pending.message} testIDPrefix="tell" />
      <Button testID="tell-family-dismiss" label={t('family.tellDismiss')} variant="ghost" size="md" onPress={() => usePendingTell.getState().clear()} />
    </Card>
  );
}
