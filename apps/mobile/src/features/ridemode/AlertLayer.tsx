/**
 * AlertLayer (F2.2).
 *
 * Priority queue: crash > sos > gap > hazard > info.
 * Full-width banner at top; crash takes the full screen, others ≤ 25 % height.
 * Auto-dismiss at TTL (default 8 s). Spoken via AccessibilityInfo.announceForAccessibility.
 *
 * API: showAlert({ level, text, speak, haptic, ttl })
 * Usage: wrap the HUD root with <AlertProvider>; call useAlertLayer().showAlert(...) anywhere.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown, SlideOutUp } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { colors as tokenColors } from '@dom/tokens';
import { useTheme } from '@/design/theme';
import { AppText, Icon } from '@/design/components';
import { haptic } from '@/design/haptics';
import { subscribeCaptions } from '@/features/voice/tts';

export type AlertLevel = 'crash' | 'sos' | 'gap' | 'hazard' | 'info';

const LEVEL_PRIORITY: Record<AlertLevel, number> = {
  crash: 5,
  sos: 4,
  gap: 3,
  hazard: 2,
  info: 1,
};

export type AlertInput = {
  id?: string;
  level: AlertLevel;
  text: string;
  speak?: boolean;
  haptic?: boolean;
  ttl?: number; // ms, default 8000
};

type ActiveAlert = Required<AlertInput> & { expiresAt: number };

type AlertContextValue = {
  showAlert: (input: AlertInput) => string;
  dismissAlert: (id: string) => void;
};

const AlertContext = createContext<AlertContextValue | null>(null);

let idCounter = 0;
function nextId() { return `alert-${++idCounter}`; }

export function AlertProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<ActiveAlert[]>([]);
  const timers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());

  const dismissAlert = useCallback((id: string) => {
    const t = timers.current.get(id);
    if (t) { clearTimeout(t); timers.current.delete(id); }
    setQueue((q) => q.filter((a) => a.id !== id));
  }, []);

  const showAlert = useCallback((input: AlertInput): string => {
    const id = input.id ?? nextId();
    const ttl = input.ttl ?? 8000;
    const alert: ActiveAlert = {
      id,
      level: input.level,
      text: input.text,
      speak: input.speak ?? true,
      haptic: input.haptic ?? true,
      ttl,
      expiresAt: Date.now() + ttl,
    };

    if (input.speak) {
      AccessibilityInfo.announceForAccessibility(input.text);
    }
    if (input.haptic) {
      if (input.level === 'crash') haptic.heavy();
      else haptic.medium();
    }

    setQueue((q) => {
      // Insert and sort by priority descending, then by time ascending
      const next = [...q.filter((a) => a.id !== id), alert];
      return next.sort((a, b) => LEVEL_PRIORITY[b.level] - LEVEL_PRIORITY[a.level] || a.expiresAt - b.expiresAt);
    });

    // Auto-dismiss
    const existing = timers.current.get(id);
    if (existing) clearTimeout(existing);
    timers.current.set(id, setTimeout(() => dismissAlert(id), ttl));

    return id;
  }, [dismissAlert]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // Multimodal redundancy (F2.4): mirror every spoken TTS message as an info caption when no higher alert is active
  useEffect(() => {
    return subscribeCaptions(({ text, priority }) => {
      const level: AlertLevel = priority === 'critical' ? 'sos' : 'info';
      showAlert({ level, text, speak: false, haptic: false, ttl: 4000 });
    });
  }, [showAlert]);

  return (
    <AlertContext.Provider value={{ showAlert, dismissAlert }}>
      {children}
      <AlertBanner queue={queue} onDismiss={dismissAlert} />
    </AlertContext.Provider>
  );
}

export function useAlertLayer() {
  const ctx = useContext(AlertContext);
  if (!ctx) throw new Error('useAlertLayer must be used inside <AlertProvider>');
  return ctx;
}

function alertBg(level: AlertLevel, isDark: boolean): string {
  const t = isDark ? tokenColors.dark : tokenColors.sun;
  switch (level) {
    case 'crash': return t.sos;
    case 'sos':   return t.sos;
    case 'gap':   return t.caution;
    case 'hazard': return t.caution;
    case 'info':  return t.info;
  }
}

function alertFg(level: AlertLevel, isDark: boolean): string {
  const t = isDark ? tokenColors.dark : tokenColors.sun;
  switch (level) {
    case 'crash': return t.onSos;
    case 'sos':   return t.onSos;
    case 'gap':   return t.onCaution;
    case 'hazard': return t.onCaution;
    case 'info':  return t.onInfo;
  }
}

function alertIcon(level: AlertLevel) {
  switch (level) {
    case 'crash': return 'error' as const;
    case 'sos':   return 'error' as const;
    case 'gap':   return 'alert' as const;
    case 'hazard': return 'alert' as const;
    case 'info':  return 'info' as const;
  }
}

function AlertBanner({ queue, onDismiss }: { queue: ActiveAlert[]; onDismiss: (id: string) => void }) {
  const { t } = useTranslation('common');
  const { name: themeName } = useTheme();
  const isDark = themeName === 'dark';

  if (queue.length === 0) return null;

  const top = queue[0]!;
  const isCrash = top.level === 'crash';
  const bg = alertBg(top.level, isDark);
  const fg = alertFg(top.level, isDark);

  return (
    <Animated.View
      entering={SlideInDown?.duration(200)}
      exiting={SlideOutUp?.duration(200)}
      style={[
        styles.banner,
        { backgroundColor: bg, maxHeight: isCrash ? undefined : '25%' },
      ]}
      accessibilityRole="alert"
      testID="alert-banner"
    >
      <View style={[styles.bannerContent, { padding: isCrash ? 32 : 16, gap: 8 }]}>
        <Icon name={alertIcon(top.level)} size={isCrash ? 48 : 20} color={fg} />
        <AppText
          variant={isCrash ? 'h1' : 'body'}
          style={{ color: fg, flex: 1 }}
          testID="alert-text"
        >
          {top.text}
        </AppText>
        <Pressable
          onPress={() => onDismiss(top.id)}
          hitSlop={12}
          accessibilityLabel={t('ridemode.alertDismiss')}
          testID="alert-dismiss"
        >
          <AppText variant="caption" style={{ color: fg }}>✕</AppText>
        </Pressable>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
  },
  bannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});

