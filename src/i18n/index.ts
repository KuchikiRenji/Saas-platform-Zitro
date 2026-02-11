import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from './locales/en';

type SupportedLanguage = 'en' | 'fr';
const SUPPORTED_LANGUAGES: SupportedLanguage[] = ['en', 'fr'];
const DEFAULT_LANGUAGE: SupportedLanguage = 'fr';
const STORAGE_KEY = 'preferred-language';
const I18N_EVENT_MISSING = 'i18n:missing-key';
const I18N_EVENT_FALLBACK = 'i18n:fallback';
const I18N_EVENT_FAILED = 'i18n:failed-loading';

const canDispatchI18nEvent =
  typeof window !== 'undefined' &&
  typeof window.dispatchEvent === 'function' &&
  typeof CustomEvent === 'function';
const emitI18nEvent = (eventName: string, detail: Record<string, unknown>) => {
  if (!canDispatchI18nEvent) return;
  window.dispatchEvent(new CustomEvent(eventName, { detail: { ...detail, timestamp: Date.now() } }));
};

const isSupportedLanguage = (lang: string | null): lang is SupportedLanguage =>
  SUPPORTED_LANGUAGES.includes(lang as SupportedLanguage);

const getQueryLanguage = (): SupportedLanguage | null => {
  if (typeof window === 'undefined') return null;
  const queryLang = new URLSearchParams(window.location.search).get('lang');
  if (!isSupportedLanguage(queryLang)) return null;
  localStorage.setItem(STORAGE_KEY, queryLang);
  return queryLang;
};

const getSavedLanguage = (): SupportedLanguage | null => {
  if (typeof window === 'undefined') return null;
  const saved = localStorage.getItem(STORAGE_KEY);
  return isSupportedLanguage(saved) ? saved : null;
};

const getBrowserLanguage = (): SupportedLanguage | null => {
  if (typeof navigator === 'undefined') return null;
  const browserLang = navigator.language?.slice(0, 2) ?? null;
  return isSupportedLanguage(browserLang) ? browserLang : null;
};

const getInitialLanguage = (): SupportedLanguage =>
  getQueryLanguage() ?? getSavedLanguage() ?? getBrowserLanguage() ?? DEFAULT_LANGUAGE;

/** Load a locale on demand (e.g. fr). Call before changeLanguage when switching to that locale. */
export async function loadLocale(lng: SupportedLanguage): Promise<void> {
  if (lng === 'en' || i18n.hasResourceBundle(lng, 'translation')) return;
  if (lng === 'fr') {
    const { default: fr } = await import('./locales/fr');
    i18n.addResourceBundle('fr', 'translation', fr);
  }
}

/** Initialize i18n: load initial locale if needed, then init. Resolves when ready. */
export async function initI18n(): Promise<void> {
  const initialLang = getInitialLanguage();
  if (typeof document !== 'undefined') {
    document.documentElement.lang = initialLang;
  }

  const resources: Record<string, { translation: Record<string, string> }> = {
    en: { translation: en },
  };

  if (initialLang === 'fr') {
    const { default: fr } = await import('./locales/fr');
    resources.fr = { translation: fr };
  }

  i18n.use(initReactI18next).init({
    resources,
    lng: initialLang,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

  i18n.on('initialized', () => {
    if (typeof document === 'undefined') return;
    document.title = i18n.t('seo.title', { lng: i18n.language });
  });
  i18n.on('missingKey', (languages, namespace, key) => {
    emitI18nEvent(I18N_EVENT_MISSING, {
      languages,
      namespace,
      key,
      fallback: i18n.options.fallbackLng,
    });
  });
  i18n.on('failedLoading', (languages, namespace, error) => {
    emitI18nEvent(I18N_EVENT_FAILED, { languages, namespace, error });
  });
  i18n.on('fallbackLanguage', (languages, fallbackLng) => {
    emitI18nEvent(I18N_EVENT_FALLBACK, { languages, fallback: fallbackLng });
  });
  i18n.on('languageChanged', (language) => {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = language;
    document.title = i18n.t('seo.title', { lng: language });
  });
}

export default i18n;
