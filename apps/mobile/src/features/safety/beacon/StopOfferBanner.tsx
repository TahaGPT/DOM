/**
 * StopOfferBanner (F3.7):
 *   "Stopped on a fast road? [Make me visible] [Not now]"
 *   - Offered, never automatic (user control N3).
 *   - Spoken once when shown.
 */
import { useEffect, useRef } from 'react';
import { View } from 'react-native';
import * as Speech from 'expo-speech';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { AppText, Button, Card, Icon } from '@/design/components';
import { useTheme } from '@/design/theme';

export type StopOfferBannerProps = {
  visible: boolean;
  onDismiss: () => void;
};

export function StopOfferBanner({ visible, onDismiss }: StopOfferBannerProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const spokenRef = useRef(false);

  useEffect(() => {
    if (visible && !spokenRef.current) {
      spokenRef.current = true;
      try {
        Speech.speak(t('beacon.offerSpoken'));
      } catch {
        // TTS unavailable in test / web
      }
    }
    if (!visible) {
      spokenRef.current = false;
    }
  }, [visible, t]);

  if (!visible) return null;

  return (
    <Card variant="glow" testID="stop-offer-banner">
      <View style={{ gap: space[3] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Icon name="alert" size={20} color={c.cautionInk} />
          <AppText variant="label" style={{ flex: 1 }}>
            {t('beacon.offerTitle')}
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: space[2] }}>
          <Button
            testID="stop-offer-accept"
            label={t('beacon.makeMeVisible')}
            variant="primary"
            onPress={() => {
              onDismiss();
              router.push('/sos/beacon' as never);
            }}
          />
          <Button
            testID="stop-offer-dismiss"
            label={t('beacon.notNow')}
            variant="ghost"
            onPress={onDismiss}
          />
        </View>
      </View>
    </Card>
  );
}

