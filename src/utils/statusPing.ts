/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  formatLocalizedNumber,
  formatLocalizedTime,
  type SupportedLocale,
} from './localeFormat';

export type PingTone = 'casual' | 'formal';
export type PingFormat = 'whatsapp' | 'slack' | 'sms';
export type PingLanguage = 'en' | 'mr' | 'hi';

export const SMS_LIMIT = 160;
export const UNICODE_SMS_LIMIT = 70;

 feat/195-localized-status-ping
// 3GPP TS 23.038 GSM-7 default alphabet (1 septet each; excludes 0x1B ESC prefix).
const GSM7_BASIC = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'
);
// 3GPP TS 23.038 GSM-7 extension table (2 septets each).
const GSM7_EXTENDED = new Set('^{}\\[~]|€\f');

const INDIC_VIRAMA = '\u094D';
const JOINER_CHAR = '\u200D';
const CONTINUATION_RE = /[\p{M}\p{Variation_Selector}\p{Emoji_Modifier}]/u;

function usesUnicodeSms(text: string, locale: SupportedLocale): boolean {
  return locale !== 'en-IN' || /[^\x00-\x7F]/.test(text);
}

function truncateSms(text: string, limit: number, unicode: boolean): string {
  if (text.length <= limit) return text;
  if (!unicode) {
    return `${text.slice(0, limit - 3).trimEnd()}...`;
  }
  const suffix = '...';
  const budget = limit - suffix.length;
  const units = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((p) => p.segment)
    : Array.from(text);
  let result = '';
  for (const unit of units) {
    if (result.length + unit.length > budget) break;
    result += unit;
  }
  return `${result.trimEnd()}${suffix}`;
}
 main

export interface PingDetails {
  origin: string;
  destination: string;
  travelTime: string;
  verdict: string;
  delay: string;
  action: string;
  departure?: string;
  advisories: string[];
}

 feat/195-localized-status-ping
export interface SmsSegmentInfo {
  length: number;
  limit: number;
  encoding: 'GSM-7' | 'UCS-2';
  exceedsSingleSegment: boolean;
}

interface PingCopy {
  heading: Record<PingTone, string>;
  smsPrefix: Record<PingTone, string>;
  timeLabel: string;
  statusLabel: string;
  actionLabel: Record<PingTone, string>;
  whatsappActionPrefix: Record<PingTone, string>;
  departureLabel: string;
  advisoryLabel: string;
  alertsLabel: string;
  leaveLabel: string;
  atConnector: (route: string, time: string) => string;
  verdicts: Record<string, string>;
  actions: Record<string, string>;
}

const PING_COPY: Record<PingLanguage, PingCopy> = {
  en: {
    heading: { casual: 'Commute heads-up', formal: 'Commute advisory' },
    smsPrefix: { casual: 'FYI', formal: 'Advisory' },
    timeLabel: 'Time',
    statusLabel: 'Status',
    actionLabel: { casual: 'Plan', formal: 'Recommended action' },
    whatsappActionPrefix: { casual: '', formal: 'Recommended action: ' },
    departureLabel: 'Departure',
    advisoryLabel: 'Advisory',
    alertsLabel: 'Alerts',
    leaveLabel: 'Leave',
    atConnector: (route, time) => `${route} at ${time}`,
    verdicts: {},
    actions: {},
  },
  mr: {
    heading: { casual: 'प्रवास अपडेट', formal: 'प्रवास सूचना' },
    smsPrefix: { casual: 'माहितीसाठी', formal: 'सूचना' },
    timeLabel: 'वेळ',
    statusLabel: 'स्थिती',
    actionLabel: { casual: 'पर्याय', formal: 'शिफारस केलेली कृती' },
    whatsappActionPrefix: { casual: '', formal: 'शिफारस केलेली कृती: ' },
    departureLabel: 'सुटण्याची वेळ',
    advisoryLabel: 'सूचना',
    alertsLabel: 'सूचना',
    leaveLabel: 'निघा',
    atConnector: (route, time) => `${route} (${time})`,
    verdicts: {
      'NO IMPACT': 'कोणताही परिणाम नाही',
      'MINOR DELAY': 'किरकोळ विलंब',
      'REROUTE NEEDED': 'पर्यायी मार्ग आवश्यक',
    },
    actions: {
      'Proceed as planned.': 'नियोजनाप्रमाणे प्रवास करा.',
      'Consider Fast Local or a BEST alternative.': 'फास्ट लोकल किंवा बेस्ट बस पर्यायाचा विचार करा.',
      'Fast track blocked — divert to Slow line or BEST alternative.': 'फास्ट मार्ग बंद — स्लो लोकल किंवा बेस्ट बस पर्याय वापरा.',
    },
  },
  hi: {
    heading: { casual: 'यात्रा अपडेट', formal: 'यात्रा सूचना' },
    smsPrefix: { casual: 'जानकारी के लिए', formal: 'सूचना' },
    timeLabel: 'समय',
    statusLabel: 'स्थिति',
    actionLabel: { casual: 'योजना', formal: 'सुझाई गई कार्रवाई' },
    whatsappActionPrefix: { casual: '', formal: 'सुझाई गई कार्रवाई: ' },
    departureLabel: 'प्रस्थान',
    advisoryLabel: 'सूचना',
    alertsLabel: 'अलर्ट',
    leaveLabel: 'निकलें',
    atConnector: (route, time) => `${route} (${time})`,
    verdicts: {
      'NO IMPACT': 'कोई प्रभाव नहीं',
      'MINOR DELAY': 'मामूली देरी',
      'REROUTE NEEDED': 'वैकल्पिक मार्ग आवश्यक',
    },
    actions: {
      'Proceed as planned.': 'योजना के अनुसार यात्रा करें.',
      'Consider Fast Local or a BEST alternative.': 'फास्ट लोकल या बेस्ट बस विकल्प पर विचार करें.',
      'Fast track blocked — divert to Slow line or BEST alternative.': 'फास्ट ट्रैक बंद — स्लो लोकल या बेस्ट बस विकल्प अपनाएं.',
    },
  },
};

export function measureGsm7Septets(text: string): number | null {
  let septets = 0;
  for (const ch of text) {
    if (GSM7_BASIC.has(ch)) {
      septets += 1;
    } else if (GSM7_EXTENDED.has(ch)) {
      septets += 2;
    } else {
      return null;
    }
  }
  return septets;
}

export function getSmsLimit(language: PingLanguage = 'en'): number {
  return language === 'en' ? SMS_LIMIT : UNICODE_SMS_LIMIT;
}

export function getSmsSegmentInfo(text: string, _language: PingLanguage = 'en'): SmsSegmentInfo {
  const gsmSeptets = measureGsm7Septets(text);
  if (gsmSeptets !== null) {
    return {
      length: gsmSeptets,
      limit: SMS_LIMIT,
      encoding: 'GSM-7',
      exceedsSingleSegment: gsmSeptets > SMS_LIMIT,
    };
  }
  return {
    length: text.length,
    limit: UNICODE_SMS_LIMIT,
    encoding: 'UCS-2',
    exceedsSingleSegment: text.length > UNICODE_SMS_LIMIT,
  };
}

export function splitGraphemesFallback(text: string): string[] {
  const clusters: string[] = [];
  let joinNext = false;

  for (const ch of Array.from(text)) {
    if (clusters.length === 0) {
      clusters.push(ch);
      joinNext = ch === JOINER_CHAR || ch === INDIC_VIRAMA;
      continue;
    }

    if (joinNext || ch === JOINER_CHAR || CONTINUATION_RE.test(ch)) {
      clusters[clusters.length - 1] += ch;
      joinNext = ch === JOINER_CHAR || ch === INDIC_VIRAMA;
    } else {
      clusters.push(ch);
      joinNext = false;
    }
  }

  return clusters;
}

function splitGraphemes(text: string): string[] {
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return [...segmenter.segment(text)].map((part) => part.segment);
  }
  return splitGraphemesFallback(text);
}

function measureClusterCost(cluster: string, encoding: 'GSM-7' | 'UCS-2'): number {
  if (encoding === 'GSM-7') {
    return measureGsm7Septets(cluster) ?? cluster.length;
  }
  return cluster.length;
}

/** Truncates without splitting Unicode code points, combining marks, variation selectors, or joined sequences. */
export function truncateGraphemeSafe(
  text: string,
  maxUnits: number,
  encoding: 'GSM-7' | 'UCS-2' = 'UCS-2',
  clusters: string[] = splitGraphemes(text),
): string {
  const totalCost = encoding === 'GSM-7' ? (measureGsm7Septets(text) ?? text.length) : text.length;
  if (totalCost <= maxUnits) return text;
  const suffix = '...';
  if (maxUnits <= suffix.length) return '';
  const budget = maxUnits - suffix.length;
  let result = '';
  let used = 0;
  for (const grapheme of clusters) {
    const cost = measureClusterCost(grapheme, encoding);
    if (used + cost > budget) break;
    result += grapheme;
    used += cost;
  }
  return `${result.trimEnd()}${suffix}`;
}

/** Builds the ready-to-send message for one channel in the chosen tone and language. */

/** Builds the ready-to-send message for one channel in the chosen tone. */
 main
export function formatStatusPing(
  d: PingDetails,
  format: PingFormat,
  tone: PingTone,
 feat/195-localized-status-ping
  language: PingLanguage = 'en',
): string {
  const copy = PING_COPY[language];
  const route = `${d.origin} → ${d.destination}`;
  const heading = copy.heading[tone];
  const verdict = copy.verdicts[d.verdict] ?? d.verdict;
  const action = copy.actions[d.action] ?? d.action;

  if (format === 'sms') {
    // "->" instead of "→": keeps English SMS GSM-compatible (160 septets instead of 70 UTF-16 units).
    const core = `${copy.smsPrefix[tone]} ${d.origin}->${d.destination} ${d.travelTime}: ${verdict} (${d.delay}).`;
    const extras = [
      d.departure ? `${copy.leaveLabel} ${d.departure}.` : '',
      d.advisories.length ? `${copy.alertsLabel}: ${d.advisories.length}.` : '',
      action,
    ].filter(Boolean);
    const full = [core, ...extras].join(' ');
    const normalized = language === 'en' ? full.replace(/—/g, '-') : full;
    const fullInfo = getSmsSegmentInfo(normalized, language);
    if (!fullInfo.exceedsSingleSegment) return normalized;

    // Preserve station names, travel time, and delay values intact even when core alone exceeds a segment.
    const normalizedCore = language === 'en' ? core.replace(/—/g, '-') : core;
    const coreUnits = fullInfo.encoding === 'GSM-7'
      ? (measureGsm7Septets(normalizedCore) ?? normalizedCore.length)
      : normalizedCore.length;
    if (coreUnits >= fullInfo.limit) {
      return normalizedCore;
    }

    const tail = normalized.slice(normalizedCore.length);
    const remaining = fullInfo.limit - coreUnits;
    const trimmedTail = remaining > 4 ? truncateGraphemeSafe(tail, remaining, fullInfo.encoding) : '';
    return trimmedTail.length > 3 ? `${normalizedCore}${trimmedTail}` : normalizedCore;

  locale: SupportedLocale = 'en-IN',
): string {
  const route = `${d.origin} → ${d.destination}`;
  const formal = tone === 'formal';
  const heading = formal ? 'Commute advisory' : 'Commute heads-up';
  const travelTime = formatLocalizedTime(d.travelTime, locale) || d.travelTime;
  const departure = d.departure ? (formatLocalizedTime(d.departure, locale) || d.departure) : undefined;
  const alertCount = formatLocalizedNumber(d.advisories.length, locale);

  if (format === 'sms') {
    // "->" instead of "→": one non-GSM character shrinks an SMS segment to 70.
    const text = [
      `${formal ? 'Advisory' : 'FYI'} ${d.origin}->${d.destination} ${travelTime}: ${d.verdict} (${d.delay}).`,
      departure ? `Leave ${departure}.` : '',
      d.advisories.length ? `Alerts: ${alertCount}.` : '',
      d.action,
    ].filter(Boolean).join(' ').replace(/—/g, '-');
    const unicode = usesUnicodeSms(text, locale);
    const limit = unicode ? UNICODE_SMS_LIMIT : SMS_LIMIT;
    return truncateSms(text, limit, unicode);
 main
  }

  if (format === 'slack') {
    return [
      `:train: *${heading}: ${route}*`,
 feat/195-localized-status-ping
      `• *${copy.timeLabel}:* ${d.travelTime}`,
      `• *${copy.statusLabel}:* ${verdict} (${d.delay})`,
      `• *${copy.actionLabel[tone]}:* ${action}`,
      ...(d.departure ? [`• *${copy.departureLabel}:* ${d.departure}`] : []),
      ...d.advisories.map((a) => `• *${copy.advisoryLabel}:* ${a}`),

      `• *Time:* ${travelTime}`,
      `• *Status:* ${d.verdict} (${d.delay})`,
      `• *${formal ? 'Recommended action' : 'Plan'}:* ${d.action}`,
      ...(departure ? [`• *Departure:* ${departure}`] : []),
      ...d.advisories.map((a) => `• *Advisory:* ${a}`),
 main
    ].join('\n');
  }

  return [
    `🚆 *${heading}*`,
 feat/195-localized-status-ping
    `📍 ${copy.atConnector(route, d.travelTime)}`,
    `⏱️ *${verdict}* (${d.delay})`,
    `✅ ${copy.whatsappActionPrefix[tone]}${action}`,
    ...(d.departure ? [`🕒 ${copy.departureLabel}: ${d.departure}`] : []),

    `📍 ${route} at ${travelTime}`,
    `⏱️ *${d.verdict}* (${d.delay})`,
    `✅ ${formal ? 'Recommended action: ' : ''}${d.action}`,
    ...(departure ? [`🕒 Departure: ${departure}`] : []),
 main
    ...d.advisories.map((a) => `⚠️ ${a}`),
  ].join('\n');
}
