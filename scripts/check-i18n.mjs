import { readFile } from 'node:fs/promises';

const locales = ['en', 'hi', 'mr'];
const baseLocale = 'en';
const localeDirectory = new URL('../src/i18n/', import.meta.url);

function flatten(value, prefix, entries) {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flatten(child, prefix ? `${prefix}.${key}` : key, entries);
    }
    return;
  }
  entries.set(prefix, value);
}

async function loadLocale(locale, problems) {
  try {
    const contents = await readFile(new URL(`${locale}.json`, localeDirectory), 'utf8');
    const entries = new Map();
    flatten(JSON.parse(contents), '', entries);
    return entries;
  } catch (error) {
    problems.push(`${locale}: could not read or parse src/i18n/${locale}.json (${error.message})`);
    return null;
  }
}

const problems = [];
const loaded = new Map();
for (const locale of locales) {
  loaded.set(locale, await loadLocale(locale, problems));
}

const base = loaded.get(baseLocale);
if (base) {
  for (const locale of locales) {
    const entries = loaded.get(locale);
    if (!entries) continue;

    for (const key of [...base.keys()].sort()) {
      if (!entries.has(key)) {
        problems.push(`${locale}: missing ${key}`);
      }
    }
    for (const key of [...entries.keys()].sort()) {
      if (!base.has(key)) {
        problems.push(`${locale}: ${key} is not present in ${baseLocale}`);
      }
    }
    // Values are never compared across locales. Brand names, codes and
    // other wording can legitimately stay identical in every language.
    for (const [key, value] of [...entries.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (typeof value !== 'string') {
        problems.push(`${locale}: ${key} is not a string`);
      } else if (value.trim() === '') {
        problems.push(`${locale}: ${key} is empty or whitespace only`);
      }
    }
  }
}

if (problems.length > 0) {
  console.error('Translation check failed:');
  for (const problem of problems) {
    console.error(`  ${problem}`);
  }
  process.exitCode = 1;
} else {
  console.log(`Translation check passed: ${base.size} keys in ${locales.join(', ')}.`);
}
