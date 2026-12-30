import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  analyzeCommuteClient,
  analyzeCommuteLocal,
  mapAnalyzeHttpError,
} from '../src/services/commuteAnalyzer';
import { OverviewWorkbench } from '../src/components/OverviewWorkbench';

const baseInput = {
  origin: 'Bhandup',
  destination: 'CSMT',
  travelTime: '12:30 PM',
  bufferMinutes: 30,
  modeFilter: 'All' as const,
  advisoriesText: '[Central Line] Mega block between Matunga and Mulund from 11:00 AM to 03:00 PM.',
  tone: 'casual' as const,
  useBackend: true,
  backendBaseUrl: 'http://127.0.0.1:9999',
};

test('mapAnalyzeHttpError maps 400, 429, 500, and 503 cleanly without leaking raw JSON', () => {
  const validationWithDetail = mapAnalyzeHttpError(400, JSON.stringify({ error: 'Departure time is invalid' }));
  assert.equal(validationWithDetail.kind, 'validation');
  assert.equal(validationWithDetail.retryable, false);
  assert.equal(validationWithDetail.message, 'Departure time is invalid');

  const validationNonJson = mapAnalyzeHttpError(400, '<html>Bad Request</html>');
  assert.equal(validationNonJson.kind, 'validation');
  assert.doesNotMatch(validationNonJson.message, /<html>/);

  const validationJsonBlob = mapAnalyzeHttpError(400, JSON.stringify({ error: '{"stack":"secret"}' }));
  assert.doesNotMatch(validationJsonBlob.message, /secret/);

  const rateLimited = mapAnalyzeHttpError(429, 'Too many requests');
  assert.equal(rateLimited.kind, 'rate-limit');
  assert.equal(rateLimited.retryable, true);
  assert.match(rateLimited.message, /too many requests/i);

  const server500 = mapAnalyzeHttpError(500, '<html>Internal Server Error</html>');
  assert.equal(server500.kind, 'server');
  assert.equal(server500.retryable, true);
  assert.doesNotMatch(server500.message, /<html>/);

  const server503 = mapAnalyzeHttpError(503, 'Service Unavailable');
  assert.equal(server503.kind, 'server');
  assert.equal(server503.retryable, true);
});

test('analyzeCommuteClient handles 400, 429, 500, and 503 responses gracefully', async t => {
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });

  const cases = [
    { status: 400, body: '{"error":"Origin and destination must be different"}', kind: 'validation', retryable: false, pattern: /origin and destination must be different/i },
    { status: 429, body: 'Rate limit exceeded', kind: 'rate-limit', retryable: true, pattern: /too many requests/i },
    { status: 500, body: '<html>500 Boom</html>', kind: 'server', retryable: true, pattern: /server error/i },
    { status: 503, body: 'not json {{{', kind: 'server', retryable: true, pattern: /temporarily unavailable/i },
  ] as const;

  for (const c of cases) {
    globalThis.fetch = (async () => new Response(c.body, { status: c.status })) as typeof fetch;
    const result = await analyzeCommuteClient(baseInput);
    assert.equal(result.engineMode, 'fallback');
    assert.ok(result.apiError, `Expected apiError for HTTP ${c.status}`);
    assert.equal(result.apiError.status, c.status);
    assert.equal(result.apiError.kind, c.kind);
    assert.equal(result.apiError.retryable, c.retryable);
    assert.match(result.apiError.message, c.pattern);
  }
});

test('analyzeCommuteClient handles malformed non-JSON and incomplete 200 responses without throwing SyntaxError', async t => {
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });

  for (const body of ['<html>proxy error</html>', '{broken json', JSON.stringify({ ok: true })]) {
    globalThis.fetch = (async () => new Response(body, { status: 200, headers: { 'Content-Type': 'application/json' } })) as typeof fetch;
    const result = await analyzeCommuteClient(baseInput);
    assert.equal(result.engineMode, 'fallback');
    assert.ok(result.apiError);
    assert.equal(result.apiError.kind, 'malformed');
    assert.equal(result.apiError.retryable, true);
    assert.match(result.apiError.message, /unexpected response/i);
  }
});

test('analyzeCommuteClient maps network failure to retryable network error', async t => {
  const origFetch = globalThis.fetch;
  t.after(() => { globalThis.fetch = origFetch; });
  globalThis.fetch = (async () => { throw new TypeError('Failed to fetch'); }) as typeof fetch;

  const result = await analyzeCommuteClient(baseInput);
  assert.equal(result.engineMode, 'fallback');
  assert.ok(result.apiError);
  assert.equal(result.apiError.kind, 'network');
  assert.equal(result.apiError.retryable, true);
});

test('OverviewWorkbench renders alert banner and Retry button for retryable apiError', () => {
  const local = analyzeCommuteLocal({
    origin: 'Bhandup',
    destination: 'CSMT',
    departure_time: '12:30 PM',
    buffer_minutes: 30,
    mode: 'All',
    advisories_text: baseInput.advisoriesText,
  });
  const html = renderToStaticMarkup(
    React.createElement(OverviewWorkbench, {
      origin: 'Bhandup',
      setOrigin: () => {},
      destination: 'CSMT',
      setDestination: () => {},
      onSwapStations: () => {},
      travelTime: '12:30 PM',
      setTravelTime: () => {},
      bufferMinutes: 30,
      setBufferMinutes: () => {},
      modeFilter: 'All',
      setModeFilter: () => {},
      rawAdvisoriesText: baseInput.advisoriesText,
      setRawAdvisoriesText: () => {},
      analysisResult: {
        ...local,
        engineMode: 'fallback',
        apiError: {
          status: 429,
          kind: 'rate-limit',
          message: 'Too many requests — please wait a moment and retry.',
          retryable: true,
        },
      },
      isLoading: false,
      onAnalyze: () => {},
      onJumpView: () => {},
      selectedTrip: null,
      onSelectTrip: () => {},
      weatherMode: 'normal',
      setWeatherMode: () => {},
    }),
  );
  assert.match(html, /role="alert"/);
  assert.match(html, /Too many requests/);
  assert.match(html, />Retry</);
});
