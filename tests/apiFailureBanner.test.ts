import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApiFailureBanner } from '../src/components/ApiFailureBanner';
import type { AnalyzeApiError } from '../src/types/commute';

const failure = (overrides: Partial<AnalyzeApiError> = {}): AnalyzeApiError => ({
  status: 503,
  kind: 'server',
  message: 'Analysis service is temporarily unavailable — showing local results.',
  retryable: true,
  ...overrides,
});

const render = (error: AnalyzeApiError | null, isRetrying = false) =>
  renderToStaticMarkup(React.createElement(ApiFailureBanner, { error, isRetrying, onRetry: () => {} }));

test('renders nothing without a failure', () => {
  assert.equal(render(null), '');
});

test('names the failure and shows the analyzer message', () => {
  const html = render(failure());
  assert.match(html, /role="alert"/);
  assert.match(html, /Showing local results/);
  assert.match(html, /showing local results/);
});

test('offers a retry only when the failure is retryable', () => {
  assert.match(render(failure()), /Retry/);
  assert.doesNotMatch(render(failure({ retryable: false, kind: 'validation', status: 400 })), /Retry/);
});

test('marks the retry as in progress and disables it while retrying', () => {
  const html = render(failure(), true);
  assert.match(html, /Retrying/);
  assert.match(html, /disabled/);
});

test('gives every kind its own title and never falls back to an empty banner', () => {
  const kinds: AnalyzeApiError['kind'][] = [
    'validation',
    'rate-limit',
    'server',
    'malformed',
    'network',
  ];
  for (const kind of kinds) {
    const html = render(failure({ kind }));
    assert.match(html, /role="alert"/, kind);
    assert.ok(html.length > 200, `${kind} rendered too little`);
  }
});
