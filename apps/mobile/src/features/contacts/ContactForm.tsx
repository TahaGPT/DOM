/**
 * ContactForm (F1.5): manual add / edit form with live as-you-type phone validation.
 * Reuses normalizeContactPhone (F1.2 + international support).
 */
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@/design/theme';
import { AppText, Button, Chip, SwitchRow, TextField } from '@/design/components';
import { normalizeContactPhone } from './normalize';
import type { EmergencyContactInput } from './api';

const RELATIONSHIPS = ['family', 'spouse', 'friend', 'buddy'] as const;

export type ContactFormProps = {
  initial?: Partial<EmergencyContactInput>;
  submitLabel: string;
  onSubmit: (input: EmergencyContactInput) => Promise<void>;
  onCancel: () => void;
  testID?: string;
};

export function ContactForm({ initial, submitLabel, onSubmit, onCancel, testID = 'contact-form' }: ContactFormProps) {
  const { t } = useTranslation();
  const { space } = useTheme();

  const [name, setName] = useState(initial?.name ?? '');
  const [phoneInput, setPhoneInput] = useState(initial?.phoneE164 ?? '');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const [relationship, setRelationship] = useState(initial?.relationship ?? '');
  const [smsEnabled, setSmsEnabled] = useState(initial?.smsEnabled ?? true);
  const [helpCircle, setHelpCircle] = useState(initial?.helpCircle ?? true);
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const parsed = normalizeContactPhone(phoneInput);
  // Validate as you type once the user has started typing (F1.5 §14)
  const showPhoneError = (phoneTouched || phoneInput.trim().length > 0) && !parsed.ok;
  const phoneError = showPhoneError
    ? parsed.reason === 'empty'
      ? t('contacts.form.phoneRequired')
      : t('contacts.form.phoneInvalid')
    : null;
  const nameError = nameTouched && !name.trim() ? t('contacts.form.nameRequired') : null;

  async function handleSave() {
    setNameTouched(true);
    setPhoneTouched(true);
    if (!name.trim() || !parsed.ok) return;

    setSaving(true);
    setSubmitError(null);
    try {
      await onSubmit({
        name: name.trim(),
        phoneE164: parsed.e164,
        relationship: relationship.trim() || null,
        smsEnabled,
        helpCircle,
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setSubmitError(
        msg.includes('MAX_EMERGENCY_CONTACTS')
          ? t('contacts.maxLimitError')
          : t('contacts.form.saveError'),
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView
      testID={testID}
      contentContainerStyle={{ padding: space[4], gap: space[4], paddingBottom: space[12] }}
      keyboardShouldPersistTaps="handled"
    >
      <TextField
        testID={`${testID}-name`}
        label={t('contacts.form.nameLabel')}
        value={name}
        onChangeText={setName}
        onBlur={() => setNameTouched(true)}
        error={nameError}
        maxLength={80}
        autoCapitalize="words"
        placeholder={t('contacts.form.namePlaceholder')}
      />

      <TextField
        testID={`${testID}-phone`}
        label={t('contacts.form.phoneLabel')}
        helper={t('contacts.form.phoneHelper')}
        value={phoneInput}
        onChangeText={(v) => {
          setPhoneInput(v);
          if (!phoneTouched && v.trim().length > 0) setPhoneTouched(true);
        }}
        onBlur={() => setPhoneTouched(true)}
        error={phoneError}
        keyboardType="phone-pad"
        placeholder="0300 1112233"
      />

      <View style={{ gap: space[2] }}>
        <AppText variant="label" tone="text2">
          {t('contacts.form.relationshipLabel')}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space[2] }}>
          {RELATIONSHIPS.map((rel) => {
            const label = t(`contacts.relationships.${rel}`);
            return (
              <Chip
                key={rel}
                testID={`${testID}-rel-${rel}`}
                label={label}
                selected={relationship === label}
                onPress={() => setRelationship(relationship === label ? '' : label)}
              />
            );
          })}
        </View>
        <TextField
          testID={`${testID}-relationship`}
          label={t('contacts.form.relationshipCustom')}
          value={relationship}
          onChangeText={setRelationship}
          maxLength={40}
          placeholder={t('contacts.form.relationshipPlaceholder')}
        />
      </View>

      <SwitchRow
        testID={`${testID}-sms`}
        label={t('contacts.form.smsLabel')}
        description={t('contacts.form.smsDesc')}
        value={smsEnabled}
        onChange={setSmsEnabled}
      />

      <SwitchRow
        testID={`${testID}-help-circle`}
        label={t('contacts.form.helpCircleLabel')}
        description={t('contacts.form.helpCircleDesc')}
        value={helpCircle}
        onChange={setHelpCircle}
      />

      {submitError ? (
        <AppText variant="caption" tone="sosInk" testID={`${testID}-error`}>
          {submitError}
        </AppText>
      ) : null}

      <View style={{ flexDirection: 'row', gap: space[3], marginTop: space[2] }}>
        <Button label={t('common.cancel')} variant="secondary" onPress={onCancel} />
        {saving ? (
          <Button
            label={t('common.loading')}
            variant="primary"
            onPress={handleSave}
            testID={`${testID}-submit`}
            disabled
            disabledReason={t('common.loading')}
          />
        ) : (
          <Button
            label={submitLabel}
            variant="primary"
            onPress={handleSave}
            testID={`${testID}-submit`}
          />
        )}
      </View>
    </ScrollView>
  );
}

