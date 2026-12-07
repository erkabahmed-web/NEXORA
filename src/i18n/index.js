import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import en from './locales/en/translation.json';
import am from './locales/am/translation.json';
import ti from './locales/ti/translation.json';
import om from './locales/om/translation.json';
import { getData, saveData } from '../services/storage.js';
import { getMessage } from './getMessage.js';

export const languageOptions = [
  { code: 'en', labelKey: 'language.english', locale: 'en-ET' },
  { code: 'am', labelKey: 'language.amharic', locale: 'am-ET' },
  { code: 'ti', labelKey: 'language.tigrinya', locale: 'ti-ET' },
  { code: 'om', labelKey: 'language.oromo', locale: 'om-ET' }
];

const translations = { en, am, ti, om };
const I18nContext = createContext(null);

function applyValues(text, values) {
  return text.replace(/\{\{(\w+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(values, key) ? String(values[key]) : match
  );
}

export function I18nProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const saved = getData().settings?.language;
    return Object.prototype.hasOwnProperty.call(translations, saved) ? saved : 'en';
  });

  const setLanguage = useCallback(nextLanguage => {
    if (!Object.prototype.hasOwnProperty.call(translations, nextLanguage)) {
      throw new RangeError(`Unsupported NEXORA language: ${nextLanguage}`);
    }
    const data = getData();
    data.settings = { ...(data.settings || {}), language: nextLanguage };
    saveData(data);
    setLanguageState(nextLanguage);
  }, []);

  const t = useCallback((key, values = {}) => {
    const message = getMessage(translations[language], key);
    if (typeof message !== 'string' || !message.trim()) {
      const missing = `⟦${language}:${key}⟧`;
      console.error(`Missing NEXORA translation: ${missing}`);
      return missing;
    }
    return applyValues(message, values);
  }, [language]);
  const hasTranslation = useCallback(key => {
    const message = getMessage(translations[language], key);
    return typeof message === 'string' && !!message.trim();
  }, [language]);

  const locale = languageOptions.find(option => option.code === language).locale;
  const value = useMemo(() => ({
    language,
    languageOptions,
    locale,
    setLanguage,
    t,
    hasTranslation,
    formatNumber: (number, options) => new Intl.NumberFormat(locale, options).format(number),
    formatCurrency: amount => new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: 'ETB',
      currencyDisplay: 'code'
    }).format(amount),
    formatDate: (date, options) => new Intl.DateTimeFormat(locale, options).format(date),
    formatPercent: (value, options) => new Intl.NumberFormat(locale, {
      style: 'percent',
      ...options
    }).format(value)
  }), [language, locale, setLanguage, t]);

  return React.createElement(I18nContext.Provider, { value }, children);
}

export function useTranslation() {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useTranslation must be used within I18nProvider.');
  return value;
}

export { translations };
