/** Sign in (F1.2): phone first (most familiar in Pakistan), Google, email + password, and Apple on iOS (App Store rule). */
import { useState } from 'react';
import { Image, Platform, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { APP_ENV } from '@/lib/env';
import { useIsOnline } from '@/lib/netinfo';
import { useTheme } from '@/design/theme';
import { AppText, Button, StatusPill, ThemeToggle } from '@/design/components';
import { classifyAuthError, signInWithProvider, type OAuthProvider } from '@/features/auth/authApi';
import { useSession } from '@/features/auth/session';
import { errorText } from '@/features/auth/ui';
import { GlassScreen } from '@/design/glass';

// Dev-only shortcut: required only outside production so the minifier strips it from release bundles.
const devSession: { enterAsDevRider: () => void; SKIP_LABEL: string } | null =
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  process.env.EXPO_PUBLIC_APP_ENV !== 'prod' ? require('@/sim/devSession') : null;

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');

export default function SignIn() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const online = useIsOnline();
  const configured = useSession((s) => s.configured);
  const [busy, setBusy] = useState<OAuthProvider | null>(null);
  const [error, setError] = useState<string | null>(null);

  const blocked = !configured ? t('auth.signIn.notConfigured') : !online ? t('auth.errors.offline') : null;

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

  const disabled = blocked ? ({ disabled: true, disabledReason: blocked } as const) : {};

  return (
    <GlassScreen style={{ flex: 1, backgroundColor: c.bg }} testID="sign-in-screen">
      {/* scrolls when the content is taller than the phone (small screens, big text, the dev buttons) instead of overlapping */}
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={{ alignItems: 'flex-end', paddingHorizontal: space[4], paddingTop: space[2] }}>
        <ThemeToggle />
      </View>
      <View style={{ flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space[6], gap: space[3] }}>
        <Image
          source={name === 'sun' ? emblemLight : emblemDark}
          accessibilityIgnoresInvertColors
          accessible={false}
          style={{ width: 168, height: 168, marginBottom: space[4] }}
        />
        <AppText variant="h1" align="center" accessibilityRole="header">
          {t('auth.signIn.title')}
        </AppText>
        <AppText variant="body" tone="text2" align="center">
          {t('auth.signIn.body')}
        </AppText>
      </View>
      <View style={{ paddingHorizontal: space[6], paddingBottom: space[4], gap: space[3] }}>
        {blocked ? <StatusPill testID="sign-in-blocked" tone="caution" icon={configured ? 'offline' : 'alert'} label={blocked} /> : null}
        {error ? (
          <AppText variant="caption" tone="text1" accessibilityRole="alert" testID="sign-in-error">
            {error}
          </AppText>
        ) : null}
        <Button testID="continue-phone" label={t('auth.signIn.phone')} size="lg" pill fullWidth onPress={() => router.push('/phone')} {...disabled} />
        <Button
          testID="continue-google"
          label={t('auth.signIn.google')}
          variant="secondary"
          size="lg"
          pill
          fullWidth
          loading={busy === 'google'}
          onPress={() => void social('google')}
          {...disabled}
        />
        <View style={{ flexDirection: 'row', gap: space[3] }}>
          <View style={{ flex: 1 }}>
            <Button testID="email-sign-up" label={t('auth.email.signUpShort')} accessibilityHint={t('auth.email.signUpTitle')} variant="secondary" size="lg" pill fullWidth onPress={() => router.push('/sign-up')} {...disabled} />
          </View>
          <View style={{ flex: 1 }}>
            <Button testID="email-log-in" label={t('auth.email.logInShort')} accessibilityHint={t('auth.email.logInTitle')} variant="secondary" size="lg" pill fullWidth onPress={() => router.push('/log-in')} {...disabled} />
          </View>
        </View>
        {Platform.OS === 'ios' && (
          <Button
            testID="continue-apple"
            label={t('auth.signIn.apple')}
            variant="secondary"
            size="lg"
            pill
            fullWidth
            loading={busy === 'apple'}
            onPress={() => void social('apple')}
            {...disabled}
          />
        )}
        <AppText variant="caption" tone="text3" align="center">
          {t('auth.signIn.terms')}
        </AppText>
        {APP_ENV !== 'prod' && (
          <View style={{ alignItems: 'center', gap: space[2], marginTop: space[2] }}>
            <Button testID="dev-skip-signin" label={devSession?.SKIP_LABEL ?? ''} variant="secondary" fullWidth icon="bike" onPress={() => devSession?.enterAsDevRider()} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space[3] }}>
              <Button testID="open-gallery" label={t('gallery.open')} variant="ghost" icon="info" onPress={() => router.push('/dev/gallery')} />
              <Button testID="open-sim" label={t('dev.simulation')} variant="ghost" icon="route" onPress={() => router.push('/dev/menu')} />
            </View>
            <AppText variant="caption" tone="text3" testID="env-label">
              {t('welcome.environment', { env: APP_ENV })}
            </AppText>
          </View>
        )}
      </View>
      </ScrollView>
    </GlassScreen>
  );
}
