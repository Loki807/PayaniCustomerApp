import i18next, { type i18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from '../locales/en.json';
import si from '../locales/si.json';
import ta from '../locales/ta.json';

export const languages = [
  { code: 'ta', name: 'தமிழ்' },
  { code: 'en', name: 'English' },
  { code: 'si', name: 'සිංහල' },
] as const;

export type LanguageCode = (typeof languages)[number]['code'];

export const resources = {
  en: { translation: en },
  ta: { translation: ta },
  si: { translation: si },
} as const;

export function isLanguage(value: string | null | undefined): value is LanguageCode {
  return languages.some((language) => language.code === value);
}

/** Picks ta, si or en from the phone's preferred languages (BCP 47 tags), English when none match. */
export function pickLanguage(preferred: readonly (string | null | undefined)[]): LanguageCode {
  for (const tag of preferred) {
    const code = tag?.slice(0, 2).toLowerCase();
    if (isLanguage(code)) {
      return code;
    }
  }
  return 'en';
}

/** Starts i18next with Payani's strings; English fills any gap. */
export async function initI18n(language: LanguageCode): Promise<i18n> {
  if (!i18next.isInitialized) {
    await i18next.use(initReactI18next).init({
      resources,
      lng: language,
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
      returnNull: false,
    });
  } else if (i18next.language !== language) {
    await i18next.changeLanguage(language);
  }
  return i18next;
}

export { i18next };
export type Strings = typeof en;
