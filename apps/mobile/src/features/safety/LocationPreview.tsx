/**
 * Location preview card shown before any non-emergency share (F3.3).
 * Shows GPS accuracy when fresh, or last-known location age when stale/unavailable.
 */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { GpsFix } from '@dom/engine/ride';
import { AppText, Card, Icon } from '@/design/components';
import { useTheme } from '@/design/theme';
import { formatLocationPreview } from './nonEmergency';

export type LocationPreviewProps = {
  fix: GpsFix | null;
  nowMs?: number;
};

export function LocationPreview({ fix, nowMs }: LocationPreviewProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [mountNow] = useState(() => nowMs ?? Date.now());
  const info = formatLocationPreview(fix, nowMs ?? mountNow);

  return (
    <Card testID="location-preview-card">
      <View style={{ gap: space[2] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
          <Icon name="location" size={20} color={info.available ? c.okInk : c.cautionInk} />
          <AppText variant="h2">{t('sos.help.previewTitle')}</AppText>
        </View>

        {info.available && info.lat !== null && info.lng !== null ? (
          <View style={{ gap: 2 }}>
            <AppText variant="body" testID="location-preview-coords">
              {`${info.lat.toFixed(5)}, ${info.lng.toFixed(5)}`}
            </AppText>
            {info.accuracyM !== null ? (
              <AppText variant="caption" tone="text2" testID="location-preview-accuracy">
                {t('sos.help.accuracy', { meters: info.accuracyM })}
              </AppText>
            ) : null}
          </View>
        ) : info.hasAnyFix && info.lat !== null && info.lng !== null ? (
          <View style={{ gap: 2 }}>
            <AppText variant="body" tone="text2" testID="location-preview-stale">
              {t('sos.help.staleLocation', { minutes: info.staleMinutes })}
            </AppText>
            <AppText variant="caption" tone="text3">
              {`${info.lat.toFixed(5)}, ${info.lng.toFixed(5)}`}
            </AppText>
          </View>
        ) : (
          <AppText variant="body" tone="text2" testID="location-preview-unavailable">
            {t('sos.help.noLocation')}
          </AppText>
        )}
      </View>
    </Card>
  );
}

