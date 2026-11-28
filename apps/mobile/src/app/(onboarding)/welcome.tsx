/**
 * Onboarding Step 0 — Welcome carousel (F1.3): 3 cards introducing DOM's core promises.
 */
import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Card, Icon, type IconName } from '@/design/components';
import { signOut } from '@/features/auth/authApi';
import { useSession } from '@/features/auth/session';
import { updateOnboardingDraft } from '@/features/onboarding/store';

const emblemDark = require('../../../../../assets/brand/emblem-1024.png');
const emblemLight = require('../../../../../assets/brand/emblem-on-light-1024.png');

const SLIDES: readonly { key: string; icon: IconName }[] = [
  { key: 'record', icon: 'route' },
  { key: 'group', icon: 'convoy' },
  { key: 'safety', icon: 'safe' },
];

export default function OnboardingWelcome() {
  const { t } = useTranslation();
  const { name, colors: c, space } = useTheme();
  const status = useSession((s) => s.status);
  const [index, setIndex] = useState(0);
  const slide = SLIDES[index] ?? SLIDES[0]!;

  function handleGetStarted() {
    if (status !== 'signedIn') {
      router.push('/sign-in');
      return;
    }
    updateOnboardingDraft({ step: 'profile' });
    router.push('/(onboarding)/profile');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-welcome">
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[5] }}>
        <View style={{ alignItems: 'center', paddingTop: space[4], gap: space[3] }}>
          <Image
            source={name === 'sun' ? emblemLight : emblemDark}
            accessibilityIgnoresInvertColors
            accessible={false}
            style={{ width: 88, height: 88 }}
          />
          <AppText variant="h1" align="center" accessibilityRole="header">
            {t('onboarding.welcome.headline')}
          </AppText>
        </View>

        <Card variant="raised" testID={`welcome-card-${index}`}>
          <View style={{ alignItems: 'center', gap: space[3], paddingVertical: space[4] }}>
            <Icon name={slide.icon} size={36} color={c.brandInk} />
            <AppText variant="h2" align="center">
              {t(`onboarding.welcome.slides.${slide.key}.title`)}
            </AppText>
            <AppText variant="body" tone="text2" align="center">
              {t(`onboarding.welcome.slides.${slide.key}.body`)}
            </AppText>
          </View>
        </Card>

        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space[2] }}>
          {SLIDES.map((s, i) => (
            <Button
              key={s.key}
              testID={`welcome-dot-${i}`}
              label={`${i + 1}`}
              size="md"
              variant={i === index ? 'primary' : 'ghost'}
              onPress={() => setIndex(i)}
            />
          ))}
        </View>

        <View style={{ gap: space[3] }}>
          <Button
            testID="welcome-get-started"
            label={t('onboarding.welcome.getStarted')}
            size="lg"
            fullWidth
            onPress={handleGetStarted}
          />
          {status === 'signedIn' ? (
            <Button
              testID="welcome-sign-out"
              label={t('home.signOut')}
              variant="ghost"
              fullWidth
              onPress={() => void signOut()}
            />
          ) : (
            <Button
              testID="welcome-sign-in"
              label={t('onboarding.welcome.signIn')}
              variant="ghost"
              fullWidth
              onPress={() => router.push('/sign-in')}
            />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

