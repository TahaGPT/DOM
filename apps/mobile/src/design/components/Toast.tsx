/**
 * Toasts (F0.3): short, non-blocking feedback (S3 informative feedback) with an optional action — most importantly
 * UNDO (S6 easy reversal; F2.3 Regroup, F1.4 delete bike …). Every toast is announced to screen readers.
 * One toast at a time; a new one replaces the old. Undo toasts stay 5 s, others 3.5 s.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme';
import { AppText } from './AppText';
import { Icon } from './icons';

export type ToastTone = 'info' | 'success' | 'error';
export type ToastInput = {
  message: string;
  tone?: ToastTone;
  action?: { label: string; onPress: () => void };
  durationMs?: number;
};
type ToastState = ToastInput & { id: number };

export const TOAST_MS = 3500;
export const UNDO_TOAST_MS = 5000;

type ToastApi = {
  show: (t: ToastInput) => void;
  /** "Bike removed · Undo" — 5 s, Undo calls onUndo once */
  showUndo: (message: string, onUndo: () => void) => void;
  hide: () => void;
};

const ToastContext = createContext<ToastApi | null>(null);
export const useToast = (): ToastApi => {
  const v = useContext(ToastContext);
  if (!v) throw new Error('useToast() must be used inside <ToastProvider>');
  return v;
};
/** For components that can work without a provider (e.g. Button's disabled reason). */
export const useOptionalToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nextId = useRef(1);
  const { t } = useTranslation();

  const hide = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    setToast(null);
  }, []);

  const show = useCallback((input: ToastInput) => {
    if (timer.current) clearTimeout(timer.current);
    const next = { ...input, id: nextId.current++ };
    setToast(next);
    AccessibilityInfo.announceForAccessibility(input.action ? `${input.message}. ${input.action.label}` : input.message);
    timer.current = setTimeout(() => setToast(null), input.durationMs ?? (input.action ? UNDO_TOAST_MS : TOAST_MS));
  }, []);

  const showUndo = useCallback(
    (message: string, onUndo: () => void) => show({ message, tone: 'info', durationMs: UNDO_TOAST_MS, action: { label: t('common.undo'), onPress: onUndo } }),
    [show, t],
  );

  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);

  return (
    <ToastContext.Provider value={{ show, showUndo, hide }}>
      {children}
      {toast && <ToastView toast={toast} onDone={hide} />}
    </ToastContext.Provider>
  );
}

function ToastView({ toast, onDone }: { toast: ToastState; onDone: () => void }) {
  const { colors: c, radius, space, target, glass, motion } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReducedMotion();
  const durationMs = toast.durationMs ?? (toast.action ? UNDO_TOAST_MS : TOAST_MS);
  const enter = useSharedValue(reduce ? 1 : 0);
  const remain = useSharedValue(1);

  useEffect(() => {
    enter.value = reduce ? 1 : 0;
    remain.value = 1;
    if (!reduce) {
      enter.value = withTiming(1, { duration: motion.duration.fast, easing: Easing.out(Easing.cubic) });
      remain.value = withTiming(0, { duration: durationMs, easing: Easing.linear });
    }
  }, [toast.id, durationMs, reduce, motion.duration.fast, enter, remain]);

  const wrapStyle = useAnimatedStyle(() => ({
    opacity: enter.value,
    transform: [{ translateY: (1 - enter.value) * 14 }],
  }));
  const barStyle = useAnimatedStyle(() => ({
    transform: [{ scaleX: remain.value }],
  }));

  const icon = toast.tone === 'success' ? 'check' : toast.tone === 'error' ? 'alert' : 'info';
  const iconColor = toast.tone === 'success' ? c.okInk : toast.tone === 'error' ? c.sosInk : c.infoInk;
  const barColor = toast.action ? c.brandInk : iconColor;

  return (
    <Animated.View
      testID="toast"
      accessibilityLiveRegion="polite"
      style={[
        styles.wrap,
        {
          bottom: insets.bottom + space[4],
          left: space[4],
          right: space[4],
          backgroundColor: glass?.active ? glass.solid : c.surface3,
          borderRadius: radius.md,
          borderColor: c.borderStrong,
        },
        wrapStyle,
      ]}
    >
      <View style={styles.row}>
        <Icon name={icon} color={iconColor} size={20} />
        <AppText variant="label" style={styles.msg} numberOfLines={3}>
          {toast.message}
        </AppText>
        {toast.action && (
          <Pressable
            testID="toast-action"
            accessibilityRole="button"
            accessibilityLabel={toast.action.label}
            hitSlop={8}
            onPress={() => {
              toast.action?.onPress();
              onDone();
            }}
            style={{ minHeight: target.min, minWidth: target.min, justifyContent: 'center', paddingHorizontal: space[3] }}
          >
            <AppText variant="label" tone="brandInk">
              {toast.action.label}
            </AppText>
          </Pressable>
        )}
      </View>
      {!reduce && (
        <View accessible={false} style={[styles.barTrack, { backgroundColor: c.border }]}>
          <Animated.View style={[styles.barFill, { backgroundColor: barColor }, barStyle]} />
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', borderWidth: 1, minHeight: 56, zIndex: 50, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16 },
  msg: { flex: 1, paddingVertical: 12 },
  barTrack: { height: 3, alignSelf: 'stretch', overflow: 'hidden' },
  barFill: { height: 3, width: '100%' },
});
