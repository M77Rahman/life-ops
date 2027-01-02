// The real app, used through its screens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

const read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
const setup = read('docs/SETUP-FORMAT.md').match(/```json\n([\s\S]*?)```/)[1];

// Publishes a pretend new version: one changed file, and a service worker that lists it.
function publish(s, text) {
  const css = read('css/app.css') + `\n/* ${text} */`;
  const sw = read('sw.js').replace(/VERSION = '[^']*'/, `VERSION = '${text}'`).replace(/('css\/app\.css': ')[^']*/, `$1sha256-${createHash('sha256').update(css).digest('base64')}`);
  s.overrides.set('css/app.css', css); s.overrides.set('sw.js', sw);
}
const caches_ = d => d.run(async () => (await caches.keys()).filter(k => k.startsWith('m77-life-ops-app-')));

test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve();
  let d;
  t.after(async () => { await d?.stop(); await s.stop(); });
  const open = async (hash = '') => { await d.rest(); await d.goto('about:blank'); await d.goto(s.url + hash); await d.see('More'); };
  const it = (name, fn) => t.test(name, async () => {
    await d?.stop(); s.overrides.clear(); d = await launch(engine); await open(); await fn();
    if (d.errors) assert.deepEqual(d.errors, []);
  });
  const active = () => d.waitFor(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');

  await it('every section and settings page opens, with nothing wider than the screen', async () => {
    for (const p of ['life', 'life/year', 'life/year/2020', 'life/timeline', 'life/memories', 'life/dates', 'life/islamic', 'life/people', 'life/plan/none', 'today', 'today/blocks', 'today/habits', 'today/dates', 'today/ideas', 'today/2020-01-01', 'habits', 'habits/habit/none', 'habits/urge', 'habits/urges', 'habits/swaps', 'habits/scorecard', 'habits/screen-time', 'habits/bored', 'habits/help', 'routine', 'routine/checklist', 'routine/checklist/edit', 'routine/templates', 'routine/template/new', 'routine/sleep', 'routine/times', 'body/gym/none', 'body/lift/bench', 'body/plan', 'body/plan/push', 'body/old', 'body/history', 'body/weight', 'body/calories', 'body/food', 'body/food/2020-01-01', 'body/food/edit', 'body/waist', 'body/photos', 'body/performance', 'body/stretch', 'mind', 'mind/pillars', 'mind/pillar/knowledge', 'mind/pillar/discipline', 'mind/pillar/none', 'mind/deep', 'mind/learning', 'mind/library', 'mind/book/none', 'mind/decisions', 'mind/decision/none', 'mind/setbacks', 'mind/struggling', 'mind/struggles', 'mind/trait', 'deen/2020-01-01', 'deen/times', 'deen/makeup', 'deen/quran', 'deen/hifz', 'deen/hifz/para-30', 'deen/hifz/teacher', 'deen/hifz/order', 'deen/hifz/2020-01-01', 'deen/dhikr/fajr', 'deen/dhikr/morning', 'deen/dhikr/any', 'deen/dhikr/sleep', 'deen/sunnah', 'deen/knowledge', 'deen/fasting', 'deen/ramadan', 'deen/umrah', 'journal/past', 'journal/2020-01-01', 'plan', 'journal', 'deen', 'body', 'habits', 'routine', 'mind', 'money', 'money/spending', 'money/sort', 'money/review', 'money/budgets', 'money/bills', 'money/import', 'money/words', 'money/savings', 'money/net-worth', 'money/family', 'money/cars', 'money/car/none', 'money/zakat', 'money/none', 'life', 'review', 'review/week/2020-01-06', 'review/week/none', 'review/trends', 'review/trends/weight', 'review/trends/none', 'review/patterns', 'more', 'settings', 'settings/about', 'settings/theme', 'settings/lock', 'settings/backup', 'settings/setup', 'settings/storage', 'nonsense']) {
      await d.run(p => { location.hash = `#/${p}`; }, p);
      await d.waitFor(() => document.querySelector('h1')?.innerText);
      assert.equal(await d.run(async () => { for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); return document.documentElement.scrollWidth <= innerWidth; }), true, p);
      const small = await d.run(() => [...document.querySelectorAll('button,a,input:not(.hidden-input,.switch),textarea,select')].filter(e => e.getBoundingClientRect().height < 44).map(e => e.innerText || e.type));
      assert.deepEqual(small, [], `${p}: too small to tap`);
    }
    await d.run(() => { location.hash = '#/settings/storage'; });
    await d.waitFor(() => /Protected storage\s+(Granted|Not granted|Not supported)/.test(document.body.innerText));
  });

  await it('big amounts stay on one line', async () => {
    await d.run(async () => { const { db } = await import('./js/core/db.js'), { lifeDay } = await import('./js/core/prayer.js'), t = { date: lifeDay(), text: '', categoryId: 'fun', sorted: true, from: null }; await db.put('transactions', { ...t, id: 'a', amount: -1234567, kind: 'spend' }); await db.put('transactions', { ...t, id: 'b', amount: 12345678, kind: 'income' }); });
    await open('#/money/spending'); await d.see('12,345.67'); const tall = await d.run(() => [...document.querySelectorAll('.sum3 b')].map(b => b.getBoundingClientRect()).map(r => [Math.round(r.height), r.right <= innerWidth])); assert.equal(tall.length, 3); assert.ok(tall.every(([h, fits]) => h < 32 && fits), JSON.stringify(tall)); assert.equal(await d.run(() => document.documentElement.scrollWidth <= innerWidth), true);
  });

  await it('works with the server switched off, and keeps what was typed', async () => {
    await active();
    await open('#/settings/about');
    await d.type('Height (cm)', '150'); await d.tap('Save'); await d.see('Saved');
    await s.stop();
    try {
      await open('#/settings/about');
      await d.waitFor(() => [...document.querySelectorAll('input')].some(i => i.value === '150'));
      for (const p of ['money', 'settings/storage']) { await d.run(p => { location.hash = `#/${p}`; }, p); await d.waitFor(() => document.querySelector('h1')); }
      await d.see('Ready');
    } finally { Object.assign(s, await serve({ port: s.port, overrides: s.overrides })); }
  });

  await it('an update never reloads the app while something is half-typed', async () => {
    await active(); await open('#/settings/about');
    const old = await caches_(d);
    await d.type('Height (cm)', '17'); await d.run(() => { window.sameTab = true; });
    publish(s, 'pretend-update');
    await d.run(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });
    await d.see('Update ready');
    await new Promise(r => setTimeout(r, 1500));
    const held = () => d.run(() => window.sameTab === true && [...document.querySelectorAll('input')].some(i => i.value === '17'));
    assert.equal(await held(), true);
    await d.tap('Update'); await d.see('Save or cancel what you’ve started first.');
    await new Promise(r => setTimeout(r, 800));
    assert.equal(await held(), true);
    // another window moving to the new version must not reload this one either
    await d.run(async () => { (await navigator.serviceWorker.getRegistration()).waiting.postMessage('use-new-version'); });
    await d.waitFor(async () => !(await navigator.serviceWorker.getRegistration()).waiting);
    await new Promise(r => setTimeout(r, 800));
    assert.equal(await held(), true);
    await d.type('Height (cm)', '170'); await d.tap('Save'); await d.see('Saved');
    await d.run(() => document.activeElement.blur());
    await d.tap('Update');
    await d.waitFor(() => window.sameTab === undefined && [...document.querySelectorAll('input')].some(i => i.value === '170'));
    assert.deepEqual(await caches_(d), ['m77-life-ops-app-pretend-update']); assert.equal(old.length, 1);
  });

  await it('saving still works after leaving the page in the middle of a read', async () => {
    for (let i = 0; i < 25; i++) {
      await open('#/settings/about'); await d.type('Height (cm)', String(150 + i % 2)); await d.tap('Save'); await d.see('Saved');
    }
  });

  await it('a half-published update is ignored', async () => {
    await active(); await open();
    const old = await caches_(d);
    publish(s, 'broken'); s.overrides.set('css/app.css', 'not the listed file');
    await d.run(async () => { const r = await navigator.serviceWorker.getRegistration(); window.tried = 0; r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { window.tried = w.state; }); }); await r.update().catch(() => {}); });
    await d.waitFor(() => window.tried === 'redundant'); // the install was refused
    await d.waitFor(async v => JSON.stringify((await caches.keys()).sort()) === v, JSON.stringify([...old].sort()), 'the broken version to be cleared away');
    assert.ok(!(await d.text()).includes('Update ready'));
    if (d.errors) d.errors = d.errors.filter(e => !/integrity/.test(e)); // the browser reports the mismatch we made
  });

  await it('passcode: set, lock, wrong tries, recovery code, turn off', async () => {
    await d.run(() => { location.hash = '#/money'; }); await d.see('No passcode yet'); await d.tap('Set a passcode');
    await d.type('New passcode', '2468'); await d.type('New passcode again', '2469'); await d.tap('Save passcode'); await d.see('don’t match');
    await d.type('New passcode again', '2468'); await d.tap('Save passcode'); await d.see('Save your recovery code');
    const code = await d.run(() => document.querySelector('.code').innerText);
    await d.tap('I’ve saved it'); await d.tap('Done'); await d.see('Lock now');
    await open('#/money'); // closing the app locks it
    await d.see('Enter your passcode'); assert.ok(!(await d.text()).includes('Add a spend'));
    for (const p of ['journal', 'review', 'settings/backup', 'settings/lock']) { await d.run(p => { location.hash = `#/${p}`; }, p); await d.see('Locked'); }
    for (let i = 0; i < 5; i++) { await d.type('Passcode', '1111'); await d.tap('Unlock'); await d.see('Wrong passcode.'); await d.waitFor(() => !document.querySelector('[aria-busy]')); await d.type('Passcode', ''); }
    await open('#/money'); // closing the app doesn't reset the wait
    await d.type('Passcode', '2468'); await d.tap('Unlock'); await d.see('Too many tries');
    await d.run(() => new Promise(ok => { const r = indexedDB.open('m77-life-ops'); r.onsuccess = () => { const t = r.result.transaction('meta', 'readwrite'), o = t.objectStore('meta'), g = o.get('lock'); g.onsuccess = () => o.put({ ...g.result, waitUntil: 0 }); t.oncomplete = () => { r.result.close(); ok(); }; }; }));
    await open('#/money'); await d.tap('I forgot my passcode');
    await d.type('Recovery code', code.toLowerCase().replaceAll('-', ' ')); await d.type('New passcode', '1357'); await d.tap('Set new passcode');
    await d.see('Save your recovery code');
    assert.notEqual(await d.run(() => document.querySelector('.code').innerText), code);
    await d.tap('I’ve saved it'); await d.tap('Done');
    await open('#/money'); await d.type('Passcode', '1357'); await d.tap('Unlock'); await d.see('Add a spend');
    await d.run(() => { location.hash = '#/settings/lock'; }); await d.tap('Turn off passcode'); await d.type('Current passcode', '1357'); await d.tap('Turn off');
    await d.see('Set a passcode');
  });

  await it('setup file: errors, preview, import, second run', async () => {
    await d.run(() => { location.hash = '#/settings/setup'; }); await d.see('Choose setup file');
    await d.choose('a.json', '{"kind":"life-ops-setup","format":1,"dates":[{"id":"a","title":"x","date":"2030-02-30"}]}');
    await d.see('dates[0].date must be a real date');
    await d.choose('b.json', setup); await d.see('to add'); await d.see('Example event');
    await d.tap('Cancel'); await d.choose('b.json', setup);
    await d.waitFor(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.startsWith('Import ')); if (!b) return false; b.click(); b.click(); return true; });
    await d.see('Import finished');
    await d.choose('b.json', setup); await d.see('Nothing to import'); await d.see('already on your phone');
    await d.tap('Done');
  });

  await it('backup and restore through the screens, with a password', async () => {
    await d.run(() => { location.hash = '#/settings/about'; }); await d.type('Height (cm)', '150'); await d.tap('Save'); await d.see('Saved');
    await d.run(() => { location.hash = '#/today'; }); await d.see('Time to back up'); await d.tap('Back up');
    await d.run(() => { navigator.canShare = () => true; navigator.share = async ({ files }) => { window.shared = files[0]; if (window.cancel) throw new DOMException('', 'AbortError'); }; window.cancel = true; });
    await d.type('Backup password', 'short'); await d.type('Password again', 'short'); await d.tap('Make backup'); await d.see('at least 8');
    await d.type('Backup password', 'fake password'); await d.type('Password again', 'fake password'); await d.tap('Make backup'); await d.see('Backup ready');
    await d.tap('Save to Files'); await d.waitFor(() => window.shared); await d.see('Never'); // closing the share sheet isn't a backup
    await d.run(() => { window.cancel = false; }); await d.tap('Save to Files'); await d.see('Backup saved'); await d.gone('Never');
    await d.run(() => { location.hash = '#/settings/about'; }); await d.type('Height (cm)', '199'); await d.tap('Save'); await d.see('Saved');
    await d.run(() => { location.hash = '#/settings/backup'; }); await d.see('Choose backup file');
    const bytes = await d.run(async () => [...new Uint8Array(await window.shared.arrayBuffer())]);
    assert.match(await d.run(() => window.shared.name), /^life-ops-backup-\d{4}-\d\d-\d\d-\d{4}\.lifeops$/);
    await d.choose('x.lifeops', bytes);
    await d.waitFor(() => [...document.querySelectorAll('button')].some(b => b.innerText.trim() === 'Open backup'));
    const enter = v => d.run(v => { const i = [...document.querySelectorAll('input[type=password]')].at(-1); i.value = v; i.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    await enter('wrong password'); await d.tap('Open backup'); await d.see('didn’t open the file');
    await enter('fake password'); await d.tap('Open backup'); await d.see('This replaces everything');
    await d.waitFor(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Replace everything'); if (!b) return false; b.click(); b.click(); return true; });
    await d.see('What was here before'); await d.see('before a restore');
    assert.equal(await d.run(() => document.querySelectorAll('.row .btn').length), 1); // a double tap made one safety copy
    await d.run(() => { location.hash = '#/settings/about'; }); await d.waitFor(() => [...document.querySelectorAll('input')].some(i => i.value === '150'));
    await d.run(() => { location.hash = '#/today'; }); await d.see('Top 3 tasks'); await d.gone('Time to back up');
  });

  await it('a download only counts as a backup once you confirm the file is there', async () => {
    await d.run(() => { location.hash = '#/settings/backup'; }); await d.see('Protect with a password');
    await d.run(() => { navigator.canShare = () => false; window.names = []; HTMLAnchorElement.prototype.click = function () { window.names.push(this.download); }; document.querySelector('.switch').click(); });
    const never = () => d.run(() => /Last backup\s+Never/.test(document.body.innerText));
    await d.see('Anyone who gets this file'); await d.tap('Make backup'); await d.see('Backup ready');
    await d.tap('Save to Files'); await d.see('Is the file there?');
    assert.equal((await d.run(() => window.names)).length, 1); assert.equal(await never(), true);
    await d.tap('No'); await d.gone('Is the file there?'); assert.equal(await never(), true);
    await d.tap('Save to Files'); await d.see('Is the file there?');
    await open('#/settings/backup'); await d.see('Never'); // closing the app without answering isn't a yes
    await d.run(() => { navigator.canShare = () => false; HTMLAnchorElement.prototype.click = () => {}; document.querySelector('.switch').click(); });
    await d.see('Anyone who gets this file'); await d.tap('Make backup'); await d.tap('Save to Files'); await d.tap('Yes, it’s there'); await d.see('Backup saved'); await d.gone('Never');
    // a share sheet that breaks falls back to a download, which needs the same yes
    await d.tap('Done'); await d.run(() => { navigator.canShare = () => true; navigator.share = async () => { throw new Error('broken'); }; });
    const before = await d.run(() => document.querySelector('.value').innerText);
    await d.tap('Make backup'); await d.tap('Save to Files'); await d.see('Is the file there?');
    assert.equal(await d.run(() => document.querySelector('.value').innerText), before);
  });

  if (engine === 'chromium') await it('tabs sit low on the screen and stay clear of the home indicator', async () => {
    const cdp = await d.ctx.newCDPSession(d.p);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 62, bottom: 34 } });
    await d.waitFor(() => getComputedStyle(document.querySelector('.tabs')).paddingBottom === '22px');
    const gaps = await d.run(() => [...document.querySelectorAll('.tabs a')].map(a => { const r = document.createRange(); r.selectNodeContents(a); return Math.round(innerHeight - r.getBoundingClientRect().bottom); }));
    for (const g of gaps) assert.ok(g >= 21 && g <= 30, `label ends ${g}px above the bottom`); // the indicator takes the lowest 13px or so
  });

  await it('data from a newer version is left alone, and can still be rescued', async () => {
    await d.run(() => { location.hash = '#/settings/about'; }); await d.type('Height (cm)', '150'); await d.tap('Save'); await d.see('Saved');
    await d.goto(s.url + 'tests/browser/harness.html'); await d.waitFor(() => window.ready);
    await d.run(() => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops', 99); r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = no; r.onblocked = no; }));
    await d.goto(s.url); await d.see('Your data is safe'); await d.see('newer version');
    await d.run(() => { navigator.canShare = () => true; navigator.share = async ({ files }) => { window.shared = files[0]; }; });
    await d.tap('Make a backup file'); await d.tap('Save to Files'); await d.waitFor(() => window.shared); await d.see('Backup saved');
    assert.match(await d.run(() => window.shared.text()), /"id":"profile.heightCm","value":150/);
    if (d.errors) d.errors = d.errors.filter(e => !/newer version/.test(e));
  });

  if (engine === 'chromium') await it('makes no outside requests, and the day rolls over at 03:00 on a clock-change night', async () => {
    assert.ok(d.requests.length > 10);
    assert.deepEqual(d.requests.filter(u => !u.startsWith(s.url) && !/^(about|blob|data):/.test(u)), []);
    const blocked = await d.run(async () => { try { await fetch('https://example.com/'); return false; } catch { return true; } });
    assert.equal(blocked, true); d.errors = []; // the browser reports the block we caused
    await d.p.clock.install({ time: new Date('2030-03-31T00:30:00Z') });
    await open(); await d.see('Saturday 30 March');
    await d.p.clock.fastForward(60 * 60000); await d.see('Saturday 30 March'); // now 02:30
    await d.p.clock.fastForward(31 * 60000); await d.see('Sunday 31 March');
  });
}))));
