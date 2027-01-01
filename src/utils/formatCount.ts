import { formatLocalizedNumber, type SupportedLocale } from './localeFormat';

/** Joins a count to the matching word form, e.g. "1 departure" or "3 departures". */
export function formatCount(
  count: number,
  singular: string,
  plural: string,
  locale: SupportedLocale = 'en-IN',
): string {
  if (!Number.isFinite(count)) return '';
  return `${formatLocalizedNumber(count, locale)} ${count === 1 ? singular : plural}`;
}
