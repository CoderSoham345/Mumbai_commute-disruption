
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

 feat/196-hinglish-status-pings
import { formatLocalizedNumber, formatLocalizedTime, type SupportedLocale } from './localeFormat';

import {
  formatLocalizedTime,
  type SupportedLocale,
} from './localeFormat';
 main

export type PingTone = 'casual' | 'formal' | 'hinglish';
export type PingFormat = 'whatsapp' | 'slack' | 'sms';
export type PingLanguage = 'en' | 'mr' | 'hi';

export const SMS_LIMIT = 160;
export const UNICODE_SMS_LIMIT = 70;

// 3GPP TS 23.038 GSM-7 default alphabet (1 septet each; excludes 0x1B ESC prefix).
const GSM7_BASIC = new Set(
  '@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !"#¤%&\'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà'
);

// 3GPP TS 23.038 GSM-7 extension table (2 septets each).
const GSM7_EXTENDED = new Set('^{}\\[~]|€\f');

const INDIC_VIRAMA = '\u094D';
const JOINER_CHAR = '\u200D';
const CONTINUATION_RE = /[\p{M}\p{Variation_Selector}\p{Emoji_Modifier}]/u;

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

export interface SmsSegmentInfo {
  length: number;
  limit: number;
  encoding: 'GSM-7' | 'UCS-2';
  exceedsSingleSegment: boolean;
}

interface PingCopy {
  heading: Record<Exclude<PingTone, 'hinglish'>, string>;
  smsPrefix: Record<Exclude<PingTone, 'hinglish'>, string>;
  timeLabel: string;
  statusLabel: string;
  actionLabel: Record<Exclude<PingTone, 'hinglish'>, string>;
  whatsappActionPrefix: Record<Exclude<PingTone, 'hinglish'>, string>;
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
    heading: {
      casual: 'Commute heads-up',
      formal: 'Commute advisory',
    },
    smsPrefix: {
      casual: 'FYI',
      formal: 'Advisory',
    },
    timeLabel: 'Time',
    statusLabel: 'Status',
    actionLabel: {
      casual: 'Plan',
      formal: 'Recommended action',
    },
    whatsappActionPrefix: {
      casual: '',
      formal: 'Recommended action: ',
    },
    departureLabel: 'Departure',
    advisoryLabel: 'Advisory',
    alertsLabel: 'Alerts',
    leaveLabel: 'Leave',
    atConnector: (route, time) => `${route} at ${time}`,
    verdicts: {},
    actions: {},
  },

  mr: {
    heading: {
      casual: 'प्रवास अपडेट',
      formal: 'प्रवास सूचना',
    },
    smsPrefix: {
      casual: 'माहितीसाठी',
      formal: 'सूचना',
    },
    timeLabel: 'वेळ',
    statusLabel: 'स्थिती',
    actionLabel: {
      casual: 'पर्याय',
      formal: 'शिफारस केलेली कृती',
    },
    whatsappActionPrefix: {
      casual: '',
      formal: 'शिफारस केलेली कृती: ',
    },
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
      'Consider Fast Local or a BEST alternative.':
        'फास्ट लोकल किंवा बेस्ट बस पर्यायाचा विचार करा.',
      'Fast track blocked — divert to Slow line or BEST alternative.':
        'फास्ट मार्ग बंद — स्लो लोकल किंवा बेस्ट बस पर्याय वापरा.',
    },
  },

  hi: {
    heading: {
      casual: 'यात्रा अपडेट',
      formal: 'यात्रा सूचना',
    },
    smsPrefix: {
      casual: 'जानकारी के लिए',
      formal: 'सूचना',
    },
    timeLabel: 'समय',
    statusLabel: 'स्थिति',
    actionLabel: {
      casual: 'योजना',
      formal: 'सुझाई गई कार्रवाई',
    },
    whatsappActionPrefix: {
      casual: '',
      formal: 'सुझाई गई कार्रवाई: ',
    },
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
      'Consider Fast Local or a BEST alternative.':
        'फास्ट लोकल या बेस्ट बस विकल्प पर विचार करें.',
      'Fast track blocked — divert to Slow line or BEST alternative.':
        'फास्ट ट्रैक बंद — स्लो लोकल या बेस्ट बस विकल्प अपनाएं.',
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

export function getSmsSegmentInfo(
  text: string,
  _language: PingLanguage = 'en',
): SmsSegmentInfo {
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
    const segmenter = new Intl.Segmenter(undefined, {
      granularity: 'grapheme',
    });

    return [...segmenter.segment(text)].map((part) => part.segment);
  }

  return splitGraphemesFallback(text);
}

function measureClusterCost(
  cluster: string,
  encoding: 'GSM-7' | 'UCS-2',
): number {
  if (encoding === 'GSM-7') {
    return measureGsm7Septets(cluster) ?? cluster.length;
  }

  return cluster.length;
}

/**
 * Truncates without splitting Unicode code points, combining marks,
 * variation selectors, or joined sequences.
 */
export function truncateGraphemeSafe(
  text: string,
  maxUnits: number,
  encoding: 'GSM-7' | 'UCS-2' = 'UCS-2',
  clusters: string[] = splitGraphemes(text),
): string {
  const totalCost =
    encoding === 'GSM-7'
      ? (measureGsm7Septets(text) ?? text.length)
      : text.length;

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

 feat/196-hinglish-status-pings
function hinglishStatus(verdict: string): string {
  switch (verdict) {
    case 'NO IMPACT': return 'Route clear hai';
    case 'MINOR DELAY': return 'Thoda delay hai';
    case 'REROUTE NEEDED': return 'Dusra route lena padega';
    default: return verdict;
  }
}


 main
/** Builds the ready-to-send message for one channel in the chosen tone and language. */
export function formatStatusPing(
  d: PingDetails,
  format: PingFormat,
  tone: PingTone,
 feat/196-hinglish-status-pings
  selection: PingLanguage | SupportedLocale = 'en',
): string {
  // Locale callers request formatted times. Language-only callers supply display-ready times.
  const language = selection === 'hi-IN' ? 'hi' : selection === 'mr-IN' ? 'mr' : selection === 'en-IN' ? 'en' : selection;
  const locale = selection === 'en' || selection === 'mr' || selection === 'hi' ? undefined : selection;
  if (locale) {
    d = {
      ...d,
      travelTime: formatLocalizedTime(d.travelTime, locale) || d.travelTime,
      departure: d.departure ? formatLocalizedTime(d.departure, locale) || d.departure : undefined,
    };
  }

  languageOrLocale: PingLanguage | SupportedLocale = 'en',
): string {
  const isLocale =
    languageOrLocale === 'en-IN' ||
    languageOrLocale === 'mr-IN' ||
    languageOrLocale === 'hi-IN';

  const language: PingLanguage = isLocale
    ? languageOrLocale.slice(0, 2) as PingLanguage
    : languageOrLocale;

  const locale: SupportedLocale | undefined = isLocale
    ? languageOrLocale as SupportedLocale
    : undefined;

 main
  const copy = PING_COPY[language];

  const travelTime = locale
    ? formatLocalizedTime(d.travelTime, locale) || d.travelTime
    : d.travelTime;

  const departure = d.departure
    ? locale
      ? formatLocalizedTime(d.departure, locale) || d.departure
      : d.departure
    : undefined;

  const route = `${d.origin} → ${d.destination}`;
  if (tone === 'hinglish') {
    const status = `${hinglishStatus(d.verdict)} (${d.delay})`;
    const departure = d.departure ? `${d.departure} ko niklo.` : '';
    if (format === 'sms') {
      // Keep complete timings and route codes. Drop optional text as a unit.
      const summary = `${d.origin}->${d.destination} ${d.travelTime}: ${status}.`;
      const parts = [summary, departure, d.action.replace(/—/g, '-')].filter(Boolean);
      while (parts.length > 1 && getSmsSegmentInfo(parts.join(' ')).exceedsSingleSegment) parts.pop();
      const text = parts.join(' ');
      if (!getSmsSegmentInfo(text).exceedsSingleSegment) return text;
      const fallback = `${d.travelTime}: ${status}.`;
      const { limit, encoding } = getSmsSegmentInfo(fallback);
      return truncateGraphemeSafe(fallback, limit, encoding);
    }
    const slack = format === 'slack';
    return [
      `${slack ? ':train:' : '🚆'} *${route}* | ${d.travelTime}`,
      `${slack ? '•' : '⏱️'} ${status}`,
      `${slack ? '•' : '✅'} *Ab kya karein?* ${d.action}`,
      ...(departure ? [`${slack ? '•' : '🕒'} ${departure}`] : []),
      ...d.advisories.map((a) => `${slack ? '•' : '⚠️'} *Dhyaan rahe:* ${a}`),
    ].join('\n');
  }

  const heading = copy.heading[tone];
  const verdict = copy.verdicts[d.verdict] ?? d.verdict;
  const action = copy.actions[d.action] ?? d.action;

  if (format === 'sms') {
    const core = `${copy.smsPrefix[tone]} ${d.origin}->${d.destination} ${travelTime}: ${verdict} (${d.delay}).`;

    const extras = [
 feat/196-hinglish-status-pings
      d.departure ? `${copy.leaveLabel} ${d.departure}.` : '',
      d.advisories.length ? `${copy.alertsLabel}: ${formatLocalizedNumber(d.advisories.length, locale ?? 'en-IN')}.` : '',

      departure ? `${copy.leaveLabel} ${departure}.` : '',
      d.advisories.length
        ? `${copy.alertsLabel}: ${d.advisories.length}.`
        : '',
 main
      action,
    ].filter(Boolean);

    const full = [core, ...extras].join(' ');
    const normalized =
      language === 'en' ? full.replace(/—/g, '-') : full;

    const fullInfo = getSmsSegmentInfo(normalized, language);

    if (!fullInfo.exceedsSingleSegment) return normalized;

    const normalizedCore =
      language === 'en' ? core.replace(/—/g, '-') : core;

    const coreUnits =
      fullInfo.encoding === 'GSM-7'
        ? (measureGsm7Septets(normalizedCore) ?? normalizedCore.length)
        : normalizedCore.length;

    if (coreUnits >= fullInfo.limit) {
      return normalizedCore;
    }

    const tail = normalized.slice(normalizedCore.length);
    const remaining = fullInfo.limit - coreUnits;
 feat/196-hinglish-status-pings
    const trimmedTail = remaining > 4 ? truncateGraphemeSafe(tail, remaining, fullInfo.encoding) : '';
    return trimmedTail.length > 3 ? `${normalizedCore}${trimmedTail}` : normalizedCore;


    const trimmedTail =
      remaining > 4
        ? truncateGraphemeSafe(tail, remaining, fullInfo.encoding)
        : '';

    return trimmedTail.length > 3
      ? `${normalizedCore}${trimmedTail}`
      : normalizedCore;
 main
  }

  if (format === 'slack') {
    return [
      `:train: *${heading}: ${route}*`,
 feat/196-hinglish-status-pings
      `• *${copy.timeLabel}:* ${d.travelTime}`,
      `• *${copy.statusLabel}:* ${verdict} (${d.delay})`,
      `• *${copy.actionLabel[tone]}:* ${action}`,
      ...(d.departure ? [`• *${copy.departureLabel}:* ${d.departure}`] : []),
      ...d.advisories.map((a) => `• *${copy.advisoryLabel}:* ${a}`),

      `• *${copy.timeLabel}:* ${travelTime}`,
      `• *${copy.statusLabel}:* ${verdict} (${d.delay})`,
      `• *${copy.actionLabel[tone]}:* ${action}`,
      ...(departure
        ? [`• *${copy.departureLabel}:* ${departure}`]
        : []),
      ...d.advisories.map(
        (a) => `• *${copy.advisoryLabel}:* ${a}`,
      ),
 main
    ].join('\n');
  }

  return [
    `🚆 *${heading}*`,
 feat/196-hinglish-status-pings
    `📍 ${copy.atConnector(route, d.travelTime)}`,
    `⏱️ *${verdict}* (${d.delay})`,
    `✅ ${copy.whatsappActionPrefix[tone]}${action}`,
    ...(d.departure ? [`🕒 ${copy.departureLabel}: ${d.departure}`] : []),

    `📍 ${copy.atConnector(route, travelTime)}`,
    `⏱️ *${verdict}* (${d.delay})`,
    `✅ ${copy.whatsappActionPrefix[tone]}${action}`,
    ...(departure
      ? [`🕒 ${copy.departureLabel}: ${departure}`]
      : []),
 main
    ...d.advisories.map((a) => `⚠️ ${a}`),
  ].join('\n');
}