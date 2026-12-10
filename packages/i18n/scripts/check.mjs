// Checks that ta.json and si.json have exactly the keys of en.json, with the same {{placeholders}},
// and that the apps use no key that en.json lacks.
import { readFile, readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const load = async (code) => JSON.parse(await readFile(join(root, 'locales', `${code}.json`), 'utf8'));

function flatten(object, prefix = '', out = new Map()) {
  for (const [key, value] of Object.entries(object)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object') {
      flatten(value, path, out);
    } else {
      out.set(path, String(value));
    }
  }
  return out;
}

const placeholders = (text) =>
  [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)]
    .map((match) => match[1])
    .sort()
    .join(',');

const en = flatten(await load('en'));
let problems = 0;
for (const code of ['ta', 'si']) {
  const other = flatten(await load(code));
  for (const [key, text] of en) {
    if (!other.has(key)) {
      console.error(`${code}: missing ${key}`);
      problems++;
    } else if (placeholders(other.get(key)) !== placeholders(text)) {
      console.error(
        `${code}: ${key} has placeholders {${placeholders(other.get(key))}}, English has {${placeholders(text)}}`,
      );
      problems++;
    } else if (other.get(key).trim() === '') {
      console.error(`${code}: ${key} is empty`);
      problems++;
    }
  }
  for (const key of other.keys()) {
    if (!en.has(key)) {
      console.error(`${code}: ${key} is not in en.json`);
      problems++;
    }
  }
}

// Keys used in code: t('a.b') and i18nKey="a.b". Plural keys (_one/_other) count as their base key.
const baseKeys = new Set([...en.keys()].map((key) => key.replace(/_(zero|one|two|few|many|other)$/, '')));
async function* sourceFiles(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(path);
    else if (
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith('.test.tsx') &&
      !entry.name.endsWith('.test.ts')
    )
      yield path;
  }
}

const used = new Set();
for (const app of ['customer', 'driver']) {
  for await (const file of sourceFiles(join(root, '..', '..', 'apps', app, 'src'))) {
    const source = await readFile(file, 'utf8');
    for (const match of source.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) used.add(match[1]);
    for (const match of source.matchAll(/i18nKey="([a-zA-Z0-9_.]+)"/g)) used.add(match[1]);
  }
}
for (const key of used) {
  if (!en.has(key) && !baseKeys.has(key)) {
    console.error(`code uses ${key}, which en.json lacks`);
    problems++;
  }
}

console.log(`${en.size} strings, ${used.size} keys used in code, ${problems} problem(s).`);
process.exitCode = problems === 0 ? 0 : 1;
