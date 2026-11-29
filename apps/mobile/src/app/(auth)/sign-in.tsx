/** Sign in (F1.2): phone first (most familiar in Pakistan), then Google, and Apple on iOS (App Store rule). */
import { useState } from 'react';
import { Image, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useIsOnline } from '@/lib/netinfo';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, StatusPill, ThemeToggle, type IconName } from '@/design/components';
import { canAttemptAuth, classifyAuthError, signInWithProvider, type OAuthProvider } from '@/features/auth/authApi';
import { useSession } from '@/features/auth/session';
import { errorText } from '@/features/auth/ui';

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');
const wordmarkDark = require('../../../../../assets/brand/wordmark-white.png');
const wordmarkLight = require('../../../../../assets/brand/wordmark-black.png');

const SIGN_IN_HIGHLIGHTS: readonly { labelKey: string; icon: IconName }[] = [
  { labelKey: 'tabs.ride', icon: 'bike' },
  { labelKey: 'tabs.rides', icon: 'convoy' },
  { labelKey: 'sos.label', icon: 'safe' },
];

export default function SignIn() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const online = useIsOnline();
  const configured = useSession((s) => s.configured);
  const [busy, setBusy] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blocked = !configured ? t('auth.signIn.notConfigured') : !canAttemptAuth(online) ? t('auth.errors.offline') : null;

  async function social(p: OAuthProvider) {
    setError(null);
    setBusy(p);
    try {
      await signInWithProvider(p);
    } catch (e) {
      setError(errorText(t, classifyAuthError(e)));
    } finally {
      setBusy(null);
    }
  }

  const disabled = !configured ? ({ disabled: true, disabledReason: t('auth.signIn.notConfigured') } as const) : {};
  const providerDisabled = !configured
    ? disabled
    : !online
      ? ({ disabled: true, disabledReason: t('auth.errors.offline') } as const)
      : {};

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="sign-in-screen">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[4], gap: space[4] }}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Image
            source={name === 'sun' ? wordmarkLight : wordmarkDark}
            accessibilityIgnoresInvertColors
            accessible={false}
            resizeMode="contain"
            style={{ width: 92, height: 24 }}
          />
        </View>

        <Card variant="glow" testID="sign-in-hero">
          <View style={{ gap: space[4] }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <ThemeToggle />
              <AppText variant="caption" tone="brandInk">
                {t('app.name')}
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[3] }}>
              <View
                accessible={false}
                style={{
                  width: 104,
                  height: 104,
                  borderRadius: 52,
                  borderWidth: 1,
                  borderColor: c.borderStrong,
                  backgroundColor: c.surface2,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    width: 88,
                    height: 88,
                    borderRadius: 44,
                    borderWidth: 1,
                    borderColor: c.brandInk,
                    opacity: 0.65,
                  }}
                />
                <Image
                  source={name === 'sun' ? emblemLight : emblemDark}
                  accessibilityIgnoresInvertColors
                  accessible={false}
                  style={{ width: 78, height: 78 }}
                />
                <View
                  accessible={false}
                  style={{
                    position: 'absolute',
                    top: 14,
                    right: 15,
                    width: 9,
                    height: 9,
                    borderRadius: 5,
                    backgroundColor: c.brand,
                  }}
                />
              </View>
              <View style={{ flex: 1, gap: space[2] }}>
                <AppText variant="h1" accessibilityRole="header">
                  {t('auth.signIn.title')}
                </AppText>
              </View>
            </View>
            <AppText variant="body" tone="text2">
              {t('auth.signIn.body')}
            </AppText>
            <View style={{ flexDirection: 'row', gap: space[2] }}>
              {SIGN_IN_HIGHLIGHTS.map((highlight) => (
                <View
                  key={highlight.labelKey}
                  style={{
                    flex: 1,
                    minHeight: 72,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: space[1],
                    paddingHorizontal: space[1],
                    paddingVertical: space[2],
                    borderRadius: space[3],
                    borderWidth: 1,
                    borderColor: c.border,
                    backgroundColor: c.surface2,
                  }}
                >
                  <Icon name={highlight.icon} size={20} color={c.brandInk} />
                  <AppText variant="caption" align="center" numberOfLines={2}>
                    {t(highlight.labelKey)}
                  </AppText>
                </View>
              ))}
            </View>
          </View>
        </Card>

        <View
          style={{
            gap: space[3],
            padding: space[4],
            borderRadius: space[5],
            borderWidth: 1,
            borderColor: c.border,
            backgroundColor: c.surface,
          }}
        >
          {blocked ? <StatusPill testID="sign-in-blocked" tone="caution" icon={configured ? 'offline' : 'alert'} label={blocked} /> : null}
          {error ? (
            <AppText variant="caption" tone="text1" accessibilityRole="alert" testID="sign-in-error">
              {error}
            </AppText>
          ) : null}
          <Button testID="continue-phone" label={t('auth.signIn.phone')} size="lg" fullWidth onPress={() => router.push('/phone')} {...disabled} />
          <Button
            testID="continue-google"
            label={t('auth.signIn.google')}
            variant="secondary"
            size="lg"
            fullWidth
            loading={busy === 'google'}
            onPress={() => void social('google')}
            {...providerDisabled}
          />
          {Platform.OS === 'ios' ? (
            <Button
              testID="continue-apple"
              label={t('auth.signIn.apple')}
              variant="secondary"
              size="lg"
              fullWidth
              loading={busy === 'apple'}
              onPress={() => void social('apple')}
              {...providerDisabled}
            />
          ) : null}
          <AppText variant="caption" tone="text3" align="center">
            {t('auth.signIn.terms')}
          </AppText>
        </View>

        {APP_ENV !== 'prod' ? (
          <View style={{ alignItems: 'center', gap: space[1] }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[2] }}>
              <Button testID="open-gallery" label={t('gallery.open')} variant="ghost" icon="info" onPress={() => router.push('/dev/gallery')} />
              <Button testID="open-sim" label={t('dev.simulation')} variant="ghost" icon="route" onPress={() => router.push('/dev/menu')} />
            </View>
            <AppText variant="caption" tone="text3" testID="env-label">
              {t('welcome.environment', { env: APP_ENV })}
            </AppText>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
