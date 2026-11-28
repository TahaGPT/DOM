/**
 * Onboarding Step 1 — Profile (F1.3): optional avatar photo + required display name + optional city.
 */
import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Avatar, Button, TextField } from '@/design/components';
import { OnboardingHeader } from '@/features/onboarding/OnboardingHeader';
import { updateOnboardingDraft, useOnboardingStore } from '@/features/onboarding/store';

export default function OnboardingProfile() {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const draft = useOnboardingStore((s) => s.draft);
  const [displayName, setDisplayName] = useState(draft.displayName);
  const [city, setCity] = useState(draft.city);
  const [avatarUri, setAvatarUri] = useState<string | null>(draft.avatarUri);
  const [error, setError] = useState<string | null>(null);

  async function pickPhoto() {
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });
      if (!res.canceled && res.assets[0]?.uri) {
        setAvatarUri(res.assets[0].uri);
        updateOnboardingDraft({ avatarUri: res.assets[0].uri });
      }
    } catch {
      // Optional photo — ignore picker failure cleanly
    }
  }

  function handleContinue() {
    const trimmed = displayName.trim();
    if (!trimmed) {
      setError(t('onboarding.profile.nameRequired'));
      return;
    }
    updateOnboardingDraft({
      displayName: trimmed,
      city: city.trim(),
      avatarUri,
      step: 'bike',
    });
    router.push('/(onboarding)/bike');
  }

  function handleBack() {
    updateOnboardingDraft({ displayName, city, avatarUri, step: 'welcome' });
    router.back();
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }} testID="onboarding-profile">
      <OnboardingHeader step={1} onBack={handleBack} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-between', padding: space[6], gap: space[4] }}>
        <View style={{ gap: space[4] }}>
          <AppText variant="h1" accessibilityRole="header">
            {t('onboarding.profile.title')}
          </AppText>
          <AppText variant="body" tone="text2">
            {t('onboarding.profile.body')}
          </AppText>

          <View style={{ alignItems: 'center', gap: space[3], paddingVertical: space[2] }}>
            {avatarUri ? (
              <Image
                source={{ uri: avatarUri }}
                accessibilityLabel={displayName.trim() || 'DOM'}
                style={{ width: 84, height: 84, borderRadius: 42 }}
              />
            ) : (
              <Avatar name={displayName.trim() || 'DOM'} size={84} />
            )}
            <Button
              testID="profile-pick-photo"
              label={avatarUri ? t('onboarding.profile.changePhoto') : t('onboarding.profile.addPhoto')}
              variant="secondary"
              size="md"
              onPress={() => void pickPhoto()}
            />
          </View>

          <TextField
            testID="profile-name-input"
            label={t('onboarding.profile.nameLabel')}
            placeholder={t('onboarding.profile.namePlaceholder')}
            value={displayName}
            maxLength={40}
            error={error ?? undefined}
            onChangeText={(v) => {
              setDisplayName(v);
              if (error) setError(null);
            }}
          />

          <TextField
            testID="profile-city-input"
            label={t('onboarding.profile.cityLabel')}
            placeholder={t('onboarding.profile.cityPlaceholder')}
            value={city}
            maxLength={60}
            onChangeText={setCity}
          />
        </View>

        <Button
          testID="profile-continue"
          label={t('onboarding.continue')}
          size="lg"
          fullWidth
          onPress={handleContinue}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

