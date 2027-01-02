import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../src/i18n/I18nContext';
import { translate, SUPPORTED_LOCALES } from '../src/i18n';
import { HealthBanner } from '../src/components/HealthBanner';
import { ErrorBoundary } from '../src/components/ErrorBoundary';
import { routeStatus } from '../src/utils/routeStatus';

for (const locale of SUPPORTED_LOCALES) {
  test(`offline, retry, empty results and render recovery in ${locale}`, () => {
    const render = (child: React.ReactElement) => renderToStaticMarkup(
      React.createElement(I18nProvider, { initialLocale: locale, children: child }),
    ).replaceAll('&#x27;', "'");
    const banner = render(React.createElement(HealthBanner, {
      issueKind: 'browser-offline', isRetrying: false, lastError: null, onRetry: () => {},
    }));
    const boundary = new ErrorBoundary({ children: null });
    boundary.state = ErrorBoundary.getDerivedStateFromError(new Error(''));
    const fallback = render(boundary.render() as React.ReactElement);
    const empty = routeStatus({
      reroutes: [], matchedAlerts: [], estimatedDelay: '', engineMode: 'fallback',
    }, `${locale}-IN`);
    for (const [text, keys] of [
      [banner, ['offline', 'retry', 'dismiss']],
      [fallback, ['title', 'unknown', 'reset']],
      [empty, ['local', 'routes', 'alerts']],
    ] as const) {
      for (const key of keys) {
        const expected = translate(locale, `recovery.${key}`);
        assert.ok(text.includes(expected), expected);
        if (locale !== 'en') assert.notEqual(expected, translate('en', `recovery.${key}`));
      }
    }
  });
}
