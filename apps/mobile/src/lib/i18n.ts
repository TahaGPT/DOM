/**
 * i18n (F1.1): English + Urdu. Urdu is right-to-left; flipping layout direction needs an app restart, so
 * setLanguage() reports `needsRestart` and the UI tells the rider before applying it (settings.languageRestart).
 * NOTE: Urdu strings are a first draft — have a native speaker review them before user testing.
 */
/* eslint-disable import/no-named-as-default-member -- i18next's API is used through its default instance */
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { I18nManager } from 'react-native';
import { getLocales } from 'expo-localization';
import en from '../locales/en/common.json';
import ur from '../locales/ur/common.json';

export type Language = 'en' | 'ur';
export const LANGUAGES: Language[] = ['en', 'ur'];
export const resources = { en: { common: en }, ur: { common: ur } } as const;

export function detectLanguage(): Language {
  const code = getLocales()[0]?.languageCode;
  return code === 'ur' ? 'ur' : 'en';
}

export const isRtl = (lang: Language) => lang === 'ur';

export function initI18n(lang: Language = detectLanguage()) {
  if (!i18n.isInitialized) {
    void i18n.use(initReactI18next).init({
      resources,
      lng: lang,
      fallbackLng: 'en',
      defaultNS: 'common',
      ns: ['common'],
      interpolation: { escapeValue: false },
      returnNull: false,
      saveMissing: __DEV__,
      missingKeyHandler: (lngs, _ns, key) => {
        if (__DEV__) console.warn(`[i18n] missing key "${key}" for ${lngs.join(',')}`);
      },
    });
  }
  return i18n;
}

/** Changes language; returns whether the app must restart to flip LTR/RTL. */
export async function setLanguage(lang: Language): Promise<{ needsRestart: boolean }> {
  await i18n.changeLanguage(lang);
  const rtl = isRtl(lang);
  const needsRestart = I18nManager.isRTL !== rtl;
  if (needsRestart) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  }
  return { needsRestart };
}

export default i18n;
