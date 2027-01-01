import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {
  formatStatusPing,
  getSmsLimit,
  getSmsSegmentInfo,
  measureGsm7Septets,
  SMS_LIMIT,
  splitGraphemesFallback,
  truncateGraphemeSafe,
  UNICODE_SMS_LIMIT,
  type PingDetails,
  type PingLanguage,
  type PingTone,
} from '../src/utils/statusPing';
import { StatusPingView } from '../src/components/StatusPingView';
import type { AnalysisResult } from '../src/types/commute';

const details: PingDetails = {
  origin: 'Bhandup',
  destination: 'CSMT',
  travelTime: '12:30 PM',
  verdict: 'Disrupted',
  delay: '+15m',
  action: 'Consider Fast Local or a BEST alternative.',
  departure: '01:00 PM',
  advisories: ['Central line block Thane to Kurla'],
};

test('WhatsApp uses bold and emoji line markers', () => {
  const lines = formatStatusPing(details, 'whatsapp', 'casual').split('\n');
  assert.equal(lines[0], '🚆 *Commute heads-up*');
  assert.ok(lines.every((line) => /^\p{Extended_Pictographic}/u.test(line)));
  assert.ok(lines.includes('⚠️ Central line block Thane to Kurla'));
});

test('Slack uses mrkdwn bullets and keeps the tone', () => {
  const [head, ...rest] = formatStatusPing(details, 'slack', 'formal').split('\n');
  assert.equal(head, ':train: *Commute advisory: Bhandup → CSMT*');
  assert.ok(rest.every((line) => line.startsWith('• *')));
  assert.ok(rest.includes('• *Departure:* 01:00 PM'));
});

test('SMS stays within one segment, however long the input', () => {
  const short = formatStatusPing(details, 'sms', 'casual');
  assert.match(short, /^FYI Bhandup->CSMT 12:30 PM: Disrupted/);
  assert.ok(short.length <= SMS_LIMIT);

  const long = formatStatusPing({ ...details, action: 'Take the bus. '.repeat(30) }, 'sms', 'formal');
  assert.equal(long.length <= SMS_LIMIT, true);
  assert.ok(long.startsWith('Advisory '));
  assert.ok(long.endsWith('...'));
});

test('optional departure and advisories are left out', () => {
  const text = formatStatusPing({ ...details, departure: undefined, advisories: [] }, 'whatsapp', 'formal');
  assert.doesNotMatch(text, /Departure|⚠️/);
});

test('localizes WhatsApp, Slack, and SMS templates for en, mr, and hi across both tones', () => {
  const knownDetails: PingDetails = {
    origin: 'Bhandup',
    destination: 'CSMT',
    travelTime: '12:30 PM',
    verdict: 'REROUTE NEEDED',
    delay: '+25m',
    action: 'Consider Fast Local or a BEST alternative.',
    departure: '01:00 PM',
    advisories: ['Central line block Thane to Kurla'],
  };

  const expectations: Record<PingLanguage, Record<Exclude<PingTone, 'hinglish'>, { heading: string; smsStart: string }>> = {
    en: {
      casual: { heading: 'Commute heads-up', smsStart: 'FYI ' },
      formal: { heading: 'Commute advisory', smsStart: 'Advisory ' },
    },
    mr: {
      casual: { heading: 'प्रवास अपडेट', smsStart: 'माहितीसाठी ' },
      formal: { heading: 'प्रवास सूचना', smsStart: 'सूचना ' },
    },
    hi: {
      casual: { heading: 'यात्रा अपडेट', smsStart: 'जानकारी के लिए ' },
      formal: { heading: 'यात्रा सूचना', smsStart: 'सूचना ' },
    },
  };

  for (const lang of ['en', 'mr', 'hi'] as const) {
    for (const tone of ['casual', 'formal'] as const) {
      const wa = formatStatusPing(knownDetails, 'whatsapp', tone, lang);
      const slack = formatStatusPing(knownDetails, 'slack', tone, lang);
      const sms = formatStatusPing(knownDetails, 'sms', tone, lang);

      assert.ok(wa.startsWith(`🚆 *${expectations[lang][tone].heading}*`));
      assert.ok(slack.startsWith(`:train: *${expectations[lang][tone].heading}: Bhandup → CSMT*`));
      assert.ok(sms.startsWith(expectations[lang][tone].smsStart));

      // Dynamic commute data is always preserved verbatim.
      for (const msg of [wa, slack, sms]) {
        assert.match(msg, /Bhandup/);
        assert.match(msg, /CSMT/);
        assert.match(msg, /12:30 PM/);
        assert.match(msg, /\+25m/);
      }

      // Arbitrary advisory source text is preserved verbatim (never falsely translated).
      assert.ok(wa.includes('⚠️ Central line block Thane to Kurla'));
      assert.ok(slack.includes('Central line block Thane to Kurla'));
    }
  }

  // Known verdicts & actions map in Marathi and Hindi.
  assert.match(formatStatusPing(knownDetails, 'whatsapp', 'formal', 'mr'), /पर्यायी मार्ग आवश्यक/);
  assert.match(formatStatusPing(knownDetails, 'whatsapp', 'formal', 'mr'), /फास्ट लोकल किंवा बेस्ट बस पर्यायाचा विचार करा/);
  assert.match(formatStatusPing(knownDetails, 'whatsapp', 'formal', 'hi'), /वैकल्पिक मार्ग आवश्यक/);
  assert.match(formatStatusPing(knownDetails, 'whatsapp', 'formal', 'hi'), /फास्ट लोकल या बेस्ट बस विकल्प पर विचार करें/);

  // Unknown actions and verdicts fall back cleanly to source content.
  const custom = formatStatusPing(
    { ...knownDetails, verdict: 'Custom Status', action: 'Take metro line 1.' },
    'whatsapp',
    'casual',
    'hi',
  );
  assert.match(custom, /Custom Status/);
  assert.match(custom, /Take metro line 1\./);
});

test('SMS limits distinguish GSM-7 (160) from Unicode (70) and truncate safely without splitting Devanagari', () => {
  assert.equal(getSmsLimit('en'), SMS_LIMIT);
  assert.equal(getSmsLimit('mr'), UNICODE_SMS_LIMIT);
  assert.equal(getSmsLimit('hi'), UNICODE_SMS_LIMIT);

  // Marathi with long action truncates cleanly within 70 UTF-16 code units without lone surrogates or dangling virama.
  const mrLong = formatStatusPing(
    {
      origin: 'Bhandup',
      destination: 'CSMT',
      travelTime: '12:30 PM',
      verdict: 'NO IMPACT',
      delay: '0m',
      action: 'प्रवास सुरू ठेवण्यासाठी कृपया पर्यायी मार्ग आणि वेळापत्रक तपासा. '.repeat(4),
      advisories: [],
    },
    'sms',
    'formal',
    'mr',
  );
  assert.ok(mrLong.length <= UNICODE_SMS_LIMIT);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(mrLong));
  assert.match(mrLong, /Bhandup->CSMT 12:30 PM/);
  assert.match(mrLong, /\(0m\)/);
  assert.equal(getSmsSegmentInfo(mrLong, 'mr').encoding, 'UCS-2');
  assert.equal(getSmsSegmentInfo(mrLong, 'mr').exceedsSingleSegment, false);

  // When station names and core data alone exceed 70 UTF-16 code units, keep data intact and report exceedsSingleSegment.
  const overlongCore = formatStatusPing(
    {
      origin: 'Andheri Station (E) Agarkar Chowk',
      destination: 'Bhandup Station (W)',
      travelTime: '09:15 AM',
      verdict: 'REROUTE NEEDED',
      delay: '+25m',
      action: 'Consider Fast Local or a BEST alternative.',
      advisories: [],
    },
    'sms',
    'casual',
    'hi',
  );
  assert.match(overlongCore, /Andheri Station \(E\) Agarkar Chowk->Bhandup Station \(W\)/);
  assert.match(overlongCore, /09:15 AM/);
  assert.match(overlongCore, /\+25m/);
  const overInfo = getSmsSegmentInfo(overlongCore, 'hi');
  assert.equal(overInfo.limit, UNICODE_SMS_LIMIT);
  assert.equal(overInfo.encoding, 'UCS-2');
  assert.equal(overInfo.exceedsSingleSegment, true);
});

test('StatusPingView switches languages, preserves edits until selector change, and copies exact displayed text', async () => {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', { pretendToBeVisual: true });
  const { window } = dom;
  const copiedTexts: string[] = [];
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    navigator: globalThis.navigator,
    act: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };

  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: {
      userAgent: window.navigator.userAgent,
      clipboard: {
        writeText: async (text: string) => {
          copiedTexts.push(text);
        },
      },
    },
  });

  const sampleResult: AnalysisResult = {
    verdict: 'REROUTE NEEDED',
    estimatedDelay: '+25m',
    matchedCount: 1,
    filteredCount: 0,
    explanation: '1 advisory matches the route and departure window.',
    alternativeAction: 'Consider Fast Local or a BEST alternative.',
    matchedAlerts: [
      {
        id: 'adv-1',
        rawText: 'Block between Matunga and Mulund',
        corridor: 'Central',
        severity: 'Block',
        affectedSegment: { from: 'Matunga', to: 'Mulund' },
        timeWindow: { start: '11:05 AM', end: '03:55 PM', isSpecified: true },
        summary: 'Block between Matunga and Mulund',
        isRelevant: true,
        matchReason: 'Matches route',
      },
    ],
    filteredAlerts: [],
    schedules: [],
    mapAlerts: [],
    timeShifts: [],
    reroutes: [],
    statusPingMessage: { casual: '', formal: '' },
    engineMode: 'Client Preview',
  };

  const { createRoot } = await import('react-dom/client');
  const container = window.document.getElementById('root')!;
  const root = createRoot(container);

  const clickButton = async (label: string) => {
    const btn = [...container.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    assert.ok(btn, `expected button "${label}"`);
    await act(async () => {
      btn.click();
    });
  };

  try {
    await act(async () => {
      root.render(
        React.createElement(StatusPingView, {
          analysisResult: sampleResult,
          origin: 'Bhandup',
          destination: 'CSMT',
          travelTime: '12:30 PM',
          selectedTimeShift: null,
        }),
      );
    });

    const textarea = container.querySelector('#status-ping-preview') as HTMLTextAreaElement;
    assert.ok(textarea);
    assert.match(textarea.value, /Commute heads-up/);

    // Switch to Marathi and verify immediate update.
    await clickButton('मराठी');
    assert.match(textarea.value, /प्रवास अपडेट/);
    assert.match(textarea.value, /पर्यायी मार्ग आवश्यक/);

    // Switch to Hindi + Formal and verify immediate update.
    await clickButton('हिन्दी');
    await clickButton('Formal / Work');
    assert.match(textarea.value, /यात्रा सूचना/);
    assert.match(textarea.value, /सुझाई गई कार्रवाई/);

    // Manually edit the preview and copy -> exact edited text must be copied.
    const edited = 'Custom note for team: Bhandup to CSMT delayed +25m.';
    const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => {
      nativeSetter.call(textarea, edited);
      textarea.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    assert.equal(textarea.value, edited);

    await clickButton('Copy Status Ping');
    assert.equal(copiedTexts.at(-1), edited);

    // Changing format resets to generated template and shows Unicode SMS counter.
    await clickButton('Compact SMS');
    assert.match(textarea.value, /^सूचना Bhandup->CSMT 12:30 PM:/);
    assert.match(container.textContent ?? '', /Unicode SMS/);

    // Copy copies the currently displayed SMS text verbatim.
    const currentSms = textarea.value;
    const copyBtn = [...container.querySelectorAll('button')].find((b) =>
      /Copy Status Ping|Copied to Clipboard!/.test(b.textContent ?? ''),
    );
    assert.ok(copyBtn);
    await act(async () => {
      copyBtn.click();
    });
    assert.equal(copiedTexts.at(-1), currentSms);
  } finally {
    await act(async () => {
      root.unmount();
    });
    globalThis.window = previous.window;
    globalThis.document = previous.document;
    globalThis.Node = previous.Node;
    Object.defineProperty(globalThis, 'navigator', {
      configurable: true,
      value: previous.navigator,
    });
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = previous.act;
    window.close();
  }
});

test('GSM-7 septet measurement handles basic alphabet, extension characters, and non-GSM English messages', () => {
  // GSM-7 basic alphabet characters count as 1 septet each.
  const basic = 'AURA £10 @ Dadar! éñü';
  assert.equal(measureGsm7Septets(basic), basic.length);
  assert.deepEqual(getSmsSegmentInfo(basic, 'en'), {
    length: basic.length,
    limit: SMS_LIMIT,
    encoding: 'GSM-7',
    exceedsSingleSegment: false,
  });

  // GSM-7 extension table characters count as 2 septets each.
  const extChars = '{}[]\\~|€';
  assert.equal(extChars.length, 8);
  assert.equal(measureGsm7Septets(extChars), 16);
  const extBoundary = 'a'.repeat(158) + '€';
  assert.deepEqual(getSmsSegmentInfo(extBoundary, 'en'), {
    length: 160,
    limit: SMS_LIMIT,
    encoding: 'GSM-7',
    exceedsSingleSegment: false,
  });
  const extOverflow = 'a'.repeat(159) + '€';
  assert.equal(extOverflow.length, 160);
  assert.deepEqual(getSmsSegmentInfo(extOverflow, 'en'), {
    length: 161,
    limit: SMS_LIMIT,
    encoding: 'GSM-7',
    exceedsSingleSegment: true,
  });

  // English message packed with GSM-7 extension chars truncates strictly by 160-septet budget.
  const extSms = formatStatusPing(
    {
      origin: 'Bhandup',
      destination: 'CSMT',
      travelTime: '12:30 PM',
      verdict: 'NO IMPACT',
      delay: '0m',
      action: '{[€~|\\]}'.repeat(25),
      advisories: [],
    },
    'sms',
    'casual',
    'en',
  );
  const extSmsInfo = getSmsSegmentInfo(extSms, 'en');
  assert.equal(extSmsInfo.encoding, 'GSM-7');
  assert.ok(extSmsInfo.length <= SMS_LIMIT, `expected <= ${SMS_LIMIT} septets, got ${extSmsInfo.length}`);
  assert.equal(extSmsInfo.exceedsSingleSegment, false);

  // English message containing non-GSM Unicode characters switches to UCS-2 (70 UTF-16 code units).
  const enUnicode = 'FYI Bhandup → CSMT 12:30 PM: NO IMPACT (0m).';
  assert.equal(measureGsm7Septets(enUnicode), null);
  assert.deepEqual(getSmsSegmentInfo(enUnicode, 'en'), {
    length: enUnicode.length,
    limit: UNICODE_SMS_LIMIT,
    encoding: 'UCS-2',
    exceedsSingleSegment: false,
  });

  const enUnicodeOver = formatStatusPing(
    {
      origin: 'Bhandup',
      destination: 'CSMT',
      travelTime: '12:30 PM',
      verdict: 'NO IMPACT',
      delay: '0m',
      action: 'Use metro 🚇 '.repeat(6),
      advisories: [],
    },
    'sms',
    'casual',
    'en',
  );
  assert.equal(measureGsm7Septets(enUnicodeOver), null);
  const enUnicodeInfo = getSmsSegmentInfo(enUnicodeOver, 'en');
  assert.equal(enUnicodeInfo.encoding, 'UCS-2');
  assert.equal(enUnicodeInfo.limit, UNICODE_SMS_LIMIT);
  assert.ok(enUnicodeInfo.length <= UNICODE_SMS_LIMIT);

  // Supplementary-plane characters count as 2 UTF-16 code units in UCS-2.
  const exact70 = 'a'.repeat(68) + '🚆';
  assert.equal(exact70.length, 70);
  assert.deepEqual(getSmsSegmentInfo(exact70, 'en'), {
    length: 70,
    limit: UNICODE_SMS_LIMIT,
    encoding: 'UCS-2',
    exceedsSingleSegment: false,
  });
  const over70 = 'a'.repeat(69) + '🚆';
  assert.equal(over70.length, 71);
  assert.deepEqual(getSmsSegmentInfo(over70, 'en'), {
    length: 71,
    limit: UNICODE_SMS_LIMIT,
    encoding: 'UCS-2',
    exceedsSingleSegment: true,
  });
});

test('grapheme fallback preserves Devanagari combining marks, variation selectors, ZWJ sequences, and surrogate pairs', () => {
  // Devanagari virama conjunct + matra stays grouped with its cluster.
  assert.deepEqual(splitGraphemesFallback('प्रवास'), ['प्र', 'वा', 'स']);
  // Latin combining mark stays attached to base character.
  assert.deepEqual(splitGraphemesFallback('cafe\u0301'), ['c', 'a', 'f', 'e\u0301']);
  // Variation selector stays attached.
  assert.deepEqual(splitGraphemesFallback('⚠️!'), ['⚠️', '!']);
  // ZWJ sequence stays intact as one cluster.
  assert.deepEqual(splitGraphemesFallback('👨\u200D💻ok'), ['👨\u200D💻', 'o', 'k']);
  // Supplementary-plane character never splits its surrogate pair.
  assert.deepEqual(splitGraphemesFallback('🚆A'), ['🚆', 'A']);

  const devanagari = 'प्रवास सूचना';
  // maxUnits=9 -> budget=6 fits 'प्र' (3) + 'वा' (2) + 'स' (1) = 6 -> 'प्रवास...'
  assert.equal(truncateGraphemeSafe(devanagari, 9, 'UCS-2', splitGraphemesFallback(devanagari)), 'प्रवास...');
  // maxUnits=8 -> budget=5 fits 'प्र' (3) + 'वा' (2) = 5 -> 'प्रवा...'
  assert.equal(truncateGraphemeSafe(devanagari, 8, 'UCS-2', splitGraphemesFallback(devanagari)), 'प्रवा...');
  // maxUnits=7 -> budget=4 drops 'वा' (2) as a whole cluster without leaving orphaned 'व'
  assert.equal(truncateGraphemeSafe(devanagari, 7, 'UCS-2', splitGraphemesFallback(devanagari)), 'प्र...');

  const emojiText = '🚆🚆🚆🚆🚆';
  const truncEmoji = truncateGraphemeSafe(emojiText, 8, 'UCS-2', splitGraphemesFallback(emojiText));
  assert.equal(truncEmoji, '🚆🚆...');
  assert.ok(truncEmoji.length <= 8);
  assert.ok(!/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(truncEmoji));
});

test('overlong core with non-GSM English stays intact and reports overflow', () => {
  const overlong = formatStatusPing(
    {
      origin: 'Andheri Station (E) Agarkar Chowk',
      destination: 'Bhandup Station (W)',
      travelTime: '09:15 AM',
      verdict: 'REROUTE NEEDED ⚠️',
      delay: '+25m',
      action: 'Use metro',
      advisories: [],
    },
    'sms',
    'casual',
    'en',
  );
  assert.match(overlong, /Andheri Station \(E\) Agarkar Chowk->Bhandup Station \(W\)/);
  assert.match(overlong, /09:15 AM/);
  assert.match(overlong, /\+25m/);
  const info = getSmsSegmentInfo(overlong, 'en');
  assert.equal(info.encoding, 'UCS-2');
  assert.equal(info.limit, UNICODE_SMS_LIMIT);
  assert.equal(info.exceedsSingleSegment, true);
});

test('Hinglish keeps the route, time, delay and advisory codes intact on WhatsApp and Slack', () => {
  for (const format of ['whatsapp', 'slack'] as const) {
    const text = formatStatusPing({
      ...details, verdict: 'MINOR DELAY', advisories: ['BEST A-123 from Dadar'],
    }, format, 'hinglish');
    assert.ok(text.startsWith(format === 'slack' ? ':train:' : '🚆'));
    assert.ok(text.includes('Bhandup → CSMT'));
    assert.ok(text.includes('12:30 PM'));
    assert.ok(text.includes('Thoda delay hai (+15m)'));
    assert.ok(text.includes('01:00 PM ko niklo.'));
    assert.ok(text.includes('BEST A-123 from Dadar'));
  }
});

test('Hinglish SMS keeps whole route codes and timings when the action is long', () => {
  const trip = { ...details, verdict: 'REROUTE NEEDED', action: 'BEST A-123 try karo.' };
  const sms = formatStatusPing(trip, 'sms', 'hinglish');
  assert.ok(sms.includes('Dusra route lena padega'));
  assert.ok(sms.includes('BEST A-123'));
  const long = formatStatusPing({ ...trip, action: trip.action.repeat(20) }, 'sms', 'hinglish');
  assert.equal(long, 'Bhandup->CSMT 12:30 PM: Dusra route lena padega (+15m). 01:00 PM ko niklo.');
  assert.ok(long.length <= SMS_LIMIT);
});

test('Hinglish skips missing details and leaves unfamiliar verdicts unchanged', () => {
  const trip = { ...details, departure: undefined, advisories: [], delay: '0 mins' };
  const text = formatStatusPing({ ...trip, verdict: 'NO IMPACT' }, 'whatsapp', 'hinglish');
  assert.ok(text.includes('Route clear hai (0 mins)'));
  assert.doesNotMatch(text, /niklo|Dhyaan rahe|undefined/);
  assert.ok(formatStatusPing(trip, 'slack', 'hinglish').includes('Disrupted'));
});

test('Hinglish SMS drops a whole action when Unicode or GSM extension characters exceed one segment', () => {
  for (const action of ['🚆'.repeat(15), '^'.repeat(60)]) {
    const message = formatStatusPing({ ...details, action }, 'sms', 'hinglish');
    assert.equal(getSmsSegmentInfo(message).exceedsSingleSegment, false);
    assert.match(message, /Bhandup->CSMT 12:30 PM/);
    assert.doesNotMatch(message, /🚆|\^/);
  }
});
