import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import en from './locales/en.json';
import es from './locales/es.json';
import pt from './locales/pt.json';

export const PROTOTYPE_MANUAL_LANG_KEY = 'prototype_lang_manual';
export const SUPPORTED_LANGUAGES = [
    { code: 'en', label: 'EN' },
    { code: 'es', label: 'ES' },
    { code: 'pt', label: 'PT' }
];

if (!i18n.isInitialized) {
    i18n
        .use(LanguageDetector)
        .use(initReactI18next)
        .init({
            resources: {
                en: { translation: en },
                es: { translation: es },
                pt: { translation: pt }
            },
            supportedLngs: ['en', 'es', 'pt'],
            load: 'languageOnly',
            fallbackLng: 'en',
            detection: {
                order: ['localStorage', 'navigator'],
                lookupLocalStorage: PROTOTYPE_MANUAL_LANG_KEY,
                caches: []
            },
            interpolation: {
                escapeValue: false
            }
        });
}

export async function detectGeoLanguage() {
    if (typeof window === 'undefined') return;
    if (localStorage.getItem(PROTOTYPE_MANUAL_LANG_KEY)) return;

    try {
        const res = await fetch('/api/locale');
        if (!res.ok) return;
        const data = await res.json();
        if (data?.lang && ['en', 'es', 'pt'].includes(data.lang)) {
            await i18n.changeLanguage(data.lang);
        }
    } catch {
        // Ignore network errors and keep browser/fallback language
    }
}

export function setPrototypeLanguage(lang) {
    if (typeof window !== 'undefined') {
        localStorage.setItem(PROTOTYPE_MANUAL_LANG_KEY, lang);
    }
    return i18n.changeLanguage(lang);
}

export default i18n;
