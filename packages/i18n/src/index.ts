import i18next from 'i18next';
import { useEffect } from 'react';
import { initReactI18next, useTranslation } from 'react-i18next';
import { en } from './en';
import { ro } from './ro';

export { en, ro };
export type { Messages } from './types';

export const LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'ro', label: 'Română' },
] as const;
export type Language = (typeof LANGUAGES)[number]['value'];

// Typed keys: t('settings.channels') autocompletes, t('settings.chanels') fails to compile.
declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof en };
  }
}

/** One shared instance, initialised synchronously so the first render is already translated. */
export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, ro: { translation: ro } },
  lng: 'en',
  fallbackLng: 'en',
  initAsync: false,
  interpolation: { escapeValue: false },
});

/** Follows the language stored in the session. */
export function useLanguage(language: Language) {
  useEffect(() => {
    if (i18n.language !== language) void i18n.changeLanguage(language);
  }, [language]);
}

export { useTranslation };
