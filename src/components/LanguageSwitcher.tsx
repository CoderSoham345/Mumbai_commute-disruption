/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { SUPPORTED_LOCALES, type Locale } from '../i18n';
import { useI18n } from '../i18n/I18nContext';

const LOCALE_LABEL_KEYS: Readonly<Record<Locale, 'language.en' | 'language.mr' | 'language.hi'>> = {
  en: 'language.en',
  mr: 'language.mr',
  hi: 'language.hi',
};

export const LanguageSwitcher: React.FC = () => {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t('language.switcherLabel')}
      className="inline-flex items-center rounded-xl bg-[#0b0f19] border border-slate-700/80 p-0.5 text-[11px] font-bold"
    >
      {SUPPORTED_LOCALES.map((code, index) => {
        const isActive = locale === code;
        return (
          <React.Fragment key={code}>
            {index > 0 && (
              <span aria-hidden="true" className="text-slate-600 select-none px-0.5">
                |
              </span>
            )}
            <button
              type="button"
              onClick={() => setLocale(code)}
              aria-pressed={isActive}
              lang={code}
              className={`px-2 py-1 rounded-lg transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 cursor-pointer ${
                isActive
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {t(LOCALE_LABEL_KEYS[code])}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
};
