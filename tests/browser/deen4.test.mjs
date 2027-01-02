// Hifz, dhikr, the witr tick, fasting, Ramadan and Umrah through their screens.
// Page numbers and dates are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const rows = (d, store) => d.run(s => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops'); r.onerror = no; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); ok(g.result); }; }; }), store);
const row = async (d, store, id) => (await rows(d, store)).find(r => r.id === id);
const day = (d, n = 0) => d.run(async n => { const { lifeDay } = await import('./js/core/prayer.js'), { addDays } = await import('./js/core/dates.js'); return addDays(lifeDay(), n); }, n);
// The latest given weekday before today (0 = Sunday), so tests pass whatever day they run.
const last = (d, wd, before = 0) => d.run(async ([wd, b]) => { const { lifeDay } = await import('./js/core/prayer.js'), { addDays, weekday } = await import('./js/core/dates.js'); let x = addDays(lifeDay(), -1 - b); while (weekday(x) !== wd) x = addDays(x, -1); return x; }, [wd, before]);
const plus = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
const seed = (d, recs) => d.run(async recs => { const { db } = await import('./js/core/db.js'); for (const [s, l] of Object.entries(recs)) for (const r of l) await db.put(s, r); }, recs);
const pages = (n, known = 0) => Array.from({ length: n }, (_, i) => ({ id: `1-${String(i + 1).padStart(3, '0')}`, para: 1, n: i + 1, page: 901 + i, known: i < known }));
const res = (date, n, mistakes) => ({ id: `${date}|1-${String(n).padStart(3, '0')}`, date, pageId: `1-${String(n).padStart(3, '0')}`, mistakes });

test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve();
  let d;
  t.after(async () => { await d?.stop(); await s.stop(); });
  const open = async hash => { await d.rest(); await d.goto('about:blank'); await d.goto(`${s.url}#/${hash}`); await d.see('More'); };
  const go = async (hash, see) => { await d.run(h => { location.hash = `#/${h}`; }, hash); await d.waitFor(t => document.querySelector('h1')?.innerText.trim() === t, see, `the ${see} page`); };
  const only = process.env.ONLY && new RegExp(process.env.ONLY);
  const it = (name, fn) => (!only || only.test(name)) && t.test(name, async () => { await d?.stop(); d = await launch(engine); await open('today'); await fn(); if (d.errors) assert.deepEqual(d.errors, []); });
  const inSheet = text => d.waitFor(t => { const b = [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === t && !b.disabled); b?.click(); return !!b; }, text, `"${text}" in the form`);
  const closed = () => d.waitFor(() => !document.querySelector('.sheet'), null, 'the form to close');
  const starts = text => d.waitFor(t => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.startsWith(t)); b?.click(); return !!b; }, text, `something starting "${text}"`);
  const has = (store, id, ok) => { const end = Date.now() + 5000; return (async () => { for (;;) { const r = await row(d, store, id); if (ok(r)) return r; if (Date.now() > end) assert.fail(`${store} ${id}: ${JSON.stringify(r)}`); await sleep(40); } })(); };
  const sections = () => d.waitFor(() => { const l = [...document.querySelectorAll('.card')].filter(c => c.querySelector('.recite')).map(c => [c.querySelector('h2').innerText, [...c.querySelectorAll('.recite .row b')].map(b => Number(b.innerText.slice(5)))]); return l.length && l; }, null, 'pages to recite');
  const tick = async name => { await sleep(550); await d.press(name); }; // past the double-tap guard
  // Taps the big dhikr button as fast as it can.
  const count = n => d.waitFor(n => { const b = document.querySelector('.counter'); if (!b) return false; for (let i = 0; i < n; i++) b.click(); return true; }, n, 'the counter');

  await it('witr: ticking a missed one marks it made up, and no tick ever removes it', async () => {
    const today = await day(d), y = await day(d, -1); await seed(d, { salah: [today, y].map(x => ({ id: `${x}|witr`, date: x, prayer: 'witr', status: 'missed', reason: 'Fake reason' })) });
    const witr = (x, status) => has('salah', `${x}|witr`, r => r?.status === status && r.reason === 'Fake reason');
    await open('deen'); await d.see('2 to make up'); await d.press('Witr'); const made = await witr(today, 'madeup'); assert.equal(made.madeUpOn, today); await d.see('1 to make up');
    await tick('Witr'); await witr(today, 'missed'); await d.see('2 to make up'); // taken back: still on the list
    await sleep(550); await d.press('Witr', 2); await witr(today, 'madeup'); await sleep(200); await witr(today, 'madeup'); // a double tap is one tap
    await open(`deen/${y}`); await d.press('Witr'); await witr(y, 'madeup'); await open('deen/makeup'); await d.see('Nothing to make up'); assert.equal((await rows(d, 'salah')).length, 2);
    await open(`deen/${await day(d, -2)}`); await d.press('Witr'); await has('salah', `${await day(d, -2)}|witr`, r => r?.status === 'ontime'); await tick('Witr'); await has('salah', `${await day(d, -2)}|witr`, r => !r); // one that wasn't missed still unticks
  });

  await it('hifz: page numbers are typed in, edited, and never guessed', async () => {
    await go('deen/hifz', 'Hifz'); await d.see('Add your page numbers'); await d.tap('Para 30'); await d.see('the app won’t guess'); assert.equal((await rows(d, 'hifzPages')).length, 0);
    await go('deen/hifz/para-1', 'Para 1'); await d.tap('Add page numbers'); const fill = async (a, b, c = '') => { await d.type('First page', a); await d.type('Last page', b); await d.type('I already know up to page (optional)', c); await inSheet('Save'); };
    await fill('', '9'); await d.see('Type the first page'); await fill('920', '910'); await d.see('before the first page'); await fill('901', '9200'); await d.see('Type the last page'); await fill('901', '1100'); await d.see('more than 100 pages'); await fill('901', '910', '950'); await d.see('should be from 901 to 910');
    await fill('901', '910', '903'); await closed(); await d.see('3 of 10 learnt'); assert.deepEqual((await rows(d, 'hifzPages')).map(p => [p.id, p.page, p.known]), pages(10, 3).map(p => [p.id, p.page, p.known]));
    await go('deen/hifz/para-2', 'Para 2'); await d.tap('Add page numbers'); await fill('905', '920'); await d.see('Para 1 already has some of those pages'); await fill('910', '920'); await closed(); // sharing one page is fine
    await go('deen/hifz/para-1', 'Para 1'); await starts('905'); await d.type('Page number in your mushaf', '995'); await inSheet('Save page number'); await closed(); await d.press('Page 995, Not learnt'); await inSheet('Close'); await closed();
    await d.tap('Edit page numbers and target'); await d.type('Last page', '906'); await d.type('Target date (optional)', await day(d, 60)); await inSheet('Save'); await closed(); assert.deepEqual((await rows(d, 'hifzPages')).filter(p => p.para === 1).map(p => p.page), [901, 902, 903, 904, 906]); // 995 is past the new end, so it goes
    await d.tap('Edit page numbers and target'); await d.type('Last page', '902'); await inSheet('Save'); await d.see('Page 903 is already learnt'); await inSheet('Close'); await inSheet('Discard'); await closed();
    await starts('903'); await d.tap('I already know this page'); await has('hifzPages', '1-003', p => p.known === false); await inSheet('Close'); await closed(); await d.see('2 of 5 learnt');
    await go('deen/hifz/order', 'Order to learn in'); await d.press('Move para 30 up', 2); await d.waitFor(() => [...document.querySelectorAll('.card b')].map(b => b.innerText.slice(5)).join() === '1,30,2,3,4,5,6');
    await go('deen/hifz', 'Hifz'); await d.see('Target'); assert.deepEqual((await row(d, 'settings', 'hifz')).value.order, [1, 30, 2, 3, 4, 5, 6]);
  });

  await it('hifz: the new page counts for the streak, results can be changed and cleared', async () => {
    const today = await day(d), tick = `${today}|hifz`; await seed(d, { hifzPages: pages(4) }); await open('deen'); await d.see('New page: 901'); await d.tap('Recite and log');
    await d.press('6 or more mistakes on page 901'); await d.see('Hifz is done'); assert.deepEqual([(await has('ticks', tick, r => r?.value)).kind, (await row(d, 'hifzReviews', `${today}|1-001`)).mistakes], ['new', 6]);
    await starts('Page 901'); await d.press('1 mistake on page 901', 2); await has('hifzReviews', `${today}|1-001`, r => r.mistakes === 1); assert.equal((await rows(d, 'hifzReviews')).length, 1);
    await go('deen', 'Deen'); await d.see('1 of 1 recited'); await d.tap('1 of 1 recited'); await starts('Page 901'); await d.tap('Clear this result'); await has('ticks', tick, r => !r); await d.see('The new page counts for your streak');
    await d.press('0 mistakes on page 901'); await has('ticks', tick, r => r?.value); await d.tap('Para 1'); await d.press('Page 901, Strong'); await d.see('Comes back'); await d.see('0, strong'); await inSheet('Close'); await closed();
  });

  await it('hifz: on a new-page day the streak needs the new page and the last 7, and older pages are optional', async () => {
    const wed = await last(d, 3), tick = `${wed}|hifz`; await seed(d, { hifzPages: pages(20), hifzReviews: Array.from({ length: 9 }, (_, i) => res(plus(wed, i - 9), i + 1, 0)) });
    await open(`deen/hifz/${wed}`); await d.see('The new page and the last 7 pages count for your streak. Older pages are optional.'); assert.deepEqual((await sections()).map(([n, l]) => [n, l.length]), [['New page', 1], ['Last 7 pages', 7], ['Older pages (optional), weakest first', 2]]);
    await d.press('0 mistakes on page 910'); await has('hifzReviews', `${wed}|1-010`, r => !!r); await sleep(200); assert.ok(!await row(d, 'ticks', tick), 'the new page alone isn’t enough');
    for (const p of [903, 904, 905, 906, 907, 908]) await d.press(`0 mistakes on page ${p}`); await has('hifzReviews', `${wed}|1-008`, r => !!r); await sleep(200); assert.ok(!await row(d, 'ticks', tick), 'one of the last 7 is left');
    await d.press('0 mistakes on page 909'); await has('ticks', tick, r => r?.value && r.kind === 'new'); await d.see('The rest keeps your older pages strong'); // older pages not recited
    await starts('Page 905'); await d.tap('Clear this result'); await has('ticks', tick, r => !r);
  });

  await it('hifz: Sunday review, then back to new pages on Monday', async () => {
    const sun = await last(d, 0, 1), mon = plus(sun, 1); // Monday to Saturday: a new page a day, page 902 weak on Saturday
    await seed(d, { hifzPages: pages(20), hifzReviews: [...[6, 5, 4, 3, 2, 1].map((back, i) => res(plus(sun, -back), i + 1, 0)), res(plus(sun, -1), 2, 6)] });
    await open(`deen/hifz/${sun}`); await d.see('Sunday: the week’s pages again'); assert.deepEqual(await sections(), [['The week again', [901, 902, 903, 904, 905, 906]]]);
    for (const p of [901, 902, 903, 904, 905]) await d.press(`${p === 902 ? '3 mistakes' : '0 mistakes'} on page ${p}`); await sleep(200); assert.ok(!await row(d, 'ticks', `${sun}|hifz`)); // one left
    await d.press('0 mistakes on page 906'); await d.see('Hifz is done'); assert.equal((await has('ticks', `${sun}|hifz`, r => r?.value)).kind, 'revision');
    await open(`deen/hifz/${mon}`); assert.deepEqual((await sections()).slice(0, 2), [['New page', [907]], ['Last 6 pages', [901, 902, 903, 904, 905, 906]]]);
    await open(`deen/${sun}`); await d.see('6 of 6 recited');
  });

  await it('hifz: a poor last page blocks the next one, and two missed days mean revision first', async () => {
    const thu = await last(d, 4, 2), fri = plus(thu, 1), sat = plus(thu, 2), base = [-3, -2, -1].map((n, i) => res(plus(thu, n), i + 1, i === 2 ? 4 : 0)); await seed(d, { hifzPages: pages(20), hifzReviews: base });
    await open(`deen/hifz/${thu}`); await d.see('No new page: page 903 had 4 mistakes'); assert.deepEqual(await sections(), [['Last 3 pages', [901, 902, 903]]]);
    await d.press('0 mistakes on page 901'); await d.press('0 mistakes on page 902'); await d.press('3 mistakes on page 903'); await d.see('Hifz is done'); // revised, so the day counts
    await open(`deen/hifz/${fri}`); await d.see('No new page: page 903 had 3 mistakes'); await starts('Page 903'); await d.press('2 mistakes on page 903');
    await open(`deen/hifz/${sat}`); assert.deepEqual((await sections())[0], ['New page', [904]]);
    await d.run(async days => { const { db } = await import('./js/core/db.js'); for (const r of await db.all('hifzReviews')) if (days.slice(0, 2).includes(r.date)) await db.delete('hifzReviews', r.id); await db.update('hifzReviews', `${days[2]}|1-003`, o => ({ ...o, mistakes: 0 })); }, [thu, fri, plus(thu, -1)]); // Thursday and Friday off, page 903 was fine
    await open(`deen/hifz/${sat}`); await d.see('2 or more days off'); for (const p of [901, 902, 903]) await d.press(`0 mistakes on page ${p}`); await d.see('Hifz is done');
  });

  await it('dhikr: every fast tap counts, each salah keeps its own, and it’s still there after reopening', async () => {
    const today = await day(d), at = set => `${today}|dhikr|${set}`; await open('deen/dhikr/fajr'); await d.see('Astaghfirullah'); await count(103); await d.see('of 1, Ayat al-Kursi');
    await has('ticks', at('fajr'), r => String(['astaghfirullah', 'subhanallah', 'alhamdulillah', 'allahuakbar', 'kursi'].map(i => r?.counts[i] ?? 0)) === '3,33,33,34,0'); await count(1); await d.see('All done');
    await starts('SubhanAllah'); await count(7); await d.see('40 of 33'); await d.tap('Undo last tap'); await d.see('39 of 33'); // past the target still counts
    await open('deen'); await d.waitFor(() => document.querySelector('a[aria-label="Dhikr after Fajr, 5 of 5"]') && document.querySelector('a[aria-label="Dhikr after Dhuhr, 0 of 5"]')); await d.see('Dhikr 1');
    await open('deen/dhikr/fajr'); await d.see('39 of 33'); await d.tap('Start again'); await d.tap('Tap again to clear'); await d.see('0 of 33'); await has('ticks', at('fajr'), r => !Object.keys(r.counts).length);
    // Leaving straight after fast tapping loses none, and never jams storage for the next page.
    for (const n of [50, 100, 150]) { await open('deen/dhikr/any'); await count(50); await d.goto('about:blank'); await d.goto(`${s.url}#/today`); await d.see('More'); await has('ticks', at('any'), r => (r?.counts.istighfar ?? 0) + (r?.counts.bihamdihi ?? 0) === n); }
    await open('deen/dhikr/any'); await d.see('100 of 100'); await d.see('50 of 100');
  });

  await it('dhikr: Arabic right to left in its own font, every one with a source link, nothing fetched', async () => {
    for (const [set, n] of [['morning', 3], ['sleep', 4], ['any', 2], ['isha', 5]]) {
      await open(`deen/dhikr/${set}`); await d.waitFor(n => document.querySelectorAll('button.row').length === n, n); assert.ok(!(await d.text()).includes('not added yet'));
      for (let i = 0; i < n; i++) { await d.run(i => document.querySelectorAll('button.row')[i].click(), i); await d.waitFor(() => [...document.querySelectorAll('.arabic')].every(a => a.querySelector('[lang=ar][dir=rtl]')?.innerText.trim() && a.querySelector('a.source[target=_blank]')?.rel.includes('noreferrer'))); assert.ok(await d.run(() => document.documentElement.scrollWidth <= innerWidth)); }
    }
    assert.equal(await d.run(async () => { await document.fonts.ready; return [...document.fonts].find(f => f.family.includes('Amiri')).status; }), 'loaded');
    if (d.requests) assert.deepEqual(d.requests.filter(u => !u.startsWith(s.url) && u !== 'about:blank'), []);
  });

  await it('Friday, the Sunnah of the week, and knowledge', async () => {
    const fri = await last(d, 5), today = await day(d); await open(`deen/${fri}`); for (const n of ['Surah al-Kahf', 'Salawat', 'Ghusl', 'Sadaqah']) await d.press(n); await d.see('Friday 3, Sadaqah 1'); await tick('Ghusl'); await d.see('Friday 2');
    await open(`deen/${plus(fri, -1)}`); await d.see('Sunnah this week'); assert.ok(!(await d.text()).includes('Salawat'));
    await open('deen'); await d.press('Use the miswak'); await d.see('1 day this week'); await d.see('Sunnah of the week 1'); await go('deen/sunnah', 'Sunnah of the week'); await d.type('Add a Sunnah', 'Fake new sunnah'); await d.tap('Add'); await starts('Fake new sunnah');
    await d.waitFor(() => [...document.querySelectorAll('[aria-pressed=true]')].some(b => b.innerText === 'Fake new sunnah')); await go('deen', 'Deen'); await d.see('Fake new sunnah'); // chosen for this week
    await go('deen/knowledge', 'Knowledge'); await d.see('0 of 3'); const log = async (topic, min, date) => { await d.tap('Log a session'); await d.type('What you studied', topic); await d.type('Minutes', min); await d.type('What I learnt', 'Fake lesson'); await d.type('What I will do (optional)', 'Fake plan'); await d.type('Day', date); await inSheet('Save'); await closed(); };
    await d.tap('Log a session'); await inSheet('Save'); await d.see('Write what you studied'); await d.type('What you studied', 'x'); await inSheet('Save'); await d.see('one thing you learnt'); await inSheet('Close'); await inSheet('Discard'); await closed();
    await log('Fake book', '25', today); await log('Fake talk', '10', today); await d.see('1 of 3'); await starts('Fake talk'); await d.type('Minutes', '20'); await inSheet('Save'); await closed(); await d.see('2 of 3');
    await open('journal'); await d.see('Will do: Fake plan'); await go('deen/knowledge', 'Knowledge'); await starts('Fake talk'); await inSheet('Delete'); await inSheet('Tap again to delete'); await closed(); await d.see('1 of 3'); await d.waitFor(async () => { const { db } = await import('./js/core/db.js'); return (await db.all('notes')).length === 1; });
    await go('deen/hifz/teacher', 'Teacher log'); await d.see('Nothing logged this week'); await d.tap('Log a lesson'); await inSheet('Save'); await d.see('Write what your teacher heard'); await d.type('What your teacher heard', 'Fake pages'); await inSheet('Save'); await closed(); await d.see('Logged this week'); await d.see('Fake pages');
  });

  await it('fasting: a missed Ramadan fast stays owed until it’s made up', async () => {
    const today = await day(d), old = await day(d, -40); await go('deen/fasting', 'Fasting'); await d.tap('Log a fast'); await d.type('Day', old); await d.tap('Missed a Ramadan fast'); await inSheet('Save'); await closed(); await d.see('1 Ramadan fast to make up');
    await d.tap('Log a fast'); await d.type('Day', old); await inSheet('Save'); await d.see('already logged'); await inSheet('Close'); await inSheet('Discard'); await closed();
    await d.tap('I’m making one up today'); await d.gone('to make up'); await d.see('Made up'); assert.deepEqual([(await row(d, 'fasts', today)).for, (await row(d, 'fasts', old)).status], [old, 'missed']);
    await d.run(() => document.querySelector('button.row').click()); await inSheet('Delete'); await inSheet('Tap again to delete'); await closed(); await d.see('1 Ramadan fast to make up'); // and owed again
  });

  await it('Ramadan: dates, fasts, taraweeh, khatm goal and sadaqah, today and on past days', async () => {
    const today = await day(d), start = await day(d, -3), y = await day(d, -1); await seed(d, { quranLog: [{ id: `${y}|read|none`, date: y, kind: 'read', khatmId: null, pages: 60 }] });
    await go('deen/ramadan', 'Ramadan'); await d.tap('Add dates'); await inSheet('Save'); await d.see('Choose the first and last day'); await d.type('First fast', start); await d.type('Last fast', await day(d, 40)); await inSheet('Save'); await d.see('29 or 30 days');
    await d.type('Last fast', await day(d, 26)); await d.type('Khatm goal (optional)', '1'); await inSheet('Save'); await d.see('how many pages your mushaf has'); await d.type('Pages in your mushaf', '600'); await d.tap('Certain'); await inSheet('Save'); await closed();
    await d.see('Day 4 of 30'); await d.see('60 of 600 pages'); await d.see('20 pages a day'); // 540 left over 27 days
    await d.tap('Fasted'); await d.see('1 fasted, 0 missed'); await d.tap('8 rak’ahs'); await has('ticks', `${today}|taraweeh`, r => r?.value === 8); await d.press('2 rak’ahs more', 3); await has('ticks', `${today}|taraweeh`, r => r?.value > 8); await d.tap('20 rak’ahs'); await d.see('1 night of taraweeh'); await d.press('Sadaqah'); await d.see('Sadaqah on 1 day');
    await d.run(() => [...document.querySelectorAll('.pages a')][1].click()); await d.tap('Missed'); await d.tap('Unwell'); await d.see('1 fasted, 1 missed'); await has('fasts', await day(d, -2), r => r?.status === 'missed' && r.reason === 'Unwell'); await d.see('1 fast to make up');
    await open('deen'); await d.see('Ramadan, day 4'); await d.see('Taraweeh 1'); await d.see('Fast 1'); await d.tap('Clear fast'); await d.tap('Tap again to clear it'); await has('fasts', today, r => !r);
    await open(`deen/${await day(d, -4)}`); await d.see('Ramadan starts tomorrow'); await d.see('The first is tonight'); assert.ok(!(await d.text()).includes('Fasted'));
  });

  await it('Umrah: countdown, note, du’as, rituals, light revision and the 40-day plan', async () => {
    const today = await day(d); await seed(d, { hifzPages: pages(20, 12) }); await go('deen/umrah', 'Umrah'); await d.tap('Add dates'); await d.type('Leave', await day(d, 2)); await d.type('Return', await day(d, 9)); await inSheet('Save'); await closed(); await d.see('2 days');
    await go('today', 'Today'); await d.see('Umrah'); await go('deen/umrah', 'Umrah'); await d.type('What I want to remember, before, during and after', 'Fake note to me'); await d.see('Saved');
    await go('deen/umrah/duas', 'Du’a list'); await d.waitFor(() => document.querySelectorAll('.arabic a.source').length >= 4); await d.run(() => { document.querySelector('details').open = true; }); await d.type('New du’a', 'Fake du’a'); await d.tap('Add'); await d.press('Fake du’a');
    await go('deen/umrah/rituals', 'Rituals'); await d.press('Ghusl, then put on ihram'); await d.press('Tawaf: one more', 9); await d.see('7 of 7 rounds'); await d.press('Tawaf: one less'); await d.see('6 of 7 rounds'); await d.press('Tawaf: one more'); await d.see('7 of 7 rounds');
    await open('deen/umrah'); await d.see('2 of 8 done'); await d.see('1 ticked'); await d.waitFor(() => document.querySelector('textarea')?.value === 'Fake note to me');
    await d.tap('Edit dates'); await d.type('Leave', await day(d, -1)); await d.type('Return', await day(d, 3)); await inSheet('Save'); await closed(); await d.see('Day 2 of 5'); await go('deen/umrah/rituals', 'Rituals'); await d.see('7 of 7 rounds'); // changing dates keeps the ticks
    await go('deen/hifz', 'Hifz'); await d.see('Light revision during Umrah'); assert.deepEqual((await sections()).map(([n, l]) => [n, l.length]), [['Light revision', 5]]);
    await d.run(async ([a, b]) => { const { db } = await import('./js/core/db.js'); const s = (await db.all('seasons'))[0]; await db.update('seasons', s.id, o => ({ ...o, start: a, end: b })); }, [await day(d, -9), await day(d, -3)]); await open('deen'); await d.see('Return plan'); for (const n of ['Five salah', 'A page of Quran', 'Morning and evening dhikr']) await d.press(n);
    await go('deen/umrah', 'Umrah'); await d.see('Day 3 of 40'); await go('deen/umrah/return', '40-day return plan'); await d.see('1 full day'); await d.type('Add something to keep up', 'Fake habit'); await d.tap('Add'); await d.see('0 full days'); await d.press('Fake habit'); await d.see('1 full day');
    await go('deen/umrah/rituals', 'Rituals'); await d.tap('Start another Umrah'); await d.tap('Tap again to clear the list'); await d.see('0 of 7 rounds'); await go('deen/hifz', 'Hifz'); await d.gone('Light revision during'); assert.equal((await rows(d, 'seasons')).length, 1); assert.ok(today);
  });

  if (engine === 'chromium') await it('hifz over two weeks, a clock change and a missed weekend, a day at a time', async () => {
    await d.p.clock.install({ time: new Date('2030-03-25T12:00:00Z') }); d.errors = []; await open('deen'); await seed(d, { hifzPages: pages(30) }); // a Monday
    const jump = async iso => { await d.p.clock.setSystemTime(new Date(iso)); await open('deen/hifz'); };
    const reciteAll = async mistakes => { const l = (await sections()).flatMap(([, x]) => x); for (const p of l) await d.press(`${mistakes} mistakes on page ${p}`); await d.see('Hifz is done'); return l; };
    for (let i = 0; i < 6; i++) { await jump(`2030-03-${25 + i}T20:00:00Z`); assert.deepEqual((await sections())[0], ['New page', [901 + i]]); await reciteAll(i === 5 ? 3 : 0); } // Saturday's page goes badly
    await jump('2030-04-01T00:30:00Z'); await d.see('Sunday'); assert.deepEqual(await sections(), [['The week again', [901, 902, 903, 904, 905, 906]]]); await reciteAll(0); // 01:30 on Monday, just after the clocks change: still Sunday
    await jump('2030-04-01T20:00:00Z'); assert.deepEqual((await sections())[0], ['New page', [907]]); await reciteAll(5);
    await jump('2030-04-02T20:00:00Z'); await d.see('page 907 had 5 mistakes'); await reciteAll(0); await jump('2030-04-03T20:00:00Z'); assert.deepEqual((await sections())[0], ['New page', [908]]); await reciteAll(0);
    await jump('2030-04-06T20:00:00Z'); await d.see('2 or more days off'); await reciteAll(0); // Thursday and Friday missed
    await jump('2030-04-07T20:00:00Z'); assert.equal((await sections())[0][0], 'The week again'); await reciteAll(0); await jump('2030-04-08T20:00:00Z'); assert.deepEqual((await sections())[0], ['New page', [909]]);
  });
}))));
