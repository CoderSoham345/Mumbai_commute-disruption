/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import en from './en.json';
import mr from './mr.json';
import hi from './hi.json';

export const SUPPORTED_LOCALES = ['en', 'mr', 'hi'] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'en';
export const LOCALE_STORAGE_KEY = 'aura_locale_v1';

type NestedKeyOf<T> = {
  [K in keyof T & string]: T[K] extends Record<string, unknown>
    ? `${K}.${NestedKeyOf<T[K]>}`
    : K;
}[keyof T & string];

export type TranslationKey = NestedKeyOf<typeof en>;
export type TranslationParams = Readonly<Record<string, string | number>>;
export type TranslationDictionary = Readonly<Record<string, unknown>>;

const DICTIONARIES: Readonly<Record<Locale, TranslationDictionary>> = {
  en,
  mr,
  hi,
};

const hasOwn = Object.prototype.hasOwnProperty;

/** Strictly checks whether a runtime value is an allowlisted app locale. */
export function isSupportedLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}

/** Reads a validated locale from localStorage, or `null` when absent, invalid, or unavailable. */
function readStoredLocale(): Locale | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage?.getItem(LOCALE_STORAGE_KEY);
    return isSupportedLocale(raw) ? raw : null;
  } catch {
    return null;
  }
}

/** Reads the persisted locale safely. Never throws and always falls back to `en`. */
export function loadStoredLocale(): Locale {
  return readStoredLocale() ?? DEFAULT_LOCALE;
}

/**
 * Detects the best supported app locale from `navigator.languages` (or `navigator.language`).
 * Matches primary language subtags (e.g. `mr-IN` -> `mr`, `hi-IN` -> `hi`) and safely falls back to `en`.
 */
export function detectBrowserLocale(languages?: readonly string[] | null): Locale {
  let candidates: readonly string[] = [];
  if (languages !== undefined) {
    candidates = Array.isArray(languages) ? languages : [];
  } else {
    try {
      const nav =
        typeof window !== 'undefined'
          ? window.navigator
          : typeof navigator !== 'undefined'
            ? navigator
            : undefined;
      if (nav?.languages && nav.languages.length > 0) {
        candidates = nav.languages;
      } else if (typeof nav?.language === 'string' && nav.language) {
        candidates = [nav.language];
      }
    } catch {
      return DEFAULT_LOCALE;
    }
  }
  for (const entry of candidates) {
    if (typeof entry !== 'string') continue;
    const primary = entry.trim().toLowerCase().split(/[-_]/)[0];
    if (isSupportedLocale(primary)) {
      return primary;
    }
  }
  return DEFAULT_LOCALE;
}

/** Resolves initial locale: explicit localStorage choice always overrides browser detection. */
export function resolveInitialLocale(languages?: readonly string[] | null): Locale {
  return readStoredLocale() ?? detectBrowserLocale(languages);
}

/** Persists a validated locale safely. Never throws. */
export function saveStoredLocale(locale: Locale): void {
  if (typeof window === 'undefined' || !isSupportedLocale(locale)) return;
  try {
    window.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

/**
 * Resolves a dotted translation key strictly via own properties to prevent
 * prototype-chain lookups (e.g. `__proto__`, `constructor`, `toString`).
 */
function lookupKey(dictionary: TranslationDictionary, key: string): string | null {
  if (typeof key !== 'string' || !key) return null;
  let current: unknown = dictionary;
  for (const segment of key.split('.')) {
    if (!segment || current === null || typeof current !== 'object' || !hasOwn.call(current, segment)) {
      return null;
    }
    current = (current as Record<string, unknown>)[segment];
  }
  return typeof current === 'string' ? current : null;
}

/** Interpolates `{{param}}` placeholders safely using own properties only. */
function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (match, name: string) =>
    hasOwn.call(params, name) ? String(params[name]) : match,
  );
}

/**
 * Translates a key for the given locale, gracefully falling back to English
 * when a translation is absent in the target dictionary.
 */
export function translate(
  locale: Locale,
  key: TranslationKey | string,
  params?: TranslationParams,
  overrides?: Partial<Readonly<Record<Locale, TranslationDictionary>>>,
): string {
  const safeLocale = isSupportedLocale(locale) ? locale : DEFAULT_LOCALE;
  const activeDict = overrides?.[safeLocale] ?? DICTIONARIES[safeLocale];
  const fallbackDict = overrides?.[DEFAULT_LOCALE] ?? DICTIONARIES[DEFAULT_LOCALE];
  const template = lookupKey(activeDict, key) ?? lookupKey(fallbackDict, key) ?? key;
  return interpolate(template, params);
}

export function getDictionary(locale: Locale): TranslationDictionary {
  return DICTIONARIES[isSupportedLocale(locale) ? locale : DEFAULT_LOCALE];
}
