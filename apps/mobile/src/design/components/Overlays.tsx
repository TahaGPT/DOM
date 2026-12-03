/**
 * Overlays (F0.3): Sheet (bottom sheet) and Dialog.
 * - dimmed scrim → the active layer reads as the figure (Gestalt figure–ground)
 * - always a visible Close / Cancel — never drag-only (gesture alternatives, Week 3)
 * - Escape / Android back closes (onRequestClose); the modal is announced as a view
 * - Dialog action labels must name the EFFECT ("Discard ride"), never "OK"/"Yes" (Nielsen deck, N4)
 */
import { useEffect, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Button, IconButton } from './Button';

export type SheetProps = { visible: boolean; title: string; onClose: () => void; children: ReactNode; testID?: string };

export function Sheet({ visible, title, onClose, children, testID }: SheetProps) {
  const { colors: c, radius, space, glass } = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable accessibilityLabel={t('common.close')} accessibilityRole="button" style={[StyleSheet.absoluteFill, { backgroundColor: c.scrim }]} onPress={onClose} />
      <View
        testID={testID}
        accessibilityViewIsModal
        style={[
          styles.sheet,
          {
            backgroundColor: glass?.active ? glass.solid : c.surface2,
            borderColor: c.borderStrong,
            borderWidth: 1,
            borderBottomWidth: 0,
            borderTopColor: glass?.active ? glass.highlight : c.borderStrong,
            borderTopLeftRadius: radius.lg,
            borderTopRightRadius: radius.lg,
            paddingBottom: insets.bottom + space[4],
          },
        ]}
      >
        <View style={[styles.handle, { backgroundColor: c.borderStrong }]} accessible={false} />
        <View style={[styles.header, { paddingHorizontal: space[4], paddingBottom: space[2] }]}>
          <AppText variant="h2" accessibilityRole="header" style={styles.flex}>
            {title}
          </AppText>
          <IconButton icon="close" accessibilityLabel={t('common.close')} onPress={onClose} testID={testID ? `${testID}-close` : undefined} />
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space[4], gap: space[3] }}>{children}</ScrollView>
      </View>
    </Modal>
  );
}

const GENERIC_LABELS = /^(ok|okay|yes|no|confirm|cancel)$/i;

export type DialogProps = {
  visible: boolean;
  title: string;
  body?: string;
  /** names the effect, e.g. "Discard ride" */
  confirmLabel: string;
  /** names the safe choice, e.g. "Keep ride" */
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  destructive?: boolean;
  testID?: string;
  /** optional extra content under the body, e.g. a reason field */
  children?: ReactNode;
};

export function Dialog({ visible, title, body, confirmLabel, cancelLabel, onConfirm, onCancel, destructive, testID, children }: DialogProps) {
  const { colors: c, radius, space, glass, motion } = useTheme();
  const reduce = useReducedMotion();
  const enter = useSharedValue(visible ? 1 : 0);

  useEffect(() => {
    if (!visible) {
      enter.value = 0;
      return;
    }
    if (reduce) {
      enter.value = 1;
    } else {
      enter.value = 0;
      enter.value = withSpring(1, motion.spring);
    }
  }, [visible, reduce, motion.spring, enter]);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ scale: 0.94 + enter.value * 0.06 }],
  }));

  if (__DEV__ && GENERIC_LABELS.test(confirmLabel.trim())) {
    console.warn(`[Dialog] "${confirmLabel}" is generic — name the effect (e.g. "Discard ride").`);
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel} statusBarTranslucent>
      <View style={[styles.center, { backgroundColor: c.scrim, padding: space[6] }]}>
        <Animated.View
          testID={testID}
          accessibilityViewIsModal
          accessibilityRole="alert"
          style={[
            styles.dialog,
            {
              backgroundColor: glass?.active ? glass.solid : c.surface2,
              borderWidth: 1,
              borderColor: c.borderStrong,
              borderTopColor: glass?.active ? glass.highlight : c.borderStrong,
              borderRadius: radius.lg,
              padding: space[6],
              gap: space[3],
            },
            cardAnim,
          ]}
        >
          <AppText variant="h2" accessibilityRole="header">
            {title}
          </AppText>
          {body ? (
            <AppText variant="body" tone="text2">
              {body}
            </AppText>
          ) : null}
          {children}
          {/* destructive action on the right, safe action first and closest to the thumb's natural target */}
          <View style={[styles.actions, { gap: space[3], marginTop: space[2] }]}>
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} testID={testID ? `${testID}-cancel` : undefined} />
            <Button label={confirmLabel} variant={destructive ? 'danger' : 'primary'} onPress={onConfirm} testID={testID ? `${testID}-confirm` : undefined} />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '85%', paddingTop: 8 },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 4 },
  header: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dialog: { width: '100%', maxWidth: 420 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', flexWrap: 'wrap' },
});
