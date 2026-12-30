import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  applyDocumentMeta,
  buildDocumentMeta,
  DEFAULT_DESCRIPTION,
  DEFAULT_TITLE,
} from '../src/hooks/useDocumentMeta';

const defaults = { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION };

test('active route appears in the title and description', () => {
  const meta = buildDocumentMeta('Dadar', 'Andheri', '08:45 AM');
  assert.equal(meta.title, 'Dadar → Andheri (08:45 AM) | AURA');
  assert.match(meta.description, /Dadar to Andheri at 08:45 AM/);
});

test('blank or matching stations fall back to the defaults', () => {
  assert.deepEqual(buildDocumentMeta('', 'Andheri', '08:45 AM'), defaults);
  assert.deepEqual(buildDocumentMeta('Dadar', '  ', '08:45 AM'), defaults);
  assert.deepEqual(buildDocumentMeta('Dadar', 'dadar', '08:45 AM'), defaults);
});

test('resetting the planner to its default route restores the defaults', () => {
  assert.deepEqual(buildDocumentMeta('Bhandup', 'CSMT', '12:30 PM'), defaults);
  assert.equal(buildDocumentMeta('Bhandup', 'CSMT', '08:45 AM').title, 'Bhandup → CSMT (08:45 AM) | AURA');
});

test('defaults match the static tags in index.html', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  assert.ok(html.includes(`<title>${DEFAULT_TITLE}</title>`));
  assert.ok(html.includes(`<meta name="description" content="${DEFAULT_DESCRIPTION}" />`));
});

test('applying the same values twice writes to the page only once', () => {
  let title = DEFAULT_TITLE;
  let content = DEFAULT_DESCRIPTION;
  let writes = 0;
  const doc = {
    get title() { return title; },
    set title(value: string) { title = value; writes += 1; },
    querySelector: () => ({
      getAttribute: () => content,
      setAttribute: (_name: string, value: string) => { content = value; writes += 1; },
    }),
  } as unknown as Document;

  const meta = buildDocumentMeta('Dadar', 'Andheri', '08:45 AM');
  applyDocumentMeta(doc, meta);
  applyDocumentMeta(doc, meta);

  assert.equal(title, meta.title);
  assert.equal(content, meta.description);
  assert.equal(writes, 2);
});
