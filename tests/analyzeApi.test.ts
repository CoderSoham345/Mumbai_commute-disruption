import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server';

test('GET /api/health and POST /api/analyze return the contract', async t => {
  const server = createApp().listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address');
  const root = `http://127.0.0.1:${address.port}`;
  const health = await fetch(`${root}/api/health`);
  assert.equal(health.status, 200);
  assert.equal((await health.json()).status, 'healthy');
  const response = await fetch(`${root}/api/analyze`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: 'Bhandup', destination: 'CSMT', departure_time: '12:30 PM', buffer_minutes: 30, mode: 'All', advisories_text: '[Central Line] Mega block between Matunga and Mulund from 11:05 AM to 03:55 PM.', tone: 'casual' }) });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.matched_alerts.length, 1);
  assert.ok(Array.isArray(data.filtered_noise));
  assert.equal(data.time_shift_options.filter((option: any) => option.isBestWindow).length, 1);
  assert.ok(Array.isArray(data.reroute_options));
  assert.equal(typeof data.status_ping, 'string');
});

test('POST /api/analyze normalizes unpadded 12-hour and 24-hour clock values', async t => {
  const server = createApp().listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address');
  const root = `http://127.0.0.1:${address.port}`;

  const unpaddedRes = await fetch(`${root}/api/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ origin: 'Bhandup', destination: 'CSMT', departure_time: '  8:45 AM  ' }),
  });
  assert.equal(unpaddedRes.status, 200);
  assert.equal((await unpaddedRes.json()).departureTime, '08:45 AM');

  const twentyFourRes = await fetch(`${root}/api/analyze`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ origin: 'Bhandup', destination: 'CSMT', departure_time: '21:30' }),
  });
  assert.equal(twentyFourRes.status, 200);
  assert.equal((await twentyFourRes.json()).departureTime, '09:30 PM');
});

test('POST /api/analyze accepts the required mixed clock formats', async t => {
  const server = createApp().listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address');
  const root = `http://127.0.0.1:${address.port}`;

  for (const [input, expected] of [
    ['12:00 AM', '12:00 AM'],
    ['12:00 PM', '12:00 PM'],
    ['09:30 PM', '09:30 PM'],
    ['21:30', '09:30 PM'],
    ['9:30 pm', '09:30 PM'],
  ] as const) {
    const response = await fetch(`${root}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ origin: 'Bhandup', destination: 'CSMT', departure_time: input }),
    });
    assert.equal(response.status, 200, input);
    assert.equal((await response.json()).departureTime, expected, input);
  }
});

test('POST /api/analyze rejects genuinely invalid clock values', async t => {
  const server = createApp().listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address');
  const root = `http://127.0.0.1:${address.port}`;

  for (const invalid of ['25:99', 'abc', '']) {
    const response = await fetch(`${root}/api/analyze`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ origin: 'Bhandup', destination: 'CSMT', departure_time: invalid }),
    });
    assert.equal(response.status, 400);
  }
});
