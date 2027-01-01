import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { I18nProvider, useI18n } from '../src/i18n/I18nContext';

test('index.html loads Noto Sans Devanagari alongside existing fonts with display=swap and preconnects', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

  assert.ok(html.includes('<link rel="preconnect" href="https://fonts.googleapis.com">'));
  assert.ok(html.includes('<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>'));

  const fontLinks = html.match(/https:\/\/fonts\.googleapis\.com\/css2\?[^"']+/g) ?? [];
  assert.equal(fontLinks.length, 1, 'expected a single combined Google Fonts stylesheet link');

  const url = fontLinks[0];
  assert.ok(url.includes('family=Plus+Jakarta+Sans:wght@400;500;600;700;800'));
  assert.ok(url.includes('family=JetBrains+Mono:wght@400;500;600'));
  assert.ok(url.includes('family=Noto+Sans+Devanagari:wght@400;500;600;700'));
  assert.ok(url.includes('display=swap'));
});

test('src/index.css configures Devanagari fallback stacks and scoped mr/hi line-height rules', () => {
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');

  assert.match(
    css,
    /body\s*\{[^}]*font-family:\s*'Plus Jakarta Sans',\s*'Noto Sans Devanagari',\s*system-ui,\s*-apple-system,\s*sans-serif;/,
  );
  assert.match(
    css,
    /\.font-mono\s*\{[^}]*font-family:\s*'JetBrains Mono',\s*'Noto Sans Devanagari',\s*monospace;/,
  );
  assert.match(css, /:is\(:lang\(mr\),\s*:lang\(hi\)\)\s*\{[^}]*line-height:\s*1\.6;/);
  assert.match(css, /:is\(button,\s*textarea\):is\(:lang\(mr\),\s*:lang\(hi\)\)\s*\{[^}]*line-height:\s*1\.5;/);
});

async function withDom(run: (ctx: { window: Window & typeof globalThis; container: HTMLElement }) => Promise<void>) {
  const dom = new JSDOM('<!doctype html><html lang="en"><body><div id="root"></div></body></html>', {
    url: 'http://localhost',
    pretendToBeVisual: true,
  });
  const { window } = dom;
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
    value: { userAgent: window.navigator.userAgent },
  });

  try {
    await run({
      window: window as unknown as Window & typeof globalThis,
      container: window.document.getElementById('root')!,
    });
  } finally {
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
}

test('I18nProvider synchronizes document.documentElement.lang across en, mr, and hi', async () => {
  const LocaleControls: React.FC = () => {
    const { setLocale } = useI18n();
    return React.createElement(
      'div',
      null,
      React.createElement('button', { type: 'button', onClick: () => setLocale('en') }, 'en'),
      React.createElement('button', { type: 'button', onClick: () => setLocale('mr') }, 'mr'),
      React.createElement('button', { type: 'button', onClick: () => setLocale('hi') }, 'hi'),
    );
  };

  await withDom(async ({ window, container }) => {
    const { createRoot } = await import('react-dom/client');
    const root = createRoot(container);

    try {
      await act(async () => {
        root.render(React.createElement(I18nProvider, { initialLocale: 'mr', children: React.createElement(LocaleControls) }));
      });
      assert.equal(window.document.documentElement.lang, 'mr');

      const click = async (label: string) => {
        const btn = [...container.querySelectorAll('button')].find((b) => b.textContent === label);
        assert.ok(btn);
        await act(async () => {
          btn.click();
        });
      };

      await click('hi');
      assert.equal(window.document.documentElement.lang, 'hi');

      await click('en');
      assert.equal(window.document.documentElement.lang, 'en');
    } finally {
      await act(async () => {
        root.unmount();
      });
    }
  });
});

test('StatusPingView sets lang={language} on #status-ping-preview textarea', () => {
  const source = readFileSync(new URL('../src/components/StatusPingView.tsx', import.meta.url), 'utf8');
  assert.match(
    source,
    /<textarea\b(?=[^>]*\bid="status-ping-preview")(?=[^>]*\blang=\{language\})[^>]*>/,
  );
});
