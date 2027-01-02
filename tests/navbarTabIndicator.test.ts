import test from 'node:test';
import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import { Navbar } from '../src/components/Navbar';
import { I18nProvider } from '../src/i18n/I18nContext';

function withDom<T>(
  reducedMotion: boolean,
  fn: (window: InstanceType<typeof JSDOM>['window']) => Promise<T>,
): Promise<T> {
  const dom = new JSDOM('<!doctype html><div id="root"></div>', {
    url: 'http://localhost:3000/',
  });
  const keys = ['window', 'document', 'navigator', 'localStorage', 'HTMLElement', 'Element'] as const;
  const previous = new Map<string, PropertyDescriptor | undefined>();
  for (const key of keys) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      configurable: true,
      writable: true,
      value: key === 'window' ? dom.window : dom.window[key],
    });
  }
  Object.defineProperty(dom.window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reducedMotion && query === '(prefers-reduced-motion: reduce)',
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }),
  });
  const prevAct = (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT;
  (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

  return fn(dom.window).finally(() => {
    (globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = prevAct;
    for (const [key, desc] of previous) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete (globalThis as Record<string, unknown>)[key];
    }
    dom.window.close();
  });
}

test('Navbar renders a single active tab indicator that moves across tabs and prevents scrollbar flicker', async () => {
  for (const reducedMotion of [false, true]) {
    await withDom(reducedMotion, async (window) => {
      const { createRoot } = await import('react-dom/client');
      const container = window.document.getElementById('root')!;
      const root = createRoot(container);

      const renderAt = (activeView: number) =>
        React.createElement(
          I18nProvider,
          null,
          React.createElement(Navbar, {
            activeView,
            setActiveView: () => {},
            analysisResult: null,
            origin: 'Bhandup',
            destination: 'CSMT',
            travelTime: '12:30 PM',
            weatherMode: 'normal',
            onOpenSettings: () => {},
            onOpenDraft: () => {},
            corridorHealth: [],
            onSelectCorridor: () => {},
          }),
        );

      await act(async () => {
        root.render(renderAt(1));
      });

      const tablist = container.querySelector('[role="tablist"]')!;
      assert.ok(tablist.className.includes('overflow-x-auto'));
      assert.ok(tablist.className.includes('overflow-y-hidden'));

      const tab1 = container.querySelector('#workspace-tab-1')!;
      const tab3 = container.querySelector('#workspace-tab-3')!;
      assert.equal(tab1.getAttribute('aria-selected'), 'true');
      assert.ok(tab1.querySelector('[aria-hidden="true"]'));
      assert.equal(tab3.querySelector('[aria-hidden="true"]'), null);

      await act(async () => {
        root.render(renderAt(3));
      });

      assert.equal(tab1.getAttribute('aria-selected'), 'false');
      assert.equal(tab3.getAttribute('aria-selected'), 'true');
      assert.equal(tab1.querySelector('[aria-hidden="true"]'), null);
      assert.ok(tab3.querySelector('[aria-hidden="true"]'));
      assert.equal(tablist.querySelectorAll('[role="tab"] > [aria-hidden="true"]').length, 1);

      await act(async () => {
        root.unmount();
      });
    });
  }
});
