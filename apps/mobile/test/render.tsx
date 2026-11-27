/** Render helper: wraps a UI in the app's providers (theme + toasts + safe area) with i18n initialised. */
import type { ReactElement } from 'react';
import { render } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initI18n } from '@/lib/i18n';
import { ThemeProvider, type ThemePreference } from '@/design/theme';
import { ToastProvider } from '@/design/components';

initI18n('en');

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

export function renderUI(ui: ReactElement, { theme = 'dark' as ThemePreference } = {}) {
  return render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ThemeProvider initial={theme}>
        <ToastProvider>{ui}</ToastProvider>
      </ThemeProvider>
    </SafeAreaProvider>,
  );
}
