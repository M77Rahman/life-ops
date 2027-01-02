// What the passcode covers, fixed in 0.11.0. The numbers are the findings they prove. Every name is made up.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { both, plus, sleep, picture } from './kit.mjs';

// How much of the screen isn't plain background, from a real screenshot: what a photo of the app would show.
const busy = async h => {
  await h.d.run(() => new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))); await sleep(200); // let it be painted
  const dir = mkdtempSync(join(tmpdir(), 'lo-')), file = join(dir, 'a.png'); let png; try { await h.d.shot(file); png = readFileSync(file).toString('base64'); } finally { rmSync(dir, { recursive: true }); }
  return h.d.run(async b64 => { const i = await createImageBitmap(new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/png' })), c = new OffscreenCanvas(i.width, i.height), x = c.getContext('2d'); x.drawImage(i, 0, 0); const p = x.getImageData(0, 0, i.width, i.height).data, seen = new Map(); for (let n = 0; n < p.length; n += 4) { const k = p[n] << 16 | p[n + 1] << 8 | p[n + 2]; seen.set(k, (seen.get(k) ?? 0) + 1); } return 1 - Math.max(...seen.values()) / (p.length / 4); }, png);
};
const SECRET = ['Fake bad', 'Fake other', 'Fake quit', 'Fake swap', 'Fake stopped', 'Fake place', 'Fake trigger', 'Fake law'];
// Everything on the page, folded away or not, and in boxes.
const shows = async (h, list = SECRET) => { const t = await h.d.run(() => document.body.textContent + [...document.querySelectorAll('input,textarea')].map(i => i.value).join()); return list.filter(x => t.includes(x)); };
const habit = (id, name, kind, o) => ({ id, name, kind, ...o });
const fill = async (h, today) => h.seed({
  habits: [habit('core', 'Fake core', 'core', { periods: [{ from: plus(today, -3), to: null }] }), habit('bad', 'Fake bad', 'bad', { cleanFrom: plus(today, -20), replacement: 'Fake swap', invisible: 'Fake law' }), habit('two', 'Fake other', 'bad', { cleanFrom: plus(today, -9) }), habit('quit', 'Fake quit', 'quit', { quitDate: plus(today, 9) }), habit('off', 'Fake stopped', 'bad', { cleanFrom: plus(today, -50), archived: true })],
  urges: [{ id: 'u', date: plus(today, -1), startedAt: `${plus(today, -1)}T12:00:00.000Z`, habitId: 'bad', place: 'Fake place', trigger: 'Fake trigger', strength: 3, result: 'gave' }],
});

await both('today', async ({ it, server }) => {
  // ---- 3.1 the app switcher ----
  await it('3.1 the cover hides an open form too, and nothing you’re typing is lost', async h => {
    await h.setPasscode(); await h.go('money/bills', 'Bills'); await h.d.tap('Add a bill'); await h.d.type('Bill', 'Fake secret bill'); await h.d.type('Amount', '12'); assert.ok(await busy(h) > .1, 'the form fills the screen');
    const at = () => h.d.run(() => { const i = document.activeElement; return [i?.tagName, i?.value]; }), before = await at(); assert.deepEqual(before, ['INPUT', '12']);
    await h.hide(true); const left = await busy(h); assert.ok(left < .02, `${Math.round(left * 100)}% of the screen still shows something`);
    await h.hide(false); assert.ok(await busy(h) > .1); assert.deepEqual(await at(), before); await h.holds('Bill', 'Fake secret bill'); assert.ok(!(await h.d.text()).includes('Discard what you typed?'));
    await h.inSheet('Close'); await h.inSheet('Keep editing'); await h.inSheet('Close'); await h.inSheet('Discard'); await h.closed();
    await h.hide(true); assert.ok(await busy(h) < .02, 'a page without a form is still covered'); await h.hide(false);
    await h.go('plan', 'Plan'); await h.hide(true); assert.ok(await busy(h) > .05, 'a page that isn’t private isn’t covered'); await h.hide(false);
  });

  // ---- 3.2 the page you get when your data can't be opened ----
  await it('3.2 with a passcode set, a backup can’t be saved without it when the app won’t open', async h => {
    await h.seed({ notes: [{ id: 'n', date: '2030-01-01', section: 'Fake', text: 'Fake secret words' }] });
    await h.go('settings/lock', 'Passcode'); await h.d.type('New passcode', '2468'); await h.d.type('New passcode again', '2468'); await h.d.tap('Save passcode'); await h.d.see('Save your recovery code'); const code = await h.d.run(() => document.querySelector('.code').innerText); await h.d.tap('I’ve saved it'); await h.d.tap('Done'); await h.d.see('Lock now');
    await h.d.goto(`${server.url}tests/browser/harness.html`); await h.d.waitFor(() => window.ready); await h.d.run(() => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops', 99); r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = no; r.onblocked = no; }));
    const start = async () => { await h.d.goto('about:blank'); await h.d.goto(server.url); await h.d.see('Your data is safe'); await h.d.run(() => { navigator.canShare = () => true; navigator.share = async ({ files }) => { window.shared = files[0]; }; }); await h.d.tap('Make a backup file'); }, ready = () => h.d.waitFor(() => !document.querySelector('[aria-busy]')), got = () => h.d.run(() => !!window.shared);
    await start(); await h.d.see('Enter your passcode'); assert.equal(await got(), false); assert.ok(!(await h.d.text()).includes('Backup ready'));
    for (let i = 0; i < 5; i++) { await h.d.type('Passcode', '1111'); await h.d.tap('Make a backup file'); await h.d.see('Wrong passcode.'); await ready(); }
    await start(); await h.d.type('Passcode', '2468'); await h.d.tap('Make a backup file'); await h.d.see('Too many tries'); assert.equal(await got(), false); assert.ok(!(await h.d.text()).includes('Backup ready')); // closing the app doesn't start the tries again
    await h.raw('meta', { ...(await h.rows('meta')).find(m => m.id === 'lock'), waitUntil: 0 });
    await h.d.type('Passcode', '2468'); await h.d.tap('Make a backup file'); await h.d.tap('Save to Files'); await h.d.waitFor(() => window.shared); assert.match(await h.d.run(() => window.shared.text()), /Fake secret words/); assert.equal((await h.rows('meta')).find(m => m.id === 'lock').fails, 0);
    await start(); await h.d.tap('I forgot my passcode'); await h.d.type('Recovery code', code.toLowerCase()); await h.d.tap('Make a backup file'); await h.d.tap('Save to Files'); await h.d.waitFor(() => window.shared);
    // The phone is full, so the tries can't be written down. The right passcode still works.
    await start(); await h.d.run(() => { IDBObjectStore.prototype.put = () => { throw new DOMException('Fake full phone', 'QuotaExceededError'); }; }); await h.d.type('Passcode', '1111'); await h.d.tap('Make a backup file'); await h.d.see('Wrong passcode.'); await ready(); assert.equal(await got(), false); assert.ok(!(await h.d.text()).includes('Backup ready')); await h.d.type('Passcode', '2468'); await h.d.tap('Make a backup file'); await h.d.tap('Save to Files'); await h.d.waitFor(() => window.shared);
    if (h.d.errors) h.d.errors = h.d.errors.filter(e => !/newer version|Fake full phone/.test(e));
  });

  // ---- 3.3 bad habits, urges and progress photos ----
  await it('3.3 bad habits, their swaps and urge history need the passcode, and good habits don’t', async (h, today) => {
    await fill(h, today); await h.go('habits', 'Habits'); await h.d.see('Fake bad'); await h.d.see('Fake swap'); await h.setPasscode();
    for (const hash of ['habits', 'today/habits']) { await h.open(hash); await h.d.see('Fake core'); assert.deepEqual(await shows(h), [], hash); await h.d.see('Unlock to see the habits you’re breaking'); }
    await h.go('habits/habit/core', 'Fake core'); await h.d.see('Last 4 weeks');
    for (const [hash, title] of [['habits/habit/bad', 'Habit'], ['habits/habit/quit', 'Habit'], ['habits/habit/off', 'Habit'], ['habits/urges', 'Urges'], ['habits/swaps', 'Replacement pairs']]) { await h.go(hash, title); await h.d.see('Enter your passcode'); assert.deepEqual(await shows(h), [], hash); }
    await h.unlock(); await h.d.see('Fake swap'); await h.go('habits/urges', 'Urges'); await h.d.see('Fake trigger'); await h.go('habits/habit/bad', 'Fake bad'); await h.d.see('Fake law'); await h.hide(true); assert.ok(await busy(h) < .02, 'covered in the app switcher'); await h.hide(false); await h.go('habits', 'Habits'); await h.d.see('Fake other'); await h.hide(true); assert.ok(await busy(h) < .02); await h.hide(false);
    await h.open('habits'); await h.d.tap('Unlock to see the habits you’re breaking'); await h.unlock(); await h.d.see('Fake bad'); await h.hit('^Stopped habits', 'summary'); await h.d.see('Fake stopped');
  });
  await it('3.3 the urge button works without the passcode, and shows nothing you’ve logged before', async (h, today) => {
    await fill(h, today); await h.setPasscode(); await h.open('today'); assert.deepEqual(await shows(h), []); await h.d.tap('I have an urge'); await h.d.see('Wait this out'); await h.d.see('Do this instead'); await h.d.see('How did it end?'); await sleep(300); assert.deepEqual(await shows(h), []);
    await h.d.type('Place', 'Fake now'); await h.hit('^It passed$|^Passed'); await h.d.see('You beat that one'); assert.deepEqual(await shows(h), []); assert.ok(!(await h.d.text()).includes('beaten so far')); const [u] = (await h.count('urges', 2)).filter(u => u.id !== 'u'); assert.deepEqual([u.result, u.place, u.habitId], ['passed', 'Fake now', null]);
    // Giving in has to say to what, and those names are private, so that one asks.
    await h.open('today'); await h.d.tap('I have an urge'); await h.d.see('Wait this out'); await h.hit('gave in$'); await h.d.see('Enter your passcode'); assert.deepEqual(await shows(h), []); await h.unlock(); await h.d.see('Which one did you give in to?'); await h.hit('^Fake other$', '[role=alert] button'); await h.d.see('One slip, not two'); await h.d.see('Open Fake other'); assert.ok((await h.rows('urges')).some(u => u.habitId === 'two' && u.result === 'gave'));
    // What you'd typed before it locked is hidden when you come back, and kept.
    await h.open('today'); await h.d.tap('I have an urge'); await h.d.type('Trigger', 'Fake trigger'); await sleep(600); await h.open('habits/urge'); await h.d.see('Wait this out'); await sleep(200); assert.deepEqual(await shows(h), []); assert.ok(!await h.d.run(() => [...document.querySelectorAll('input')].some(i => i.value))); await h.d.tap('Unlock to see what you logged'); await h.unlock(); await h.holds('Trigger', 'Fake trigger'); await h.d.see('Fake bad');
  });
  await it('3.3 “I’m struggling” still opens without the passcode, and progress photos don’t', async (h, today) => {
    await h.seed({ measures: [{ id: `${today}|photos`, date: today, kind: 'photos', photos: { front: 'p' } }] }); await h.d.run(async b => { const { db } = await import('/life-ops/js/core/db.js'); await db.put('photos', { id: 'p', type: 'image/png', bytes: new Uint8Array(b).buffer }); }, picture());
    await h.go('body/photos', 'Photos'); await h.d.see('No passcode yet'); await h.d.waitFor(() => document.querySelector('img.photo'), null, 'the photo'); await h.setPasscode();
    await h.open('body/photos'); await h.d.see('Enter your passcode'); assert.ok(!await h.d.run(() => !!document.querySelector('img.photo'))); assert.ok(!(await h.d.text()).includes('Add photos')); await h.unlock(); await h.d.waitFor(() => document.querySelector('img.photo'), null, 'the photo');
    await h.open('mind/struggling'); await h.d.see('Call Samaritans'); await h.d.see('Write it down'); assert.ok(!(await h.d.text()).includes('Enter your passcode'));
  });
  await it('3.3 adding a habit to break asks for the passcode, and keeps what you typed', async (h, today) => {
    await fill(h, today); await h.setPasscode(); await h.open('habits'); await h.d.tap('Add habit'); await h.d.type('Habit', 'Fake new one'); await h.hit('^Bad$|^Breaking$|^Break', '.sheet [aria-label="Kind"] button'); await h.d.see('Enter your passcode'); await h.unlock(); await h.holds('Habit', 'Fake new one'); await h.d.type('Instead, I’ll…', 'Fake swap two').catch(() => {}); await h.inSheet('Save habit'); await h.closed(); assert.ok((await h.rows('habits')).some(x => x.name === 'Fake new one' && x.kind === 'bad'));
    await h.open('habits'); await h.d.tap('Add habit'); await h.d.type('Habit', 'Fake good one'); await h.inSheet('Save habit'); await h.closed(); await h.d.see('Fake good one'); // no passcode needed
  });
  await it('3.3 the passcode page says what it covers', async h => { await h.go('settings/lock', 'Passcode'); await h.d.see('habits you’re breaking'); await h.d.see('urge history'); await h.d.see('progress photos'); });
});
