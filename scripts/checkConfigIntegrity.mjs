import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const BOM = Buffer.from([0xef, 0xbb, 0xbf]);
const SKIPPED_DIRECTORIES = new Set([
  '.git',
  '.next',
  'build',
  'coverage',
  'dist',
  'node_modules',
]);

function isJsonFile(relativePath) {
  return relativePath.toLowerCase().endsWith('.json');
}

function isApiTypeScriptFile(relativePath) {
  const normalized = relativePath.split(path.sep).join('/');
  return normalized.startsWith('api/') && normalized.toLowerCase().endsWith('.ts');
}

async function collectFiles(root, directory, files) {
  const entries = await readdir(directory, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const absolutePath = path.join(directory, entry.name);
    const relativePath = path.relative(root, absolutePath);

    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        await collectFiles(root, absolutePath, files);
      }
      continue;
    }

    if (entry.isFile() && (isJsonFile(relativePath) || isApiTypeScriptFile(relativePath))) {
      files.push({ absolutePath, relativePath });
    }
  }
}

export async function checkConfigIntegrity(root = process.cwd()) {
  const resolvedRoot = path.resolve(root);
  const files = [];
  await collectFiles(resolvedRoot, resolvedRoot, files);

  const errors = [];

  for (const file of files) {
    const contents = await readFile(file.absolutePath);
    const displayPath = file.relativePath.split(path.sep).join('/');
    const hasBom =
      contents.length >= BOM.length && contents.subarray(0, BOM.length).equals(BOM);

    if (hasBom) {
      errors.push(
        `${displayPath}: UTF-8 BOM found. Re-save this file as UTF-8 without BOM.`,
      );
    }

    if (isJsonFile(file.relativePath)) {
      const text = contents.subarray(hasBom ? BOM.length : 0).toString('utf8');
      try {
        JSON.parse(text);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(
          `${displayPath}: invalid JSON (${message}). Fix the JSON syntax and re-save this file as UTF-8 without BOM.`,
        );
      }
    }
  }

  return { checked: files.length, errors };
}

const entryPoint = process.argv[1];
if (entryPoint && import.meta.url === pathToFileURL(path.resolve(entryPoint)).href) {
  const root = process.argv[2] ?? process.cwd();
  const { checked, errors } = await checkConfigIntegrity(root);

  if (errors.length > 0) {
    console.error('Config integrity check failed:');
    for (const error of errors) {
      console.error(`  ${error}`);
    }
    process.exitCode = 1;
  } else {
    console.log(
      `Config integrity check passed for ${checked} JSON and API TypeScript file${checked === 1 ? '' : 's'}.`,
    );
  }
}
