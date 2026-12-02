/**
 * SmsPreview (F1.5, shared with F3.2): expandable preview of the exact SMS emergency contacts receive.
 * HCI: match the real world & transparency (N2). Emergency number always comes from emergencyNumber().
 */
import { useState } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { emergencyNumber } from '@/lib/env';
import { useTheme } from '@/design/theme';
import { AppText, Card, Icon, PressableX } from '@/design/components';

export type SmsPreviewProps = {
  riderName?: string;
  testID?: string;
};

export function SmsPreview({ riderName, testID = 'sms-preview' }: SmsPreviewProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const [expanded, setExpanded] = useState(false);

  // emergencyNumber() returns an object; its `.number` is null in test builds without a test number.
  const em = emergencyNumber();
  const number = em.number ?? (em.isTest ? 'TEST' : t('contacts.smsPreview.localEmergency'));
  const name = riderName?.trim() || t('contacts.smsPreview.defaultName');
  const message = t('contacts.smsPreview.sample', { name, number });

  return (
    <Card testID={testID}>
      <PressableX
        testID={`${testID}-toggle`}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={t('contacts.smsPreview.title')}
        onPress={() => setExpanded((v) => !v)}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space[2] }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2], flex: 1 }}>
          <Icon name="info" size={18} color={c.infoInk} />
          <AppText variant="label">{t('contacts.smsPreview.title')}</AppText>
        </View>
        <Icon name="chevron" size={18} color={c.text3} />
      </PressableX>
      {expanded ? (
        <View
          testID={`${testID}-body`}
          style={{
            marginTop: space[3],
            padding: space[3],
            borderRadius: 8,
            backgroundColor: c.surface2,
          }}
        >
          <AppText variant="caption" tone="text2">
            {message}
          </AppText>
        </View>
      ) : null}
    </Card>
  );
}

