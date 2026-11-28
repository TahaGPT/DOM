/**
 * ButtonTwins (F2.3).
 *
 * HCI: "Critical functionality must not rely only on a gesture" (Week 3 L2) · Accessibility.
 * Renders accessible button alternatives for every RideMode gesture when
 * "Show action buttons" is enabled in Settings or when a screen reader is active.
 */
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { Button } from '@/design/components';
import type { GestureContext } from './actions';

export type ButtonTwinsProps = {
  visible: boolean;
  ctx: GestureContext;
  leftHandedMirror?: boolean;
};

export function ButtonTwins({ visible, ctx, leftHandedMirror = false }: ButtonTwinsProps) {
  const { t } = useTranslation('common');
  const { space } = useTheme();

  if (!visible) return null;

  const panelButtons = leftHandedMirror
    ? [
        { id: 'panel-next', label: t('gestures.actions.panelNext'), onPress: () => ctx.switchPanel(1) },
        { id: 'panel-prev', label: t('gestures.actions.panelPrev'), onPress: () => ctx.switchPanel(-1) },
      ]
    : [
        { id: 'panel-prev', label: t('gestures.actions.panelPrev'), onPress: () => ctx.switchPanel(-1) },
        { id: 'panel-next', label: t('gestures.actions.panelNext'), onPress: () => ctx.switchPanel(1) },
      ];

  return (
    <View style={[styles.row, { gap: space[2], paddingHorizontal: space[4] }]} testID="gesture-button-twins">
      <Button
        label={t('gestures.actions.speakStatus')}
        variant="secondary"
        size="md"
        onPress={ctx.speakStatus}
        testID="twin-speak-status"
      />
      <Button
        label={t('gestures.actions.quickFind')}
        variant="secondary"
        size="md"
        onPress={ctx.triggerQuickFind}
        testID="twin-quick-find"
      />
      <Button
        label={t('gestures.actions.regroup')}
        variant="secondary"
        size="md"
        onPress={ctx.triggerRegroup}
        testID="twin-regroup"
      />
      {panelButtons.map((b) => (
        <Button
          key={b.id}
          label={b.label}
          variant="ghost"
          size="md"
          onPress={b.onPress}
          testID={`twin-${b.id}`}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
  },
});

