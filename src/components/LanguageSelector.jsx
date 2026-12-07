import React, { useState } from 'react';
import { useTranslation } from '../i18n';

export default function LanguageSelector({ compact = false }) {
  const { t, language, languageOptions, setLanguage } = useTranslation();
  const [open, setOpen] = useState(false);

  if (compact) {
    const selectedLanguage = languageOptions.find(option => option.code === language);
    return <div className="language-menu">
      <button
        className="language-menu-trigger"
        type="button"
        aria-label={`${t('language.label')}: ${t(selectedLanguage.labelKey)}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(value => !value)}
      >
        <span aria-hidden="true">文</span>
        <span>{t(selectedLanguage.labelKey)}</span>
      </button>
      {open && <div className="language-menu-options" role="menu" aria-label={t('language.label')}>
        {languageOptions.map(option => <button
          key={option.code}
          type="button"
          role="menuitemradio"
          aria-checked={option.code === language}
          onClick={() => {
            setLanguage(option.code);
            setOpen(false);
          }}
        >
          {t(option.labelKey)}
        </button>)}
      </div>}
    </div>;
  }

  return <label className="language-picker">
    {t('language.label')}
    <select value={language} onChange={event => setLanguage(event.target.value)} aria-label={t('language.label')}>
      {languageOptions.map(option => <option key={option.code} value={option.code}>{t(option.labelKey)}</option>)}
    </select>
  </label>;
}
