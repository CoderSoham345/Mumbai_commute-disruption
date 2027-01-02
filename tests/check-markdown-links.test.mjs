import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { checkMarkdownLinks } from '../scripts/check-markdown-links.mjs';

async function fixture(callback) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'markdown-links-'));
  try { await callback(root); } finally { await rm(root, { recursive: true, force: true }); }
}

test('passes valid relative links, images, anchors, web URLs and references', async () => {
  await fixture(async root => {
    await mkdir(path.join(root, 'docs'));
    await writeFile(path.join(root, 'README.md'), [
      '[guide](docs/guide.md)',
      '[section](#overview)',
      '[site](https://example.org)',
      '[guide ref][guide]',
      '[guide]: docs/guide.md',
      '<img src="docs/photo.png" alt="photo">',
      '`[example](not-real.md)`',
      '```md', '[example](also-not-real.md)', '```',
    ].join('\n'));
    await writeFile(path.join(root, 'docs', 'guide.md'), '[home](../README.md)');
    await writeFile(path.join(root, 'docs', 'photo.png'), 'not-a-real-png');
    const result = await checkMarkdownLinks(root);
    assert.deepEqual(result.errors, []);
    assert.equal(result.files, 2);
  });
});

test('reports missing relative Markdown links', async () => {
  await fixture(async root => {
    await writeFile(path.join(root, 'README.md'), '[missing](docs/missing.md)');
    const result = await checkMarkdownLinks(root);
    assert.equal(result.errors.length, 1);
    assert.match(result.errors[0], /README\.md: missing target: docs\/missing\.md/);
  });
});

test('reports missing image paths and percent encoded filenames', async () => {
  await fixture(async root => {
    await writeFile(path.join(root, 'README.md'), '![image](images/my%20photo.png)');
    const result = await checkMarkdownLinks(root);
    assert.equal(result.errors.length, 1);
  });
});

test('reports paths outside repository', async () => {
  await fixture(async root => {
    await writeFile(path.join(root, 'README.md'), '[outside](../secret.md)');
    const result = await checkMarkdownLinks(root);
    assert.match(result.errors[0], /escapes repository/);
  });
});
