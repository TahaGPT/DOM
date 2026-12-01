/**
 * UndoBar (F2.3).
 *
 * Full-width, 72 dp minimum height bar shown for 5 s after sending a Regroup ping.
 * HCI: Error-tolerant design (Lecture 04) — easy to detect, cheap to reverse.
 */
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Icon } from '@/design/components';

export type UndoBarProps = {
  visible: boolean;
  label?: string;
  /** testID prefix, so two bars (regroup, quick message) can be told apart */
  idPrefix?: string;
  onUndo: () => void;
};

export function UndoBar({ visible, label, idPrefix = 'regroup', onUndo }: UndoBarProps) {
  const { t } = useTranslation('common');
  const { colors: c, space } = useTheme();

  if (!visible) return null;

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: c.brand,
          paddingHorizontal: space[4],
          gap: space[3],
        },
      ]}
      accessibilityRole="alert"
      testID={`${idPrefix}-undo-bar`}
    >
      <Icon name="convoy" size={22} color={c.onBrand} />
      <AppText variant="body" tone="onBrand" style={styles.flex} testID={`${idPrefix}-undo-label`}>
        {label ?? t('gestures.regroupSent')}
      </AppText>
      <Pressable
        onPress={onUndo}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={t('gestures.undo')}
        testID={`${idPrefix}-undo-button`}
        style={[
          styles.undoBtn,
          {
            backgroundColor: c.bg,
            paddingHorizontal: space[4],
            paddingVertical: space[2],
          },
        ]}
      >
        <AppText variant="label" tone="text1">
          {t('gestures.undo')}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 72,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 90,
  },
  flex: { flex: 1 },
  undoBtn: {
    borderRadius: 8,
    minHeight: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

