import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  SUPPORTED_LOCALES,
  detectBrowserLocale,
  getDictionary,
  isSupportedLocale,
  loadStoredLocale,
  resolveInitialLocale,
  saveStoredLocale,
  translate,
} from '../src/i18n';
import { I18nProvider } from '../src/i18n/I18nContext';
import { LanguageSwitcher } from '../src/components/LanguageSwitcher';
import { Navbar } from '../src/components/Navbar';
import { OverviewWorkbench } from '../src/components/OverviewWorkbench';
import { TripPlannerPanel } from '../src/components/TripPlannerPanel';

function collectLeafKeys(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectLeafKeys(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

function withDom<T>(fn: (window: InstanceType<typeof JSDOM>['window']) => Promise<T>): Promise<T> {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: 'http://localhost:3000/',
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const prev = {
    window: globalThis.window,
    document: globalThis.document,
    Node: globalThis.Node,
    act: (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT,
  };
  Object.assign(globalThis, {
    window,
    document: window.document,
    Node: window.Node,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  return fn(window).finally(() => {
    globalThis.window = prev.window;
    globalThis.document = prev.document;
    globalThis.Node = prev.Node;
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = prev.act;
    window.close();
  });
}

test('en, mr, and hi dictionaries have identical key parity and non-empty string values', () => {
  const enKeys = collectLeafKeys(getDictionary('en') as Record<string, unknown>);
  assert.ok(enKeys.length > 0);

  for (const locale of SUPPORTED_LOCALES) {
    const dict = getDictionary(locale) as Record<string, unknown>;
    const localeKeys = collectLeafKeys(dict);
    assert.deepEqual(localeKeys, enKeys, `Key mismatch in ${locale}.json`);
    for (const key of localeKeys) {
      const value = translate(locale, key);
      assert.equal(typeof value, 'string');
      assert.ok(value.trim().length > 0, `Empty translation for "${key}" in ${locale}.json`);
    }
  }
});

test('translate falls back gracefully to English for missing keys and interpolates safely', () => {
  const overrides = {
    en: { sample: { greeting: 'Hello {{name}}', onlyEn: 'English fallback' } },
    mr: { sample: { greeting: 'नमस्कार {{name}}' } },
  };
  assert.equal(translate('mr', 'sample.greeting', { name: 'Mumbai' }, overrides), 'नमस्कार Mumbai');
  assert.equal(translate('mr', 'sample.onlyEn', undefined, overrides), 'English fallback');
  assert.equal(translate('hi', 'sample.doesNotExist', undefined, overrides), 'sample.doesNotExist');

  // Unmatched placeholder stays intact; special replacement tokens and HTML stay literal strings
  const payload = '<img src=x onerror=alert(1)> $& $1';
  assert.equal(
    translate('en', 'sample.greeting', { name: payload }, overrides),
    `Hello ${payload}`,
  );
  assert.equal(translate('en', 'sample.greeting', {}, overrides), 'Hello {{name}}');
});

test('security: blocks prototype-chain lookups and prototype parameter injection', () => {
  const maliciousKeys = [
    '__proto__',
    'constructor',
    'constructor.prototype',
    'constructor.prototype.polluted',
    'toString',
    'hasOwnProperty',
    'valueOf',
    'planner.__proto__.polluted',
  ];
  for (const key of maliciousKeys) {
    assert.equal(translate('en', key), key);
    assert.equal(translate('mr', key), key);
    assert.equal(translate('hi', key), key);
  }

  assert.equal(
    translate('en', 'planner.step2.mins', Object.create(null) as Record<string, string>),
    '{{mins}} mins',
  );
  assert.equal(
    translate('en', 'sample.proto', {}, { en: { sample: { proto: 'val={{toString}}' } } }),
    'val={{toString}}',
  );
});

test('security: isSupportedLocale and storage helpers enforce strict allowlist and never throw', async () => {
  assert.equal(isSupportedLocale('en'), true);
  assert.equal(isSupportedLocale('mr'), true);
  assert.equal(isSupportedLocale('hi'), true);
  for (const invalid of ['fr', 'en-US', '../en', '__proto__', '<script>', '', null, undefined, 42, {}]) {
    assert.equal(isSupportedLocale(invalid), false);
  }

  await withDom(async (window) => {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, '<script>alert(1)</script>');
    assert.equal(loadStoredLocale(), DEFAULT_LOCALE);

    saveStoredLocale('mr');
    assert.equal(loadStoredLocale(), 'mr');

    saveStoredLocale('invalid' as never);
    assert.equal(window.localStorage.getItem(LOCALE_STORAGE_KEY), 'mr');

    // Simulate SecurityError / QuotaExceededError
    Object.defineProperty(window, 'localStorage', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    assert.equal(loadStoredLocale(), DEFAULT_LOCALE);
    assert.doesNotThrow(() => saveStoredLocale('hi'));
  });
});

test('security: i18n source files contain no unsafe DOM sinks or dynamic code execution', () => {
  const files = [
    'src/i18n/index.ts',
    'src/i18n/I18nContext.tsx',
    'src/components/LanguageSwitcher.tsx',
  ];
  for (const rel of files) {
    const content = readFileSync(resolve(process.cwd(), rel), 'utf8');
    assert.doesNotMatch(content, /dangerouslySetInnerHTML|innerHTML|outerHTML|document\.write|\beval\(|new Function/);
  }
});

test('LanguageSwitcher updates navbar tabs immediately and persists selection across remount', async () => {
  await withDom(async (window) => {
    const { createRoot } = await import('react-dom/client');
    const container = window.document.getElementById('root')!;
    const noop = () => {};

    const renderTree = () =>
      React.createElement(
        I18nProvider,
        null,
        React.createElement(Navbar, {
          activeView: 1,
          setActiveView: noop,
          analysisResult: null,
          origin: 'Bhandup',
          destination: 'CSMT',
          travelTime: '12:30 PM',
          weatherMode: 'normal',
          onOpenSettings: noop,
          onOpenDraft: noop,
          corridorHealth: [],
          onSelectCorridor: noop,
        }),
        React.createElement(OverviewWorkbench, {
          origin: 'Bhandup',
          setOrigin: noop,
          destination: 'CSMT',
          setDestination: noop,
          onSwapStations: noop,
          travelTime: '12:30 PM',
          setTravelTime: noop,
          bufferMinutes: 30,
          setBufferMinutes: noop,
          modeFilter: 'All',
          setModeFilter: noop,
          rawAdvisoriesText: '',
          setRawAdvisoriesText: noop,
          analysisResult: null,
          isLoading: false,
          onAnalyze: noop,
          onJumpView: noop,
          selectedTrip: null,
          onSelectTrip: noop,
          weatherMode: 'normal',
          setWeatherMode: noop,
        }),
      );

    const root1 = createRoot(container);
    await act(async () => {
      root1.render(renderTree());
    });

    assert.match(container.textContent!, /Route Workbench/);
    assert.match(container.textContent!, /Run Full Diff Analysis/);

    const mrBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'मराठी')!;
    await act(async () => {
      mrBtn.click();
    });

    assert.equal(window.localStorage.getItem(LOCALE_STORAGE_KEY), 'mr');
    assert.equal(mrBtn.getAttribute('aria-pressed'), 'true');
    assert.match(container.textContent!, /रूट वर्कबेंच/);
    assert.match(container.textContent!, /पूर्ण फरक विश्लेषण चालवा/);

    const hiBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'हिंदी')!;
    await act(async () => {
      hiBtn.click();
    });

    assert.equal(window.localStorage.getItem(LOCALE_STORAGE_KEY), 'hi');
    assert.equal(hiBtn.getAttribute('aria-pressed'), 'true');
    assert.match(container.textContent!, /व्यवधान अंतर और सिम्युलेटर/);
    assert.match(container.textContent!, /पूर्ण अंतर विश्लेषण चलाएं/);

    // Simulate page refresh by unmounting and remounting a fresh root
    await act(async () => {
      root1.unmount();
    });

    const root2 = createRoot(container);
    await act(async () => {
      root2.render(renderTree());
    });

    assert.match(container.textContent!, /इंटरैक्टिव मानचित्र/);
    await act(async () => {
      root2.unmount();
    });
  });
});

test('TripPlannerPanel localizes Step 1 labels, same-station error, and time-format warning in EN/MR/HI', async () => {
  await withDom(async (window) => {
    const { createRoot } = await import('react-dom/client');
    const container = window.document.getElementById('root')!;
    const noop = () => {};

    for (const [locale, expected] of [
      ['en', { origin: 'Origin Station', same: 'Origin and destination stations must be different.', badTime: 'Departure time format looks invalid' }],
      ['mr', { origin: 'प्रारंभ स्थानक', same: 'प्रारंभ आणि गंतव्य स्थानके वेगवेगळी असली पाहिजेत.', badTime: 'निघण्याच्या वेळेचे स्वरूप चुकीचे दिसत आहे' }],
      ['hi', { origin: 'प्रारंभिक स्टेशन', same: 'प्रारंभिक और गंतव्य स्टेशन एक ही नहीं हो सकते।', badTime: 'प्रस्थान समय का प्रारूप सही नहीं लगता' }],
    ] as const) {
      const root = createRoot(container);
      await act(async () => {
        root.render(
          React.createElement(I18nProvider, {
            initialLocale: locale,
            children: React.createElement(TripPlannerPanel, {
              origin: 'Dadar',
              setOrigin: noop,
              destination: 'Dadar',
              setDestination: noop,
              onSwapStations: noop,
              travelTime: '99:99 ZZ',
              setTravelTime: noop,
              bufferMinutes: 30,
              setBufferMinutes: noop,
              modeFilter: 'All',
              setModeFilter: noop,
              schedules: [],
              selectedTrip: null,
              onSelectTrip: noop,
              onLockPlan: noop,
            }),
          }),
        );
      });

      const text = container.textContent ?? '';
      assert.ok(text.includes(expected.origin), `Missing origin label for ${locale}`);
      assert.ok(text.includes(expected.same), `Missing same-station error for ${locale}`);
      assert.ok(text.includes(expected.badTime), `Missing time-format warning for ${locale}`);
      await act(async () => {
        root.unmount();
      });
    }
  });
});

test('LanguageSwitcher renders compact EN | मराठी | हिंदी controls with group semantics', async () => {
  await withDom(async (window) => {
    const { createRoot } = await import('react-dom/client');
    const container = window.document.getElementById('root')!;
    const root = createRoot(container);
    await act(async () => {
      root.render(React.createElement(I18nProvider, null, React.createElement(LanguageSwitcher)));
    });
    const group = container.querySelector('[role="group"]');
    assert.ok(group);
    const buttons = [...group.querySelectorAll('button')];
    assert.deepEqual(
      buttons.map((b) => b.textContent),
      ['EN', 'मराठी', 'हिंदी'],
    );
    assert.deepEqual(
      buttons.map((b) => b.getAttribute('aria-pressed')),
      ['true', 'false', 'false'],
    );
    await act(async () => {
      root.unmount();
    });
  });
});

test('detectBrowserLocale matches supported primary subtags and falls back safely to en', async () => {
  assert.equal(detectBrowserLocale(['mr-IN', 'en-US']), 'mr');
  assert.equal(detectBrowserLocale(['mr']), 'mr');
  assert.equal(detectBrowserLocale(['MR_IN']), 'mr');
  assert.equal(detectBrowserLocale(['hi-IN', 'en-US']), 'hi');
  assert.equal(detectBrowserLocale(['hi']), 'hi');
  assert.equal(detectBrowserLocale(['fr-FR', 'hi-IN']), 'hi');
  assert.equal(detectBrowserLocale(['en-GB', 'mr-IN']), 'en');
  assert.equal(detectBrowserLocale(['fr', 'de']), 'en');
  assert.equal(detectBrowserLocale(['ja-JP']), 'en');
  assert.equal(detectBrowserLocale([]), 'en');
  assert.equal(detectBrowserLocale(null), 'en');
  assert.equal(detectBrowserLocale(['', '<script>', '__proto__']), 'en');

  await withDom(async (window) => {
    Object.defineProperty(window.navigator, 'languages', {
      configurable: true,
      get: () => [],
    });
    Object.defineProperty(window.navigator, 'language', {
      configurable: true,
      get: () => 'hi-IN',
    });
    assert.equal(detectBrowserLocale(), 'hi');

    Object.defineProperty(window, 'navigator', {
      configurable: true,
      get() {
        throw new Error('SecurityError');
      },
    });
    assert.equal(detectBrowserLocale(), DEFAULT_LOCALE);
  });
});

test('resolveInitialLocale and I18nProvider detect browser locale on first visit and let localStorage win', async () => {
  await withDom(async (window) => {
    const { createRoot } = await import('react-dom/client');
    const container = window.document.getElementById('root')!;
    const setLanguages = (langs: string[]) => {
      Object.defineProperty(window.navigator, 'languages', {
        configurable: true,
        get: () => langs,
      });
    };

    const mountAndReadPressed = async () => {
      const root = createRoot(container);
      await act(async () => {
        root.render(React.createElement(I18nProvider, null, React.createElement(LanguageSwitcher)));
      });
      const pressed = [...container.querySelectorAll('button')].map((b) => b.getAttribute('aria-pressed'));
      await act(async () => {
        root.unmount();
      });
      return pressed;
    };

    // First visit with Marathi preferred: auto-detects mr without writing to localStorage
    setLanguages(['mr-IN', 'en-US']);
    assert.equal(resolveInitialLocale(), 'mr');
    assert.deepEqual(await mountAndReadPressed(), ['false', 'true', 'false']);
    assert.equal(window.localStorage.getItem(LOCALE_STORAGE_KEY), null);

    // First visit with Hindi preferred
    setLanguages(['hi-IN']);
    assert.equal(resolveInitialLocale(), 'hi');
    assert.deepEqual(await mountAndReadPressed(), ['false', 'false', 'true']);

    // Unsupported browser locales safely fall back to English
    setLanguages(['fr-FR', 'de-DE']);
    assert.equal(resolveInitialLocale(), 'en');
    assert.deepEqual(await mountAndReadPressed(), ['true', 'false', 'false']);

    // Explicit localStorage choice always overrides browser detection
    setLanguages(['mr-IN', 'hi-IN']);
    saveStoredLocale('en');
    assert.equal(resolveInitialLocale(), 'en');
    assert.deepEqual(await mountAndReadPressed(), ['true', 'false', 'false']);

    saveStoredLocale('hi');
    assert.equal(resolveInitialLocale(), 'hi');
    assert.deepEqual(await mountAndReadPressed(), ['false', 'false', 'true']);

    // Untrusted/invalid localStorage value falls back to browser detection
    window.localStorage.setItem(LOCALE_STORAGE_KEY, 'fr');
    setLanguages(['mr-IN']);
    assert.equal(resolveInitialLocale(), 'mr');
    setLanguages(['de-DE']);
    assert.equal(resolveInitialLocale(), 'en');
  });
});
