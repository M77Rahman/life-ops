// Writes sw.js: the list of app files with a fingerprint for each, and a version
// that changes whenever any of them does. `--check` fails if sw.js is out of date.
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const walk = d => readdirSync(join(root, d)).sort().flatMap(f => statSync(join(root, d, f)).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]);
const files = ['index.html', 'manifest.webmanifest', ...['css', 'icons', 'js', 'vendor'].flatMap(walk)].filter(f => !/\.(md|LICENSE)$/.test(f));
const list = files.map(f => [f, `sha256-${createHash('sha256').update(readFileSync(join(root, f))).digest('base64')}`]);
const template = readFileSync(join(root, 'tools/sw-template.js'), 'utf8');
const version = createHash('sha256').update(JSON.stringify(list) + template).digest('hex').slice(0, 12);
const out = template.replace('__VERSION__', version).replace('__FILES__', `{\n${list.map(([f, h]) => `  '${f}': '${h}',`).join('\n')}\n}`);

if (process.argv.includes('--check')) {
  if (readFileSync(join(root, 'sw.js'), 'utf8') !== out) { console.error('sw.js is out of date. Run: npm run build'); process.exit(1); }
} else { writeFileSync(join(root, 'sw.js'), out); console.log(`sw.js ${version}, ${files.length} files`); }
