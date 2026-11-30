/**
 * Consent before sharing (F4.4): who sees it, what is sent, when it stops, in plain words, before anything is sent.
 * "Not now" is as easy as "Share with group".
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Sheet } from '@/design/components';

export function ConsentSheet({ visible, rideTitle, checkedIn, busy, error, onShare, onClose }: {
  visible: boolean;
  rideTitle: string;
  checkedIn: number;
  busy: boolean;
  error: string | null;
  onShare: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { space } = useTheme();
  const line = (label: string, text: string) => (
    <View style={{ gap: space[1] }}>
      <AppText variant="label">{label}</AppText>
      <AppText variant="body" tone="text2">{text}</AppText>
    </View>
  );
  return (
    <Sheet testID="consent-sheet" visible={visible} title={t('convoy.consent.title')} onClose={onClose}>
      {line(t('convoy.consent.whoLabel'), t('convoy.consent.who', { title: rideTitle, n: checkedIn }))}
      {line(t('convoy.consent.whatLabel'), t('convoy.consent.what'))}
      {line(t('convoy.consent.stopLabel'), t('convoy.consent.stop'))}
      <AppText variant="body" tone="text2">{t('convoy.consent.notSaved')}</AppText>
      {error && <AppText variant="body" tone="sosInk" accessibilityLiveRegion="assertive" testID="consent-error">{error}</AppText>}
      <Button testID="consent-share" label={t('convoy.consent.share')} size="lg" fullWidth loading={busy} onPress={onShare} />
      <Button testID="consent-not-now" label={t('convoy.consent.notNow')} variant="secondary" size="lg" fullWidth onPress={onClose} />
    </Sheet>
  );
}
