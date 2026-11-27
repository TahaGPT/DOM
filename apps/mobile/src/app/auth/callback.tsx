/**
 * dom://auth/callback (F1.2): where Google/Apple send the rider back. The in-app browser session normally
 * consumes this link; if the OS opens it as a route instead, show progress and let the route guard move on.
 */
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText } from '@/design/components';

export default function AuthCallback() {
  const { t } = useTranslation();
  const { colors: c } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }} testID="auth-callback">
      <AppText variant="label" tone="text2" accessibilityLiveRegion="polite">
        {t('auth.callback')}
      </AppText>
    </View>
  );
}
