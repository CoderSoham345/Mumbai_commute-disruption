import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scriptPath = fileURLToPath(new URL('../scripts/checkConfigIntegrity.mjs', import.meta.url));
const bom = Buffer.from([0xef, 0xbb, 0xbf]);

async function runCheck(files: Record<string, string | Buffer>) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'config-integrity-'));
  for (const [relativePath, contents] of Object.entries(files)) {
    const absolutePath = path.join(root, relativePath);
    await mkdir(path.dirname(absolutePath), { recursive: true });
    await writeFile(absolutePath, contents);
  }
  const result = spawnSync(process.execPath, [scriptPath, root], { encoding: 'utf8' });
  await rm(root, { recursive: true, force: true });
  return result;
}

test('passes for clean JSON and API TypeScript files', async () => {
  const result = await runCheck({
    'package.json': '{"name":"example"}\n',
    'config/settings.json': '{"enabled":true}\n',
    'api/health.ts': 'export const ok = true;\n',
  });
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /passed for 3/);
});

test('fails for a BOM in JSON and API TypeScript files', async () => {
  const result = await runCheck({
    'vercel.json': Buffer.concat([bom, Buffer.from('{"rewrites":[]}\n')]),
    'api/health.ts': Buffer.concat([bom, Buffer.from('export const ok = true;\n')]),
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /vercel\.json: UTF-8 BOM found/);
  assert.match(result.stderr, /api\/health\.ts: UTF-8 BOM found/);
  assert.match(result.stderr, /Re-save this file as UTF-8 without BOM/);
});

test('fails for malformed JSON with the file name and fix', async () => {
  const result = await runCheck({ 'broken.json': '{"enabled": }\n' });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /broken\.json: invalid JSON/);
  assert.match(result.stderr, /Fix the JSON syntax/);
});
