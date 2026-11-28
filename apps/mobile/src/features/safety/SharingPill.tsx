/**
 * Persistent sharing-state indicator pill (F3.5, serves R4):
 * Always shows who can see live location + a Stop action.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { AppText, Icon } from '@/design/components';
import { useTheme } from '@/design/theme';

export type SharingPillProps = {
  contactCount: number;
  hasGroup: boolean;
  onStop: () => void;
};

export function SharingPill({ contactCount, hasGroup, onStop }: SharingPillProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();

  const label = hasGroup
    ? t('sos.live.sharingGroupAndContacts', { count: contactCount })
    : t('sos.live.sharingContacts', { count: contactCount });

  return (
    <View
      testID="sharing-indicator-pill"
      style={[
        styles.pill,
        { backgroundColor: c.surface2, borderColor: c.ok, gap: space[2] },
      ]}
    >
      <Icon name="live" size={16} color={c.okInk} />
      <AppText variant="caption" style={{ flex: 1, color: c.text1 }}>
        {label}
      </AppText>
      <Pressable
        testID="sharing-pill-stop"
        accessibilityRole="button"
        accessibilityLabel={t('sos.live.stop')}
        onPress={onStop}
        style={[styles.stopBtn, { backgroundColor: c.sos }]}
      >
        <AppText variant="label" style={{ color: c.bg }}>
          {t('sos.live.stop')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  stopBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
});

