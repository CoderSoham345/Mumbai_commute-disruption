import { readdir, readFile, realpath, stat } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const IGNORED_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage', '.next']);

async function markdownFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && !IGNORED_DIRS.has(entry.name)) {
      files.push(...await markdownFiles(path.join(directory, entry.name)));
    } else if (entry.isFile() && /\.md$/i.test(entry.name)) {
      files.push(path.join(directory, entry.name));
    }
  }
  return files.sort();
}

function markdownDestinations(text) {
  const links = [];
  const references = new Map();
  const lines = text.split(/\r?\n/);
  let inFence = false;
  let fenceChar = '';
  let fenceLength = 0;
  const effective = [];
  for (const line of lines) {
    const fence = /^\s{0,3}(`{3,}|~{3,})/.exec(line);
    if (fence) {
      if (!inFence) {
        inFence = true;
        fenceChar = fence[1][0];
        fenceLength = fence[1].length;
      } else if (fence[1][0] === fenceChar && fence[1].length >= fenceLength) {
        inFence = false;
      }
      effective.push('');
    } else {
      effective.push(inFence ? '' : line);
    }
  }
  const content = effective.join('\n');
  // Keep link-reference definitions, but omit them when scanning inline links.
  const withoutDefinitions = content.replace(/^\s{0,3}\[([^\]]+)\]:\s*(?:<([^>]+)>|(\S+))/gm, (_, label, angle, bare) => {
    references.set(label.trim().toLowerCase().replace(/\s+/g, ' '), angle ?? bare);
    return '';
  });
  // Remove inline code before processing links.
  const withoutCode = withoutDefinitions.replace(/(`+)[^`\n]*?\1/g, '');
  // Markdown inline links and images; optionally angle-bracket destinations and titles.
  const inline = /!?\[[^\]]*\]\(\s*(?:<([^>\n]+)>|([^\s)]+))(?:\s+['"][^'"\n]*['"])?\s*\)/g;
  for (const match of withoutCode.matchAll(inline)) links.push(match[1] ?? match[2]);
  const reference = /!?\[([^\]]+)\]\[([^\]]*)\]/g;
  for (const match of withoutCode.matchAll(reference)) {
    const id = (match[2] || match[1]).trim().toLowerCase().replace(/\s+/g, ' ');
    if (references.has(id)) links.push(references.get(id));
  }
  for (const dest of references.values()) links.push(dest);
  // HTML images and anchors in documentation.
  const html = /\b(?:href|src)\s*=\s*(["'])(.*?)\1/gi;
  for (const match of withoutCode.matchAll(html)) links.push(match[2]);
  return links;
}

function relativeTarget(destination) {
  const value = destination.replaceAll('&amp;', '&').trim();
  if (!value || value.startsWith('#') || value.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(value)) return null;
  try {
    return decodeURIComponent(value.split(/[?#]/, 1)[0]);
  } catch {
    return value.split(/[?#]/, 1)[0];
  }
}

export async function checkMarkdownLinks(root = process.cwd()) {
  const base = await realpath(root);
  const errors = [];
  let checked = 0;
  const files = await markdownFiles(base);
  for (const file of files) {
    const contents = await readFile(file, 'utf8');
    for (const target of markdownDestinations(contents)) {
      const relative = relativeTarget(target);
      if (relative === null) continue;
      checked += 1;
      const targetPath = path.resolve(path.dirname(file), relative);
      const display = path.relative(base, file).split(path.sep).join('/');
      if (targetPath !== base && !targetPath.startsWith(base + path.sep)) {
        errors.push(`${display}: link escapes repository: ${target}`);
        continue;
      }
      try {
        const resolved = await realpath(targetPath);
        if (resolved !== base && !resolved.startsWith(base + path.sep)) {
          errors.push(`${display}: link escapes repository: ${target}`);
          continue;
        }
        await stat(resolved);
      } catch {
        errors.push(`${display}: missing target: ${target}`);
      }
    }
  }
  return { files: files.length, checked, errors };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  try {
    const { files, checked, errors } = await checkMarkdownLinks(process.argv[2] ?? process.cwd());
    if (errors.length) {
      console.error(`Markdown link check failed (${errors.length} broken link(s)):`);
      for (const error of errors) console.error(`  ${error}`);
      process.exitCode = 1;
    } else {
      console.log(`Markdown link check passed: ${checked} local links across ${files} Markdown files.`);
    }
  } catch (error) {
    console.error(`Markdown link check error: ${error.message}`);
    process.exitCode = 1;
  }
}
