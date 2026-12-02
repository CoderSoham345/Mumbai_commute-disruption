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

test('POST /api/analyze rejects malformed clock values', async t => {
  const server = createApp().listen(0);
  await new Promise<void>(resolve => server.once('listening', resolve));
  t.after(() => server.close());
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP server address');
  const response = await fetch(`http://127.0.0.1:${address.port}/api/analyze`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ origin: 'Bhandup', destination: 'CSMT', departure_time: '8:45 AM' }) });
  assert.equal(response.status, 400);
});
