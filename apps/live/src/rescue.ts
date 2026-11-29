export type RescueLang = 'en' | 'ur';

export type RescuePublicContact = {
  id: string;
  name: string;
  phone_e164: string;
};

export type RescueTagPublicPayload = {
  first_name: string;
  medical_note: string | null;
  contacts: RescuePublicContact[];
};

export type RescueCopy = {
  brand: string;
  heading: string;
  contactsHeading: string;
  callPrefix: string;
  textLocationBtn: string;
  textLocationSending: string;
  textLocationSent: string;
  textLocationRateLimited: string;
  textLocationError: string;
  medicalTitle: string;
  emergencyLine: string;
  revokedMessage: string;
  loading: string;
};

export function getRescueCopy(lang: RescueLang, firstName: string): RescueCopy {
  const name = firstName.trim() || 'Rider';
  if (lang === 'ur') {
    return {
      brand: 'DOM · ریسکیو ٹیگ',
      heading: 'اس سوار کو مدد کی ضرورت ہو سکتی ہے',
      contactsHeading: `${name} کے ہنگامی رابطے`,
      callPrefix: 'کال کریں',
      textLocationBtn: 'انہیں ہماری لوکیشن میسج کریں',
      textLocationSending: 'لوکیشن بھیجی جا رہی ہے…',
      textLocationSent: 'ان کے ہنگامی رابطوں کو لوکیشن کے ساتھ SMS بھیج دیا گیا۔',
      textLocationRateLimited: 'ابھی حال ہی میں کئی میسجز بھیجے جا چکے ہیں۔ براہ کرم اوپر کال کریں یا 1122 ملائیں۔',
      textLocationError: 'میسج نہیں بھیجا جا سکا۔ براہ کرم اوپر کسی رابطے کو کال کریں۔',
      medicalTitle: 'طبی معلومات',
      emergencyLine: 'اگر کوئی شدید زخمی ہو تو 1122 پر کال کریں',
      revokedMessage: 'یہ ٹیگ اب فعال نہیں ہے۔ اگر کسی کو مدد کی ضرورت ہو تو 1122 پر کال کریں۔',
      loading: 'ریسکیو ٹیگ لوڈ ہو رہا ہے…',
    };
  }
  return {
    brand: 'DOM · Rescue Tag',
    heading: 'This rider may need help',
    contactsHeading: `${name}'s emergency contacts`,
    callPrefix: 'Call',
    textLocationBtn: 'Text them where we are',
    textLocationSending: 'Sending location…',
    textLocationSent: 'SMS sent to their emergency contacts with your location.',
    textLocationRateLimited: 'Too many alerts sent recently. Please call a contact above or dial 1122.',
    textLocationError: 'Could not send SMS. Please tap a Call button above.',
    medicalTitle: 'Medical notes',
    emergencyLine: 'If anyone is badly hurt, call 1122',
    revokedMessage: 'This tag is no longer active. If someone needs help, call 1122.',
    loading: 'Loading rescue tag…',
  };
}

export function buildContactButtons(
  contacts: RescuePublicContact[],
  lang: RescueLang,
): Array<{ id: string; label: string; href: string }> {
  const prefix = lang === 'ur' ? 'کال کریں' : 'Call';
  return contacts
    .filter((c) => Boolean(c.phone_e164))
    .map((c) => ({
      id: c.id,
      label: `${prefix} ${c.name}`,
      href: `tel:${c.phone_e164}`,
    }));
}

export function sanitizeMedicalNote(note: string | null | undefined): string | null {
  if (!note) return null;
  const trimmed = note.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, 200);
}

