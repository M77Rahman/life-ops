// Made by tools/build-sw.mjs. Don't edit sw.js by hand.
const VERSION = '8d71fcd0bd6b';
const PREFIX = 'm77-life-ops-app-'; // other sites share this address, so only touch our own caches
const CACHE = PREFIX + VERSION;
const FILES = {
  'index.html': 'sha256-IGMPnnnnzkwG8Tf/gOhefxTKQu+Zq/SDg7IgCsmhvf0=',
  'manifest.webmanifest': 'sha256-80jVGAtPaVcCnKa4hwv9uYDXC5YlutXMvhXJpHY802c=',
  'css/app.css': 'sha256-yO3A1oMj1VPqZGvYoSSYhM8yHbnXy0jHPLRfug8yoBk=',
  'icons/icon-180.png': 'sha256-GCS4U5LYS/yy9KweKqqbzSMmZhJE6tFSPHuOaSimFX4=',
  'icons/icon-192.png': 'sha256-QJqb7yr0QlL2Jz3pzCOU2f7yDzkAj62fHypJJS1Z0UQ=',
  'icons/icon-512.png': 'sha256-u4DKcGCSqNkK+erHbbUWIb3JlaseR5SblE0C8sK2Fbs=',
  'js/app.js': 'sha256-rse+2i8zgAKzzYUIptzfjsQK79AAVGZ5t/s9oY4XFtg=',
  'js/core/backup.js': 'sha256-kUwqUkT6Pe73FFJdC/GNqNcRWRyKCA2OGovQEHsdtVs=',
  'js/core/dates.js': 'sha256-Gli5nxp3Y3PMVLZ73kgJpJNbDlZt0Itt6CHYVyJFxo0=',
  'js/core/db.js': 'sha256-idJ54io9n2ZaGc3hQfxptKqKPk4JuaWLAtQ6stmmji4=',
  'js/core/lock.js': 'sha256-0Xcu30Z2Imy/XFwpOBdweuh+bs8nTTHO4or+/Wrj8ps=',
  'js/core/migrate.js': 'sha256-m4v5O7rPvMrAaVJ6DjRpJteHwFo6gYE2/kkMR/TjXmI=',
  'js/core/photos.js': 'sha256-3pAQDOJdYW6Na2qUZlbuu9Psx71I8WFS6XXtGOlVA0I=',
  'js/core/prayer.js': 'sha256-8wuyuaMujhG+1ylHxWIYMtn8f4FRVHBqBKRpsZPdt9A=',
  'js/core/router.js': 'sha256-D6PEo7aHOyTti+WGa8+fIOEVnyt9kEp9FJta+V3TQJk=',
  'js/core/safety.js': 'sha256-WtN2znginGjFMaGZuVctzoWuMasJNTqdWoXao624bc4=',
  'js/core/schema.js': 'sha256-X2ADPjjXdqkpeBlIcT7FSo/EtGGrJJdgVmvkUn350gc=',
  'js/core/setup.js': 'sha256-xg0Kj0VbF1WMCzEs8tr75cVfXmfbwXl9Vs7hiaFuYgs=',
  'js/core/storage.js': 'sha256-73YIyeT4xVQkp4KZRls5aEFAll3pFfhqzGg6Vhpi8fs=',
  'js/core/updates.js': 'sha256-iE7coHvVRQKrqo861Hb4LXDkANDooU9je3buYF5OdHY=',
  'js/core/util.js': 'sha256-8XiOWlZGpuBA3lSy1HBf7f+EeBLZ3PDE+6WhuZ4Xanc=',
  'js/core/vault.js': 'sha256-WEfAYjHhYA8Rliowt5DddeXfkX8YrolV3Y51rpor7+A=',
  'js/core/version.js': 'sha256-9cdZVQVjJ+skS/VtRiIcEGY4c0gaQUXbbulFmZoZEyw=',
  'js/core/zip.js': 'sha256-376TLSXAFEcvMk9JV4h7YhBEL39+KZEZ8HZgfcPcyKc=',
  'js/logic/body.js': 'sha256-NBthicokpB6h5+qoH8WW+qVJgTs9TDdsZe7YOqtvWGU=',
  'js/logic/csv.js': 'sha256-RnEK3gdqu5nuGRovPvOt5HI5krG/TlHL5LqZeE5xbkM=',
  'js/logic/day.js': 'sha256-Fj0z+h2KyTI83XBN5hM2s7YmLWUQg8eN1IQmYzKBoRI=',
  'js/logic/deen.js': 'sha256-M7w8viM3297HqnuuWh3JJWdC7ra5HLJr23AKIX5ygLU=',
  'js/logic/dhikr.js': 'sha256-mdUN3zAEtxewbdAdJj3NojEvX6STtjx1VnTo+NjnrJE=',
  'js/logic/gym-plan.js': 'sha256-8OhmHp89pi24V6C7fA0342iF2q6CRToSfxIkK2mEwcQ=',
  'js/logic/gym.js': 'sha256-RqxKbkQd9eYAtrg87XJLHuUncq9y0YEaVV6S00IHGn8=',
  'js/logic/habits.js': 'sha256-7EShT2ytw0MpyAQWAEcvb4POeyZLlZU75MxYbPukjdU=',
  'js/logic/hifz.js': 'sha256-CzV9/g3uP6Aqt3qCsCGUkJArL+9JMxVSrdtPl/VITo0=',
  'js/logic/hijri.js': 'sha256-ruVUyXBSftjRyMt61zq2SCjpwbp5gEWOgzlyc3csnn8=',
  'js/logic/journal.js': 'sha256-sr/3RYakt9a7F8KHHACg1SDdzwlxxP9OLD7wxKScUkE=',
  'js/logic/life.js': 'sha256-pYrL4KMB+nwnnjqTh5G2ZIBO7W82C7Xk6K/Fjb9qmBo=',
  'js/logic/mind.js': 'sha256-pQtiPo1tfP/y91P337V2Dowm55uqTgR1BdIzsSvXoc4=',
  'js/logic/money.js': 'sha256-Ti/G3Whk7yURpmujTy5xx0gtAXVYNx+ZwATLU5SxNBo=',
  'js/logic/review.js': 'sha256-yqhqIKaCByJrzoL+MqKC8eG1og8czagMEv8PckVIJxY=',
  'js/logic/routine.js': 'sha256-81cS7ISqsh4XUN3orrAFkALAY0AiAbGjxb34ErGQd/g=',
  'js/logic/tasks.js': 'sha256-ZKtontTP90dkMrWcnTlSDeSNMe/Z+RR7ntALSpPLoSg=',
  'js/logic/texts.js': 'sha256-7VTFb8P7z+vouVZW8YGklQQTQfqzUsP50f/NfFWu7H8=',
  'js/sections/backup.js': 'sha256-mY0BFeTHVzVuTNN08vHFiKRX9j+PFoOAi63Gy7ODpRg=',
  'js/sections/bills.js': 'sha256-j4Wv3h3o+HAjs8lmBd8De9JlpxY4WZf/S8yDoiufNjo=',
  'js/sections/blocks.js': 'sha256-qEJWlkskdm4KwHQSU6qQcYADl2iTitMhNDq4ZZWzCZM=',
  'js/sections/body.js': 'sha256-A488dPMT0v8c+jC6xGvkDz6vxzcovuBpKw5nAcNohsg=',
  'js/sections/budgets.js': 'sha256-ZAkBLenJGMSvJ+cYqVUAEjGHOxSWSNgw812Q4YFj1dw=',
  'js/sections/cars.js': 'sha256-IRyT4cDEucUMMtOOawgtaUV9Qw1fRmqqBaXVjMXzpz4=',
  'js/sections/decisions.js': 'sha256-aJxTI4xWHs4jVdXo231JL6xKdk/nIP7Gy5PxDXc4UiY=',
  'js/sections/deen.js': 'sha256-LuPbqNW1D8shD1jAGOPdXPzid3RCTmwXN7FeyMnQfFQ=',
  'js/sections/dhikr.js': 'sha256-yAt4RHYRvoPYaX5DKF7zr7HHXDf2JxdCxlM9V1cwPrc=',
  'js/sections/focus.js': 'sha256-TRlkQGjsGE7HuoDzkND8JHwmfwqZhXIYRcvkKqJ0KHE=',
  'js/sections/gym.js': 'sha256-j6TLXznE9M+34yWQpPNVE8ipYUrcL5tMzzEFybod6hY=',
  'js/sections/habit-help.js': 'sha256-s1IJ3y27XJDKmrH3reiVD/URFW3Q/cBBPpX0k+u9kI4=',
  'js/sections/habits.js': 'sha256-UBC0KhrQUjZzsHCJnrZHH+mtvo4n+WhPkrK1fmqcDZk=',
  'js/sections/hifz.js': 'sha256-J+IKYhHqUXk7oYwB+Ecea8ER9y6wuvq6AH/cRL/LvF0=',
  'js/sections/ideas.js': 'sha256-aUEdnB+9YBgBwzY2/CrngP28MWofRDrwxuwHIiAs8WI=',
  'js/sections/import.js': 'sha256-3MHkDSWE4PpPvdt7JkFOCfydXpWJIJK4ybl3N0ORMgM=',
  'js/sections/journal.js': 'sha256-HnR02keLuh0Us0LEfoaqyPyZ9x1SNbNQXaHuzqxU33k=',
  'js/sections/library.js': 'sha256-o6i16/ztapzR0tLOnOTfvBUF+MOgnwQsfekOdAbKHmE=',
  'js/sections/life-dates.js': 'sha256-uAi1xzSE79Ujx/V3YbZJauBlpTCWFZMIetrYaLZbXoo=',
  'js/sections/life-plan.js': 'sha256-cIyP+baH7K6/QTne0SzzQSBBjoaM4XEdceQIH0dbEMA=',
  'js/sections/life-ui.js': 'sha256-sBnJR9i7i/P/9ERc9xSXVeEGrIBttlAkOSBj48NSooM=',
  'js/sections/life.js': 'sha256-vL4wbPD9W2wl+fFWIlgAvv1tqVM1Oy9R2Tsrtxs8+pY=',
  'js/sections/list.js': 'sha256-Nj6PuG997PwieC4jGPwpsg9/I5/M78UqRrKc7xDw4mA=',
  'js/sections/memories.js': 'sha256-NUJMks3KKYgvVpTQ1NZcaPvi76sYa9pBjoq1BktKd90=',
  'js/sections/mind.js': 'sha256-sipdOI0jYv6P3uHvPDWtK6bXYm2BXlkXyHXSlh05RAk=',
  'js/sections/money-ui.js': 'sha256-8dMeFnTRVxoTIVuohw3Ww/6Q+vgqbI9dgumbTqa1agc=',
  'js/sections/money.js': 'sha256-fUVaZ27ne2d6vJDSz+r68M27fKSHbBx0B0zSV5BOgCA=',
  'js/sections/people.js': 'sha256-gcEIMCv2d/+LAtTXcMRT+fxIGdmgEYG8bZ/R43Vaenw=',
  'js/sections/pillars.js': 'sha256-C1cn/JG1S9gwJihDd56BY1OHRZC4ndjXBLyFZwOI7gA=',
  'js/sections/plan.js': 'sha256-HF8DZI1YlXKFx2kK3ChTFKNsZVGw/va9s+y5sWVrcT0=',
  'js/sections/reminders.js': 'sha256-Avk5sXTc3RM6StctaVdnIHGiTok1sDv5qlLaSRwAwUY=',
  'js/sections/review.js': 'sha256-efmdNY8ZDZbXSIaqnmDQ3Th1pWAmBXPhKIzTnZPUR1I=',
  'js/sections/routine.js': 'sha256-8xEQYNaBRQD6OjXnTPaORkUFifXbpZ+krg7FPz3oR/g=',
  'js/sections/salah-ui.js': 'sha256-vw1qanUHJZLywChnwgINkMUBxJvZsYfhdBuIIVBkLOI=',
  'js/sections/savings.js': 'sha256-dOU/6wb9q4Z24BQqnznX7e9zh2ZVglJ9NoYDINszCVA=',
  'js/sections/screen-time.js': 'sha256-7VL9rvvIrCcs6dM2wSVZxn8aO/d/ul+q2WxIic792bg=',
  'js/sections/seasons.js': 'sha256-rh1ooPBjJAxRCt/SsR4DLUiwRgnjBNLB6D+g8hm+vHQ=',
  'js/sections/settings.js': 'sha256-tzKPZkrz4ZsapnxnrS+goU2eHI1LFJqArx+pExv2jm8=',
  'js/sections/setup-file.js': 'sha256-cuVz6IR9Rfxx9+d/NGyNy398Qr6KEi9zYTCaNGy55Wk=',
  'js/sections/spending.js': 'sha256-vtPiEJ4OeHYJH+dAImgL4yUGYL7EnAXXIGR5Ywkkosc=',
  'js/sections/stretch.js': 'sha256-OJ/EzjwuuZkUVVz7CqQoe9rTHFBkCuNX7RcJib1d4xg=',
  'js/sections/struggling.js': 'sha256-OmKeo8jJDSeirZm8gKQZhy5Y365UI6dIIIiXD36NDHE=',
  'js/sections/tasks-ui.js': 'sha256-aFPmunqLlL4jmFEFGkrLKh/Brk0ZCm3WGg/wejthThs=',
  'js/sections/today.js': 'sha256-0Bt75USe2rHV364kznFvYSvkSqV9wLGkRN95PMeqtSs=',
  'js/sections/urge.js': 'sha256-j9g5DzwVyqnbX8aTGOII8neY8XvS49gRe4BT9CQnWGE=',
  'js/sections/zakat.js': 'sha256-7isiHlyBEFknGPTY+HKr/FN5Ce9MKusz3d/cGDw53YE=',
  'js/ui/chart.js': 'sha256-UNItgPU2C3LNNmNdObwwgsQmrcKAiMHmR1GgZEM/NZU=',
  'js/ui/day.js': 'sha256-YQParATxxuN76fi+yYaS78oYX/dpujpMOSJ/UfzMW7g=',
  'js/ui/icons.js': 'sha256-MOA5U6oin8GIv5etP7wYHCbtIxUUtv5Eavwtx90kXU4=',
  'js/ui/kit.js': 'sha256-9YSaV8JbMMqKhpumkBmM6UhMW6Xe3Ijk9isriB6lV8U=',
  'js/ui/locked.js': 'sha256-+W1+f73aKcm/by9FWCLQ3g9+jYopI1YOhiM/YYf+IJI=',
  'js/ui/photo.js': 'sha256-2WnhS+t//EnMGMOZdP8evEy71nfX87Ra/B6RqlMfgdU=',
  'js/ui/text.js': 'sha256-mO5NBweVlWoLtQWNABuAksFsrGXf+XW82j7DOav4w+A=',
  'js/ui/theme.js': 'sha256-lZxyYcnw23DdSbumeSx8jMQuEOKpVK5vF3rLTFvYmBA=',
  'vendor/adhan.js': 'sha256-OndLsDQKw8JcpEBOS0CvXPvHqKrHH1a+8HiBHGx6HEA=',
  'vendor/amiri-quran.woff2': 'sha256-jjg2Dtn3WSMifH7mU5MZCz91RwBiyLfsHaUN05QXogc=',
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
      // GitHub Pages says a file is good for 10 minutes. Safari then keeps it in memory and never asks here, so an
      // update soon after the last one would mix old files with new. These copies say to ask every time.
      await cache.put(url(f), new Response(await r.arrayBuffer(), { headers: { 'content-type': r.headers.get('content-type'), 'cache-control': 'no-cache' } }));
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
