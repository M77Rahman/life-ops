// Made by tools/build-sw.mjs. Don't edit sw.js by hand.
const VERSION = '0b390213a344';
const PREFIX = 'm77-life-ops-app-'; // other sites share this address, so only touch our own caches
const CACHE = PREFIX + VERSION;
const FILES = {
  'index.html': 'sha256-IGMPnnnnzkwG8Tf/gOhefxTKQu+Zq/SDg7IgCsmhvf0=',
  'manifest.webmanifest': 'sha256-80jVGAtPaVcCnKa4hwv9uYDXC5YlutXMvhXJpHY802c=',
  'css/app.css': 'sha256-YcvhmH3bWCgXgF6zRNsYndVtkFPf/VegRvaZaWWPkpw=',
  'icons/icon-180.png': 'sha256-GCS4U5LYS/yy9KweKqqbzSMmZhJE6tFSPHuOaSimFX4=',
  'icons/icon-192.png': 'sha256-QJqb7yr0QlL2Jz3pzCOU2f7yDzkAj62fHypJJS1Z0UQ=',
  'icons/icon-512.png': 'sha256-u4DKcGCSqNkK+erHbbUWIb3JlaseR5SblE0C8sK2Fbs=',
  'js/app.js': 'sha256-FumNALBDxZXev3CwPaeaq6H4JUTzF0MSBBapd3W2sJQ=',
  'js/core/backup.js': 'sha256-3wNDC/aCzipFgsMmI56NtOUXbJaGBG2nxSew4UWi500=',
  'js/core/dates.js': 'sha256-Rtzp1f9o/zYIKSG+QSFdiHedg5C7xMI40hnkpQ0tlAw=',
  'js/core/db.js': 'sha256-9SmzY8Z9/H/m+9tyR0tn+5F1k1InV/rkz7iZnvZWIz4=',
  'js/core/lock.js': 'sha256-EGBPmLF2YM8JpmE3EG9PPGx06FU27713Bgpttdd+zRQ=',
  'js/core/migrate.js': 'sha256-m4v5O7rPvMrAaVJ6DjRpJteHwFo6gYE2/kkMR/TjXmI=',
  'js/core/photos.js': 'sha256-HubZfVWtFYcvX5zDIrCSo/oCfQuHwVDkLqOR/xjupMY=',
  'js/core/router.js': 'sha256-D6PEo7aHOyTti+WGa8+fIOEVnyt9kEp9FJta+V3TQJk=',
  'js/core/safety.js': 'sha256-WtN2znginGjFMaGZuVctzoWuMasJNTqdWoXao624bc4=',
  'js/core/schema.js': 'sha256-X2ADPjjXdqkpeBlIcT7FSo/EtGGrJJdgVmvkUn350gc=',
  'js/core/setup.js': 'sha256-ncXYqMGwQmLm0vSBul225y9CbF8iCS0NxMgMS3TDJpg=',
  'js/core/storage.js': 'sha256-73YIyeT4xVQkp4KZRls5aEFAll3pFfhqzGg6Vhpi8fs=',
  'js/core/updates.js': 'sha256-dHWvUCnE9wnVyMvfjvJI4IjH7vpQTHYuuTxwCF/KM6Q=',
  'js/core/util.js': 'sha256-8XiOWlZGpuBA3lSy1HBf7f+EeBLZ3PDE+6WhuZ4Xanc=',
  'js/core/vault.js': 'sha256-WEfAYjHhYA8Rliowt5DddeXfkX8YrolV3Y51rpor7+A=',
  'js/core/version.js': 'sha256-9or1Z8FQzMco/WgsLbVVlFZs4RGu0+u4B7CyYhOv21M=',
  'js/core/zip.js': 'sha256-376TLSXAFEcvMk9JV4h7YhBEL39+KZEZ8HZgfcPcyKc=',
  'js/sections/backup.js': 'sha256-9PCmEN4dHhNecTKk1QmQh9eovwvxlzl9eutNPOW99Rc=',
  'js/sections/list.js': 'sha256-iUH5KigZKzQAqDpu/YkOUdW2URooeunAKiwiqRIaWnc=',
  'js/sections/settings.js': 'sha256-Heq5MxPNS/HjwuvT7u4fmcz/wN+6iKDUAMitzRreoTY=',
  'js/sections/setup-file.js': 'sha256-cuVz6IR9Rfxx9+d/NGyNy398Qr6KEi9zYTCaNGy55Wk=',
  'js/ui/icons.js': 'sha256-MBj9KEBQH/12ErJX68vxhZL7dqFPdjLOQGY9b1pMErw=',
  'js/ui/kit.js': 'sha256-DObIi3fnT336kzZdGUV62Mo37FUOq/X/eBT6QRFudS8=',
  'js/ui/locked.js': 'sha256-4z++clOSQn5ihO1cfCRLxVnn0F7+xYvVUcKVBzgBObQ=',
  'js/ui/theme.js': 'sha256-lZxyYcnw23DdSbumeSx8jMQuEOKpVK5vF3rLTFvYmBA=',
  'vendor/htm.js': 'sha256-qzPdPzgFm5vk1fU1ASju+yNWY5xOC76dnos7p1hH6eQ=',
  'vendor/preact-hooks.js': 'sha256-Ml49kIJ+GvIDrwFiMCpximQ3fq/Lc82TIWGk65JTWl4=',
  'vendor/preact.js': 'sha256-MYWsTNrI8qyAiLaAmFGfQ/UqEasOMG7lIF/UxfYfQLM=',
};
const url = f => new URL(f, self.registration.scope).href;

// Every file must match its fingerprint. If GitHub is halfway through publishing,
// the install fails, the current version carries on, and it tries again later.
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(Object.entries(FILES).map(async ([f, integrity]) => {
      const r = await fetch(url(f), { cache: 'no-store', integrity });
      if (!r.ok) throw new Error(`${f}: ${r.status}`);
      await cache.put(url(f), r);
    }));
  } catch (err) { await caches.delete(CACHE); throw err; }
})()));

// Waits until the app is closed, or until you tap Update.
self.addEventListener('message', e => { if (e.data === 'use-new-version') self.skipWaiting(); });

self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
})()));

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const path = u.origin + u.pathname;
  const home = path === url('') || path === url('index.html');
  const file = home ? url('index.html') : path;
  if (e.request.method !== 'GET' || (!home && !(file.slice(url('').length) in FILES))) return;
  e.respondWith((async () => await (await caches.open(CACHE)).match(file) ?? fetch(e.request))());
});
