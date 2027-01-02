import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SchedulesView } from '../src/components/SchedulesView';
import { estimateCrowdTrend } from '../src/utils/crowdComfort';

test('samples adjusted departure across peak boundaries in the direction of travel', () => {
  const train = { mode: 'Train' as const, adjustedDeparture: '07:45 AM' };
  assert.deepEqual(estimateCrowdTrend(train, 'Bhandup', 'CSMT'), ['Low', 'Low', 'High']);
  assert.deepEqual(estimateCrowdTrend(train, 'CSMT', 'Bhandup'), ['Low', 'Low', 'Moderate']);
  train.adjustedDeparture = '21:00';
  assert.deepEqual(estimateCrowdTrend(train, 'CSMT', 'Bhandup'), ['High', 'High', 'Low']);
  train.adjustedDeparture = '00:10';
  assert.deepEqual(estimateCrowdTrend(train, 'CSMT', 'Bhandup'), ['Low', 'Low', 'Low']);
});

test('skips unsupported modes and invalid times', () => {
  assert.equal(estimateCrowdTrend({ mode: 'BEST', adjustedDeparture: '09:00' }, 'Bhandup', 'CSMT'), null);
  assert.equal(estimateCrowdTrend({ mode: 'Train', adjustedDeparture: '?' }, 'Bhandup', 'CSMT'), null);
});

test('schedule rows expose accessible sparklines only for the two sample trains', () => {
  const html = renderToStaticMarkup(createElement(SchedulesView, {
    schedules: [], origin: 'Bhandup', destination: 'CSMT', travelTime: '10:45 AM',
    now: new Date(2027, 0, 4), // Monday
  }));
  assert.equal(html.match(/aria-label="Crowd trend:/g)?.length, 2);
  assert.match(html, /width="48" height="16"[^>]+role="img" aria-label="Crowd trend: easing.*now: High, in 30 minutes: Low/);
  assert.match(html, /Crowd trend: steady/);
  assert.doesNotMatch(html, /Crowd Crowd/);
});
