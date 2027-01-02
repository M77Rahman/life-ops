// Serves the repo at /life-ops/, the same address shape as GitHub Pages.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, normalize, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.woff2': 'font/woff2' };

// `overrides` lets a test publish a pretend new version: Map(path -> text). `age` on the result is how many
// seconds ago the files were sent, as the phone sees it.
export function serve({ port = 0, overrides = new Map() } = {}) {
  const me = { overrides, age: 0 };
  const server = http.createServer(async (q, r) => {
    const path = decodeURIComponent(new URL(q.url, 'http://x').pathname);
    if (!path.startsWith('/life-ops/')) { r.writeHead(404).end(); return; }
    const file = normalize(path.slice(10) || 'index.html');
    if (file.startsWith('..') || file.startsWith('.git')) { r.writeHead(403).end(); return; }
    try {
      const body = overrides.get(file) ?? await readFile(join(root, file));
      r.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'max-age=600', date: new Date(Date.now() - me.age * 1000).toUTCString() }).end(body);
    } catch { r.writeHead(404).end('Not found'); }
  });
  return new Promise(ok => server.listen(port, 'localhost', () => ok(Object.assign(me, {
    url: `http://localhost:${server.address().port}/life-ops/`, port: server.address().port,
    stop: () => new Promise(d => { server.close(d); server.closeAllConnections(); }),
    again: () => new Promise(d => server.listen(me.port, 'localhost', d)),
  }))));
}
if (import.meta.url === `file://${process.argv[1]}`) console.log((await serve({ port: 8080 })).url);
