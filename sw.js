// Made by tools/build-sw.mjs. Don't edit sw.js by hand.
const VERSION = 'f45ea75546be';
const PREFIX = 'm77-life-ops-app-'; // other sites share this address, so only touch our own caches
const CACHE = PREFIX + VERSION;
const FILES = {
  'index.html': 'sha256-IGMPnnnnzkwG8Tf/gOhefxTKQu+Zq/SDg7IgCsmhvf0=',
  'manifest.webmanifest': 'sha256-80jVGAtPaVcCnKa4hwv9uYDXC5YlutXMvhXJpHY802c=',
  'css/app.css': 'sha256-qCVPcdPvb/JXIQYg7TCORXKNQThNbGlx7kMuF91kXuQ=',
  'icons/icon-180.png': 'sha256-GCS4U5LYS/yy9KweKqqbzSMmZhJE6tFSPHuOaSimFX4=',
  'icons/icon-192.png': 'sha256-QJqb7yr0QlL2Jz3pzCOU2f7yDzkAj62fHypJJS1Z0UQ=',
  'icons/icon-512.png': 'sha256-u4DKcGCSqNkK+erHbbUWIb3JlaseR5SblE0C8sK2Fbs=',
  'js/app.js': 'sha256-WfySeICCpuyPW0AeUSsIbN12rg6kHzYifvzmaQ7qUIA=',
  'js/core/backup.js': 'sha256-kUwqUkT6Pe73FFJdC/GNqNcRWRyKCA2OGovQEHsdtVs=',
  'js/core/dates.js': 'sha256-Gli5nxp3Y3PMVLZ73kgJpJNbDlZt0Itt6CHYVyJFxo0=',
  'js/core/db.js': 'sha256-D6h7ZJLiFq1dCl0Jls6H0gKNyDUP+PhUwLRISMedytU=',
  'js/core/lock.js': 'sha256-EGBPmLF2YM8JpmE3EG9PPGx06FU27713Bgpttdd+zRQ=',
  'js/core/migrate.js': 'sha256-m4v5O7rPvMrAaVJ6DjRpJteHwFo6gYE2/kkMR/TjXmI=',
  'js/core/photos.js': 'sha256-3pAQDOJdYW6Na2qUZlbuu9Psx71I8WFS6XXtGOlVA0I=',
  'js/core/prayer.js': 'sha256-RFtKlEPJWct2onuyHYJsxpZluQwImeePbn7aqN8R9zA=',
  'js/core/router.js': 'sha256-D6PEo7aHOyTti+WGa8+fIOEVnyt9kEp9FJta+V3TQJk=',
  'js/core/safety.js': 'sha256-WtN2znginGjFMaGZuVctzoWuMasJNTqdWoXao624bc4=',
  'js/core/schema.js': 'sha256-X2ADPjjXdqkpeBlIcT7FSo/EtGGrJJdgVmvkUn350gc=',
  'js/core/setup.js': 'sha256-h8i/NHAGKfLxOe20L6TnGtP/NWrGU1BCy5KGqddzZfg=',
  'js/core/storage.js': 'sha256-73YIyeT4xVQkp4KZRls5aEFAll3pFfhqzGg6Vhpi8fs=',
  'js/core/updates.js': 'sha256-iE7coHvVRQKrqo861Hb4LXDkANDooU9je3buYF5OdHY=',
  'js/core/util.js': 'sha256-8XiOWlZGpuBA3lSy1HBf7f+EeBLZ3PDE+6WhuZ4Xanc=',
  'js/core/vault.js': 'sha256-WEfAYjHhYA8Rliowt5DddeXfkX8YrolV3Y51rpor7+A=',
  'js/core/version.js': 'sha256-L3r5aPpVGkX39GJcyVZGvHM+mypmKoJtWugDOUHphuo=',
  'js/core/zip.js': 'sha256-376TLSXAFEcvMk9JV4h7YhBEL39+KZEZ8HZgfcPcyKc=',
  'js/logic/body.js': 'sha256-NBthicokpB6h5+qoH8WW+qVJgTs9TDdsZe7YOqtvWGU=',
  'js/logic/csv.js': 'sha256-9Zp67XsLIyhN6NHTg2WfQB96KL/thLpZS+6oCUaNQ5A=',
  'js/logic/day.js': 'sha256-Fj0z+h2KyTI83XBN5hM2s7YmLWUQg8eN1IQmYzKBoRI=',
  'js/logic/deen.js': 'sha256-M7w8viM3297HqnuuWh3JJWdC7ra5HLJr23AKIX5ygLU=',
  'js/logic/dhikr.js': 'sha256-4uOYGYdSNWkouwNeNWzPIlZpvydmPksBOvm1m2cKUms=',
  'js/logic/gym-plan.js': 'sha256-8OhmHp89pi24V6C7fA0342iF2q6CRToSfxIkK2mEwcQ=',
  'js/logic/gym.js': 'sha256-wcv/zy7VEkSEnwILek7i8/raZDfpOdCcvd7Iih8IeDc=',
  'js/logic/habits.js': 'sha256-vgA3KEh4Xi/+7yhC8l3CCfotbRg5wdKDNLFT8cLIBqI=',
  'js/logic/hifz.js': 'sha256-CzV9/g3uP6Aqt3qCsCGUkJArL+9JMxVSrdtPl/VITo0=',
  'js/logic/hijri.js': 'sha256-ruVUyXBSftjRyMt61zq2SCjpwbp5gEWOgzlyc3csnn8=',
  'js/logic/journal.js': 'sha256-2OmkvpZ0AHUZCP+zStJrPrA6NxSe0+bzdvG1knnrxf4=',
  'js/logic/life.js': 'sha256-pYrL4KMB+nwnnjqTh5G2ZIBO7W82C7Xk6K/Fjb9qmBo=',
  'js/logic/mind.js': 'sha256-sbd53tYG38wQYqV2dBtw9ZGh76RcxcdTgL5Bx//xaEo=',
  'js/logic/money.js': 'sha256-WjONZs/BbzRpSBnEF4SESS1QAeCyc973OmvJYJvqY0A=',
  'js/logic/review.js': 'sha256-u5QgXD+AbdwIOyKv8K8iict9+QxiXhlX0xgE3Pp4ONM=',
  'js/logic/routine.js': 'sha256-81cS7ISqsh4XUN3orrAFkALAY0AiAbGjxb34ErGQd/g=',
  'js/logic/tasks.js': 'sha256-BcQNLgLS6rJei8j+PU/7dPaMGHueO3IiRveqcqkmnPQ=',
  'js/logic/texts.js': 'sha256-lTU3ZNjS5LB0wX9Mx7VV2LbNdYNNQO0QKgst5LTAInk=',
  'js/sections/backup.js': 'sha256-eVm0rSztS/ftaTLqjU+ga7+cfjyD9D5xO3uh7va3Efc=',
  'js/sections/bills.js': 'sha256-kVvZoa2z92sUpu2cqcj72r49ui3vTS5bbnmgn3PQRkA=',
  'js/sections/blocks.js': 'sha256-or7i+i0+xnlccGxtk6PDegJ8HOQrtxjAXbNh7jW/doQ=',
  'js/sections/body.js': 'sha256-mvaSw8/U8JpDB8R3k6Vtvh7caDlKdYHp+5oeoPiGNB0=',
  'js/sections/budgets.js': 'sha256-ZAkBLenJGMSvJ+cYqVUAEjGHOxSWSNgw812Q4YFj1dw=',
  'js/sections/cars.js': 'sha256-iU0qf+pY045/HYXRu8YarzOS4Qg4HLTQOsPsWqCsQ9o=',
  'js/sections/decisions.js': 'sha256-tVrwp+TyzXDrpRuUo73Q+pCKKucJayEDFc/mztOhAE8=',
  'js/sections/deen.js': 'sha256-N5laJi4mE+7QKzLSLYklDNxfsQ84CPjvzCJTI9PvXhw=',
  'js/sections/dhikr.js': 'sha256-Xpo71GH08sc9+lg67zmtCsaeCkgw7JsiavgiIoSzKq4=',
  'js/sections/focus.js': 'sha256-aHqjt7Ir73Z+zKclEWyhtbvqO8yTCJvYBrFG5zkE9AU=',
  'js/sections/gym.js': 'sha256-lKGklWCdasLAJniKBP/cql2wiAxZ2th3EF1V0wX0NlQ=',
  'js/sections/habit-help.js': 'sha256-s1IJ3y27XJDKmrH3reiVD/URFW3Q/cBBPpX0k+u9kI4=',
  'js/sections/habits.js': 'sha256-B1ZwK1Wi38J/156vAnemjel+pWJNrKrAry2Z0WgaE8g=',
  'js/sections/hifz.js': 'sha256-VvkEGf5Q2swXc/KjCaotI5NWW0AvxiBSUVgyfOjNXrI=',
  'js/sections/ideas.js': 'sha256-2l/1PvDAV4q3Klr+xZsNOrPaKi2YinFVBzXl6GJVUHU=',
  'js/sections/import.js': 'sha256-FVkcdmYbXZz98vSqk5cUa2Se21y1A1nu4yhbSPO1kLU=',
  'js/sections/journal.js': 'sha256-etLnUf0Lj3r7px5cJ5rXlkfRn93kLbljNrpjMuoDo7M=',
  'js/sections/library.js': 'sha256-o6i16/ztapzR0tLOnOTfvBUF+MOgnwQsfekOdAbKHmE=',
  'js/sections/life-dates.js': 'sha256-RXD7G3JpHoYIe97FxgplzmWUraj43BmDxJFSR5Da9n0=',
  'js/sections/life-plan.js': 'sha256-5wboPne5/yoeoHLA0WI13DM0+utW88iTkSna0d8ejJs=',
  'js/sections/life-ui.js': 'sha256-sBnJR9i7i/P/9ERc9xSXVeEGrIBttlAkOSBj48NSooM=',
  'js/sections/life.js': 'sha256-vL4wbPD9W2wl+fFWIlgAvv1tqVM1Oy9R2Tsrtxs8+pY=',
  'js/sections/list.js': 'sha256-Nj6PuG997PwieC4jGPwpsg9/I5/M78UqRrKc7xDw4mA=',
  'js/sections/memories.js': 'sha256-sHM6FCNyKSRQI3XqcvwbBX3Wntt9sB0ARtUGBy5Pv4w=',
  'js/sections/mind.js': 'sha256-fKHuQUO9Zc03GVik0lhBxZjoAnBq2toPfx8iS5w41dA=',
  'js/sections/money-ui.js': 'sha256-00UoED9tlkIBnlfusckqU5UEwWTQR9V8grWs2f4QxlM=',
  'js/sections/money.js': 'sha256-KO5vdBDEOYUNS0TyV7BtOgY5Iddvx7ncSYF4a+v9j5g=',
  'js/sections/people.js': 'sha256-QRC4Nt+ghuEATOQzyII9D+fccQ8maAxvOxRE9ixemaQ=',
  'js/sections/pillars.js': 'sha256-C1cn/JG1S9gwJihDd56BY1OHRZC4ndjXBLyFZwOI7gA=',
  'js/sections/plan.js': 'sha256-Q5tAhC2BBCqC0JjjJF1PWaQ7GlCaCKz+iZ+PV8nqbpU=',
  'js/sections/review.js': 'sha256-Gc/0Pn8VOa4KjiEuNVOqCPoeDQFS1qFO/HyHI9B3upM=',
  'js/sections/routine.js': 'sha256-qnXaBlMT8jDZ35kM/SW7CHHQS8gjDJgPbf5NLdBHyQA=',
  'js/sections/salah-ui.js': 'sha256-6cIX8p8CU/8wLny5K024P3dm3F2Z8NX49JFRRS+s2EY=',
  'js/sections/savings.js': 'sha256-Y4tgBVz5tbc1FgRe7A62QkABCVpCUDzW1+Cu8MwKFME=',
  'js/sections/screen-time.js': 'sha256-9MLdNDvXdhfuRmGEGS5Xh+TWmZXsovZVgE40CNFv9Qg=',
  'js/sections/seasons.js': 'sha256-Bg8o9c+rmWWdewH7/nDlkJJugzN6xbIda0VzEITxL88=',
  'js/sections/settings.js': 'sha256-Heq5MxPNS/HjwuvT7u4fmcz/wN+6iKDUAMitzRreoTY=',
  'js/sections/setup-file.js': 'sha256-cuVz6IR9Rfxx9+d/NGyNy398Qr6KEi9zYTCaNGy55Wk=',
  'js/sections/spending.js': 'sha256-LKxxOZ6UWPT5TLKsdSfB3Xp9fKqaS9APhzecIGkITLg=',
  'js/sections/stretch.js': 'sha256-eRulR33emQ+3FhykI5/6YMzRlgnKvzpzkv2Mxl92NmM=',
  'js/sections/struggling.js': 'sha256-SuU6C9sZu90sgr6gjnc2XJrlpy7+I8CddseK2E55D2k=',
  'js/sections/tasks-ui.js': 'sha256-VWjdZMvZcyuap364NiojjC5CMnh1nMPk3BZ+cyTaxBk=',
  'js/sections/today.js': 'sha256-FTp3YsUyIbqNdiGCQ78/PYrHRRYozLcSStWExH/jYYE=',
  'js/sections/urge.js': 'sha256-PhI+pVdqLAEp5TRuYoYQi7YONQezElnsJoCJf08ibqI=',
  'js/sections/zakat.js': 'sha256-7isiHlyBEFknGPTY+HKr/FN5Ce9MKusz3d/cGDw53YE=',
  'js/ui/chart.js': 'sha256-UNItgPU2C3LNNmNdObwwgsQmrcKAiMHmR1GgZEM/NZU=',
  'js/ui/day.js': 'sha256-YQParATxxuN76fi+yYaS78oYX/dpujpMOSJ/UfzMW7g=',
  'js/ui/icons.js': 'sha256-MOA5U6oin8GIv5etP7wYHCbtIxUUtv5Eavwtx90kXU4=',
  'js/ui/kit.js': 'sha256-suTvHjs3yvdeSApi6zEBUzrnPkXXsmfaLPYAE9sdEwM=',
  'js/ui/locked.js': 'sha256-JBRKWOohd/iyA3NceYHsUdArkZrguH95NM5Rd42RST8=',
  'js/ui/photo.js': 'sha256-2WnhS+t//EnMGMOZdP8evEy71nfX87Ra/B6RqlMfgdU=',
  'js/ui/text.js': 'sha256-XFWZASrkqq27YSeZCdqDjZtu3ieYHSVSolCmTaQAe7w=',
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
