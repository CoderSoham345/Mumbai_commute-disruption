import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const vercelConfigPath = path.resolve(import.meta.dirname, '..', 'vercel.json');

test('vercel.json is valid UTF-8 without BOM and configures CSP and security headers', () => {
  const rawBytes = fs.readFileSync(vercelConfigPath);
  assert.equal(
    rawBytes.length >= 3 && rawBytes[0] === 0xef && rawBytes[1] === 0xbb && rawBytes[2] === 0xbf,
    false,
    'vercel.json must not contain a UTF-8 BOM',
  );

  const config = JSON.parse(rawBytes.toString('utf8'));
  assert.ok(Array.isArray(config.crons), 'existing crons config must be preserved');
  assert.ok(
    config.crons.some((c: { path?: string }) => c.path === '/api/ingest'),
    '/api/ingest cron must remain configured',
  );

  assert.ok(Array.isArray(config.headers), 'headers array must exist');
  const rootRule = config.headers.find((h: { source?: string }) => h.source === '/(.*)');
  assert.ok(rootRule && Array.isArray(rootRule.headers), 'global /(.*) headers rule must exist');

  const headerMap = new Map<string, string>(
    rootRule.headers.map((entry: { key: string; value: string }) => [entry.key, entry.value]),
  );

  assert.equal(headerMap.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(headerMap.get('X-Frame-Options'), 'DENY');
  assert.equal(headerMap.get('Referrer-Policy'), 'strict-origin-when-cross-origin');
  const permissionsPolicy = headerMap.get('Permissions-Policy') ?? '';
  assert.ok(permissionsPolicy.includes('camera=()'));
  assert.ok(permissionsPolicy.includes('microphone=()'));
  assert.ok(permissionsPolicy.includes('geolocation=()'));

  const csp = headerMap.get('Content-Security-Policy') ?? '';
  assert.ok(csp.includes("default-src 'self'"));
  assert.ok(csp.includes("script-src 'self'"));
  assert.ok(!csp.includes("'unsafe-eval'"));
  assert.ok(csp.includes("style-src 'self' 'unsafe-inline' https://fonts.googleapis.com"));
  assert.ok(csp.includes("font-src 'self' https://fonts.gstatic.com data:"));
  assert.ok(csp.includes("img-src 'self' data: blob:"));
  assert.ok(csp.includes("connect-src 'self'"));
  assert.ok(csp.includes("object-src 'none'"));
  assert.ok(csp.includes("frame-ancestors 'none'"));
  assert.ok(csp.includes("base-uri 'self'"));
  assert.ok(csp.includes("form-action 'self'"));
});
