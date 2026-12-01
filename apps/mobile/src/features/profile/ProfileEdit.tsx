/**
 * ProfileEdit (F1.4): edit display name, city, bio, units, public/private toggle + avatar upload.
 * HCI: inline validation after blur, values kept on save error (N9 help users recognise errors).
 */
import { useCallback, useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import {
  AppText,
  Avatar,
  Button,
  Icon,
  SegmentedControl,
  SwitchRow,
  TextField,
} from '@/design/components';
import {
  fetchProfile,
  updateProfile,
  uploadAvatar,
  avatarUrl,
  type Profile,
} from '@/features/garage/api';
import { setContactPhone, useSession } from '@/features/auth/session';
import { formatNational, nationalDigits, parsePkMobile } from '@/features/auth/phone';

export type ProfileEditProps = {
  onSaved: () => void;
  onCancel: () => void;
  testID?: string;
};

export function ProfileEdit({ onSaved, onCancel, testID }: ProfileEditProps) {
  const { t } = useTranslation();
  const { colors: c, space } = useTheme();
  const phone = useSession((s) => s.phone);
  const [ownDigits, setOwnDigits] = useState('');
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [profile, setProfile] = useState<Profile | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [city, setCity] = useState('');
  const [bio, setBio] = useState('');
  const [units, setUnits] = useState<'km' | 'mi'>('km');
  const [isPublic, setIsPublic] = useState(false);
  const [localAvatarUri, setLocalAvatarUri] = useState<string | null>(null);

  const [nameError, setNameError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetchProfile()
      .then((p) => {
        if (cancelled) return;
        setProfile(p);
        setDisplayName(p?.displayName ?? '');
        setCity(p?.city ?? '');
        setBio(p?.bio ?? '');
        setUnits(p?.units ?? 'km');
        setIsPublic(p?.isPublic ?? false);
        setOwnDigits(nationalDigits(p?.contactPhone ?? ''));
      })
      .catch(() => {/* ignore */})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const pickAvatar = useCallback(async () => {
    // Lazy import to avoid ESM issues in Jest (expo-image-picker)
    const { launchImageLibraryAsync, MediaTypeOptions } = await import('expo-image-picker');
    const result = await launchImageLibraryAsync({
      mediaTypes: MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (!result.canceled && result.assets[0]?.uri) {
      setLocalAvatarUri(result.assets[0].uri);
    }
  }, []);

  const validateName = useCallback(() => {
    if (!displayName.trim()) {
      setNameError(t('profile.edit.nameRequired'));
    } else {
      setNameError(null);
    }
  }, [displayName, t]);

  const handleSave = useCallback(async () => {
    validateName();
    if (!displayName.trim()) return;
    // riders with a phone login have their number on file already; others may add, change or clear theirs
    const parsed = phone || !ownDigits ? null : parsePkMobile(ownDigits);
    if (parsed && !parsed.ok) {
      setPhoneError(t('auth.phone.invalid'));
      return;
    }

    setSaving(true);
    setSaveError(null);
    try {
      if (localAvatarUri) {
        await uploadAvatar(localAvatarUri);
      }
      const contactPhone = phone ? undefined : parsed && parsed.ok ? parsed.e164 : null;
      await updateProfile({ displayName, city: city || null, bio: bio || null, units, isPublic, ...(contactPhone === undefined ? {} : { contactPhone }) });
      const uid = useSession.getState().userId;
      if (uid && contactPhone !== undefined) setContactPhone(uid, contactPhone);
      onSaved();
    } catch {
      setSaveError(t('profile.edit.saveError'));
      // Keep all values — do NOT reset form (N9)
    } finally {
      setSaving(false);
    }
  }, [displayName, city, bio, units, isPublic, localAvatarUri, ownDigits, phone, onSaved, t, validateName]);

  const avatarUri = localAvatarUri
    ? localAvatarUri
    : profile?.avatarPath
    ? avatarUrl(profile.avatarPath)
    : null;

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <AppText variant="body" tone="text2">{t('common.loading')}</AppText>
      </View>
    );
  }

  return (
    <ScrollView
      testID={testID}
      contentContainerStyle={{ gap: space[4], padding: space[4], paddingBottom: space[12] }}
      keyboardShouldPersistTaps="handled"
    >
      {/* Avatar picker */}
      <View style={{ alignItems: 'center', gap: space[3] }}>
        <Pressable
          testID={`${testID ?? 'profile-edit'}-avatar`}
          accessibilityRole="button"
          accessibilityLabel={t('profile.edit.changeAvatar')}
          onPress={pickAvatar}
        >
          {avatarUri ? (
            <Image
              source={{ uri: avatarUri }}
              style={{ width: 80, height: 80, borderRadius: 40 }}
              accessibilityLabel={t('profile.edit.avatarAlt')}
            />
          ) : (
            <Avatar name={displayName || phone || '?'} size={80} />
          )}
          <View
            style={{
              position: 'absolute', bottom: 0, right: 0,
              width: 28, height: 28, borderRadius: 14,
              backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center',
            }}
          >
            <Icon name="add" size={14} color={c.onBrand} />
          </View>
        </Pressable>
        <AppText variant="caption" tone="text3">{t('profile.edit.changeAvatar')}</AppText>
      </View>

      {/* Name */}
      <TextField
        testID={`${testID ?? 'profile-edit'}-name`}
        label={t('profile.edit.name')}
        value={displayName}
        onChangeText={setDisplayName}
        onBlur={validateName}
        error={nameError}
        autoCapitalize="words"
        maxLength={60}
      />

      {/* City */}
      <TextField
        testID={`${testID ?? 'profile-edit'}-city`}
        label={t('profile.edit.city')}
        value={city}
        onChangeText={setCity}
        autoCapitalize="words"
        maxLength={60}
        placeholder={t('profile.edit.cityPlaceholder')}
      />

      {/* Own number: only for riders whose login has none; used only in emergency messages */}
      {!phone && (
        <TextField
          testID={`${testID ?? 'profile-edit'}-phone`}
          label={t('profile.edit.phone')}
          prefix="+92"
          helper={t('profile.edit.phoneHelp')}
          error={phoneError}
          value={formatNational(ownDigits)}
          placeholder={t('auth.phone.placeholder')}
          keyboardType="phone-pad"
          inputMode="tel"
          autoComplete="tel"
          onChangeText={(v) => {
            setOwnDigits(nationalDigits(v));
            if (phoneError) setPhoneError(null);
          }}
        />
      )}

      {/* Bio */}
      <TextField
        testID={`${testID ?? 'profile-edit'}-bio`}
        label={t('profile.edit.bio')}
        value={bio}
        onChangeText={setBio}
        maxLength={160}
        multiline
        placeholder={t('profile.edit.bioPlaceholder')}
        numberOfLines={3}
      />

      {/* Units */}
      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">{t('profile.edit.units')}</AppText>
        <SegmentedControl
          testID={`${testID ?? 'profile-edit'}-units`}
          accessibilityLabel={t('profile.edit.units')}
          options={[
            { value: 'km', label: t('profile.edit.km') },
            { value: 'mi', label: t('profile.edit.mi') },
          ]}
          value={units}
          onChange={(v) => setUnits(v as 'km' | 'mi')}
        />
      </View>

      {/* Privacy */}
      <SwitchRow
        testID={`${testID ?? 'profile-edit'}-public`}
        label={t('profile.edit.publicLabel')}
        description={t('profile.edit.publicDesc')}
        value={isPublic}
        onChange={setIsPublic}
      />

      {/* Save error */}
      {saveError ? (
        <AppText variant="caption" tone="sosInk" testID={`${testID ?? 'profile-edit'}-error`}>
          {saveError}
        </AppText>
      ) : null}

      {/* Actions */}
      <View style={{ flexDirection: 'row', gap: space[3], marginTop: space[2] }}>
        <Button label={t('common.cancel')} variant="secondary" onPress={onCancel} />
        {saving ? (
          <Button
            label={t('common.loading')}
            variant="primary"
            onPress={handleSave}
            testID={`${testID ?? 'profile-edit'}-save`}
            disabled
            disabledReason={t('common.loading')}
          />
        ) : (
          <Button
            label={t('profile.edit.save')}
            variant="primary"
            onPress={handleSave}
            testID={`${testID ?? 'profile-edit'}-save`}
          />
        )}
      </View>
    </ScrollView>
  );
}

