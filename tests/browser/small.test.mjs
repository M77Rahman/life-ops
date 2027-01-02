// The smaller fixes in 0.12.0, each through its screen. The numbers are the findings they prove.
// Every name, date and amount is made up.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { both, plus, sleep } from './kit.mjs';

const L = '£', read = f => readFileSync(new URL(`../../${f}`, import.meta.url), 'utf8');
// Sets the phone's clock, and tells the app it's been looked at again.
const clock = (d, iso) => d.run(iso => { const R = window.RealDate ??= Date, ms = new R(iso) - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + ms); } static now() { return R.now() + ms; } }; document.dispatchEvent(new Event('visibilitychange')); }, iso);
const monthsOn = (day, n) => { const [y, m, d] = day.split('-').map(Number), t = new Date(Date.UTC(y, m - 1 + n, 1)); return `${t.toISOString().slice(0, 7)}-${String(d).padStart(2, '0')}`; };

await both('today', async ({ it, server }) => {
  // ---- bills ----
  const bill = (start, o) => ({ id: 'b', name: 'Fake bill', amount: 500, every: 'month', start, skipped: [], stopped: null, categoryId: 'home', ...o });
  await it('1.9 “Nothing to pay this time” can be put back', async (h, today) => {
    await h.seed({ bills: [bill(today), bill(plus(today, -3), { id: 'w', name: 'Fake weekly', every: 'week' })] }); await h.go('money/bills', 'Bills'); await h.hit('^Fake bill.*Due today'); await h.inSheet('Nothing to pay this time'); await h.closed(); await h.one('bills', 'b', b => b?.skipped.length === 1); await h.d.gone('Due today');
    await h.d.see('Nothing to pay'); await h.d.tap('Put it back'); await h.one('bills', 'b', b => b?.skipped.length === 0); await h.d.see('Due today'); await h.d.waitFor(() => !/Put it back/.test(document.body.innerText));
    await h.one('bills', 'w', b => b?.skipped.length === 0);
  });
  await it('2.10 moving a bill’s date past late payments asks before they go', async (h, today) => {
    const day = `${today.slice(0, 8)}05`, start = monthsOn(day, -3), next = monthsOn(day, 2); await h.seed({ bills: [bill(start, { skipped: [monthsOn(day, -2)] })] }); await h.go('money/bills', 'Bills');
    const open = async () => { await h.hit('^Fake bill.*Every month'); await h.holds('Next due', start); }, saved = async want => { await h.closed(); const b = await h.one('bills', 'b'); assert.deepEqual([b.start, b.skipped], want); };
    await open(); await h.d.type('Next due', next); await h.d.see('not paid yet'); await h.inSheet('Save'); await h.d.see('Choose what to do with the late ones'); assert.equal((await h.one('bills', 'b')).start, start);
    await h.inSheet('Keep them'); await h.holds('Next due', start); await h.d.gone('not paid yet'); await h.inSheet('Save'); await saved([start, [monthsOn(day, -2)]]);
    await open(); await h.d.type('Next due', next); await h.inSheet('Take them off'); await h.inSheet('Save'); await saved([next, []]); await h.d.gone('days late');
  });
  await it('2.10 a bill with nothing late just moves', async (h, today) => {
    const from = plus(today, 5), to = plus(today, 9); await h.seed({ bills: [bill(from, { every: 'once' })] }); await h.go('money/bills', 'Bills');
    await h.hit('^Fake bill.*Just once'); await h.d.type('Next due', to); await sleep(200); assert.ok(!(await h.d.text()).includes('not paid yet')); await h.inSheet('Save'); await h.closed(); await h.one('bills', 'b', b => b?.start === to);
  });

  // ---- net worth ----
  await it('net worth: Save right after an amount changes records the new total, even if the screen is behind', async (h, today) => {
    await h.seed({ pots: [{ id: 'p', name: 'Fake pot', kind: 'savings' }], potBalances: [{ id: `p|${plus(today, -40)}`, potId: 'p', date: plus(today, -40), amount: 10000 }] });
    await h.go('money/net-worth', 'Net worth'); await h.d.see(`${L}100.00`); await h.hit('^Fake pot'); await h.d.type('Amount now', '250');
    await h.d.run(async () => {
      // The screen reads Money again a second later than usual, as it can on a busy phone.
      const { db } = await import('/life-ops/js/core/db.js'), real = db.tx; db.tx = async function (s, mode, ...a) { if (mode === 'readonly' && s.includes('netWorth')) await new Promise(r => setTimeout(r, 1000)); return real.call(this, s, mode, ...a); };
      [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === 'Save').click(); while (document.querySelector('.sheet')) await new Promise(r => setTimeout(r)); [...document.querySelectorAll('button')].find(b => /^Save .*net worth$/.test(b.innerText.trim())).click();
    });
    const s = (await h.count('netWorth', 1))[0]; assert.deepEqual([s.net, s.savings, s.saved, s.date, s.id], [25000, 25000, 25000, today, s.month]); await h.d.see(`${L}250.00`);
  });

  // ---- backup ----
  await it('1.10 an update waits while a backup is made but not saved yet', async h => {
    await h.d.waitFor(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated'); await h.open('settings/backup'); await h.hit('^Protect with a password', 'label'); await h.d.tap('Make backup'); await h.d.see('Backup ready');
    const css = `${read('css/app.css')}\n/* pretend */`; server.overrides.set('css/app.css', css); server.overrides.set('sw.js', read('sw.js').replace(/VERSION = '[^']*'/, "VERSION = 'pretend'").replace(/('css\/app\.css': ')[^']*/, `$1sha256-${createHash('sha256').update(css).digest('base64')}`));
    await h.d.run(async () => { window.sameTab = true; window.blobs = 0; const real = URL.createObjectURL; URL.createObjectURL = b => { window.blobs++; return real.call(URL, b); }; HTMLAnchorElement.prototype.click = () => {}; navigator.canShare = () => false; await (await navigator.serviceWorker.getRegistration()).update(); }); await h.d.see('Update ready');
    await h.d.tap('Update'); await sleep(1500); assert.equal(await h.d.run(() => window.sameTab), true, 'the app reloaded and the backup was lost'); await h.d.see('Save or cancel what you’ve started first.'); await h.d.see('Backup ready');
    await h.d.tap('Save to Files'); await h.d.see('Is the file there?'); assert.equal(await h.d.run(() => window.blobs), 1); await h.d.tap('Update'); await sleep(800); assert.equal(await h.d.run(() => window.sameTab), true); // not until you've seen it
    await h.d.tap('Yes, it’s there'); await h.d.see('Backup saved'); await h.d.tap('Update'); await h.d.waitFor(() => window.sameTab === undefined && /More/.test(document.body.innerText), null, 'the new version'); server.overrides.clear();
  });
  await it('4.1 when the app can’t open your data, it says whether the backup was saved', async h => {
    await h.seed({ notes: [{ id: 'n', date: '2030-01-01', section: 'Fake', text: 'Fake words' }] });
    await h.d.goto(`${server.url}tests/browser/harness.html`); await h.d.waitFor(() => window.ready); await h.d.run(() => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops', 99); r.onsuccess = () => { r.result.close(); ok(); }; r.onerror = no; r.onblocked = no; }));
    await h.d.goto('about:blank'); await h.d.goto(server.url); await h.d.see('Your data is safe'); await h.d.run(() => { window.how = 'download'; navigator.canShare = () => window.how !== 'download'; navigator.share = async ({ files }) => { if (window.how === 'close') throw new DOMException('closed', 'AbortError'); window.shared = files[0]; }; HTMLAnchorElement.prototype.click = () => { window.downloads = (window.downloads ?? 0) + 1; }; });
    await h.d.tap('Make a backup file'); await h.d.see('Backup ready'); assert.equal(await h.d.run(() => window.downloads ?? 0), 0);
    await h.d.tap('Save to Files'); await h.d.see('Is the file there?'); assert.equal(await h.d.run(() => window.downloads), 1); await h.d.tap('No'); await h.d.see('Backup ready');
    await h.d.run(() => { window.how = 'close'; }); await h.d.tap('Save to Files'); await sleep(300); await h.d.see('Backup ready'); assert.ok(!(await h.d.text()).includes('Backup saved'));
    await h.d.run(() => { window.how = 'share'; }); await h.d.tap('Save to Files'); await h.d.see('Backup saved'); assert.match(await h.d.run(() => window.shared.text()), /Fake words/);
    if (h.d.errors) h.d.errors = h.d.errors.filter(e => !/newer version/.test(e));
  });

  // ---- time blocks, the plan for tomorrow ----
  await it('1.11 changes to time blocks you didn’t save can be thrown away', async (h, today) => {
    await h.seed({ dayPlans: [{ id: today, date: today, templateId: null, templateName: '', kind: null, blocks: [{ id: 'x', title: 'Fake block', start: '09:00', end: '10:00' }] }] }); await h.go(`today/blocks/${today}`, 'Time blocks');
    await h.d.type('Block', 'Fake change'); await sleep(600); await h.go('today', 'Today'); await h.go(`today/blocks/${today}`, 'Time blocks'); await h.d.see('Picked up where you left off'); await h.holds('Block', 'Fake change');
    await h.d.tap('Discard changes'); await h.holds('Block', 'Fake block'); await h.d.gone('Picked up where you left off'); await h.noDrafts(); await h.go('today', 'Today'); await h.go(`today/blocks/${today}`, 'Time blocks'); await h.holds('Block', 'Fake block');
  });
  await it('1.12 a long plan for tomorrow says how many lines are left, and a second tap adds them', async (h, today) => {
    await h.seed({ journal: [{ id: today, date: today, tomorrow: Array.from({ length: 23 }, (_, i) => `Fake line ${i + 1}`).join('\n') }] }); await h.go('journal', 'Journal');
    await h.hit('^Add each line to'); await h.d.see('20 tasks added'); await h.d.see('3 lines are left. Tap again to add them.'); await h.count('tasks', 20);
    await h.hit('^Add each line to'); await h.d.see('3 tasks added'); await h.count('tasks', 23); await h.hit('^Add each line to'); await h.d.see('already in your tasks'); await h.count('tasks', 23); assert.ok((await h.rows('tasks')).every(t => t.date === plus(today, 1)));
  });
  await it('2.21 moving a finished task to another day leaves it finished', async (h, today) => {
    await h.seed({ tasks: [{ id: 't', title: 'Fake task', priority: 2, area: '', date: today, minutes: null, status: 'done', doneOn: today, closedAt: `${today}T12:00:00.000Z`, moves: 0, pinnedOn: null }] }); await h.go('plan', 'Plan');
    await h.hit('^Fake task', 'button.tick-text'); await h.inSheet('Tomorrow'); await h.inSheet('Save'); await h.closed(); const t = await h.one('tasks', 't'); assert.deepEqual([t.status, t.doneOn, t.date, t.moves], ['done', today, plus(today, 1), 0]);
  });

  // ---- stretch ----
  const begun = (h, ago, day) => h.raw('meta', { id: 'stretch', day, startedAt: new Date(Date.now() - ago).toISOString(), gone: 0 });
  await it('2.11 a stretch you come back to much later asks before it ticks', async (h, today) => {
    const before = plus(today, -1); await begun(h, 20 * 36e5, before); await h.open('body/stretch'); await h.d.see('Did you finish it?'); await sleep(600); assert.deepEqual(await h.rows('ticks'), []);
    await h.d.tap('No'); await h.d.see('Start the 10 minutes'); assert.deepEqual([await h.rows('ticks'), (await h.rows('meta')).some(m => m.id === 'stretch')], [[], false]);
    await begun(h, 20 * 36e5, before); await h.open('body/stretch'); await h.d.tap('Yes, I did'); await h.one('ticks', `${before}|stretch`, t => t?.value === 1); await h.d.see('Start the 10 minutes');
  });
  await it('2.11 one that ends while you watch, or a moment ago, ticks by itself, and never asks again', async (h, today) => {
    await begun(h, 6e5 - 2500, today); await h.open('body/stretch'); await h.d.see('That’s ticked for you'); await h.one('ticks', `${today}|stretch`, t => t?.value === 1);
    await h.raw('meta', { id: 'stretch', day: today, startedAt: new Date(Date.now() - 3 * 36e5).toISOString(), gone: 0 }); await h.open('body/stretch'); await h.d.see('All seven done'); assert.ok(!(await h.d.text()).includes('Did you finish it?')); await h.d.tap('Close'); await h.d.see('Do it again');
  });

  // ---- deen ----
  await it('2.15 at the end of a khatm you can mark it finished there, and today’s page still counts', async (h, today) => {
    await h.seed({ khatms: [{ id: 'k', startDate: plus(today, -9), startPage: 1, totalPages: 10 }], quranLog: [{ id: `${plus(today, -1)}|read|k`, date: plus(today, -1), kind: 'read', khatmId: 'k', pages: 10 }] }); await h.go('deen', 'Deen');
    await h.d.see('page 10 of 10'); await h.d.tap('Mark this khatm finished'); await h.one('khatms', 'k', k => k?.finishedOn === today); await h.d.gone('page 10 of 10'); await h.d.press('One page more'); await h.one('quranLog', `${today}|read|none`, q => q?.pages === 1); await h.d.see('1 page read today');
  });
  await it('2.17 a make-up fast logged first is linked when you add the missed day', async (h, today) => {
    const missed = plus(today, -20), paid = plus(today, -2); await h.go('deen/fasting', 'Fasting');
    const log = async (day, ...picks) => { await h.d.tap('Log a fast'); await h.d.type('Day', day); for (const p of picks) await h.inSheet(p); await h.inSheet('Save'); await h.closed(); };
    await log(paid, 'Fasted', 'Make-up'); await h.one('fasts', paid, f => f?.kind === 'makeup' && f.for === null); await log(missed, 'Missed a Ramadan fast'); await h.one('fasts', missed, f => f?.status === 'missed');
    await h.d.see('Made up'); await h.d.see('Make-up, for'); assert.ok(!(await h.d.text()).includes('to make up.'));
    // Another missed day is owed, and opening the first make-up again doesn't move it there.
    await log(plus(today, -10), 'Missed a Ramadan fast'); await h.d.see('1 Ramadan fast to make up'); await h.hit('Make-up, for'); await h.inSheet('Save'); await h.closed(); await h.one('fasts', paid, f => f?.for === missed); await h.d.see('1 Ramadan fast to make up');
  });
  await it('2.19 a dhikr count that’s open when the day changes is finished on its own day', async h => {
    await clock(h.d, '2030-01-15T02:50:00'); await h.go('deen', 'Deen'); await h.go('deen/dhikr/evening', 'Evening'); const tap = async n => { await h.d.waitFor(() => document.querySelector('.counter')); await h.d.run(n => { for (let i = 0; i < n; i++) document.querySelector('.counter').click(); }, n); };
    await tap(3); await h.one('ticks', '2030-01-14|dhikr|evening', t => t?.counts.quls === 2); await clock(h.d, '2030-01-15T03:01:00'); await h.d.see('These taps still count for yesterday'); await tap(1);
    await h.one('ticks', '2030-01-14|dhikr|evening', t => t?.counts.quls === 3); await sleep(200); assert.ok(!(await h.rows('ticks')).some(t => t.id === '2030-01-15|dhikr|evening'));
    await h.d.tap('Start today’s'); await h.d.gone('These taps still count for yesterday'); await tap(1); await h.one('ticks', '2030-01-15|dhikr|evening', t => t?.counts.sayyid === 1); await h.one('ticks', '2030-01-14|dhikr|evening', t => t?.counts.quls === 3);
  });
  await it('2.19 one you left hours ago, or never started, moves on to today by itself', async h => {
    await clock(h.d, '2030-01-15T22:00:00'); await h.go('deen', 'Deen'); await h.go('deen/dhikr/morning', 'Morning'); await h.d.waitFor(() => document.querySelector('.counter')); await h.d.run(() => document.querySelector('.counter').click()); await h.one('ticks', '2030-01-15|dhikr|morning');
    await h.d.run(() => { window.flashed = false; new MutationObserver(() => { window.flashed ||= document.body.innerText.includes('These taps still count'); }).observe(document.body, { childList: true, subtree: true, characterData: true }); });
    const before = await h.d.run(() => document.querySelector('.counter').innerText); await clock(h.d, '2030-01-16T08:00:00'); await h.d.waitFor(old => { const c = document.querySelector('.counter'); return c && c.innerText !== old; }, before, 'today’s count'); assert.equal(await h.d.run(() => window.flashed), false); await h.d.run(() => document.querySelector('.counter').click()); await h.one('ticks', '2030-01-16|dhikr|morning', t => t?.counts.sayyid === 1); await h.one('ticks', '2030-01-15|dhikr|morning', t => t?.counts.sayyid === 1);
  });

  // ---- habits, the week's trait ----
  await it('2.18 stopping a bad habit keeps the days it was on, and starting it again leaves out the gap', async (h, today) => {
    await h.seed({ habits: [{ id: 'h', name: 'Fake bad', kind: 'bad', cleanFrom: plus(today, -30), createdAt: `${plus(today, -30)}T12:00:00.000Z` }] }); await h.go('habits/habit/h', 'Fake bad');
    await h.d.tap('Stop this habit'); await h.one('habits', 'h', x => x?.archived && x.off?.length === 1 && x.off[0].from === today && x.off[0].to === null); await h.d.tap('Start again'); await h.one('habits', 'h', x => !x?.archived && x.off.length === 0); // the same day: as if it never stopped
    await h.raw('habits', { ...(await h.one('habits', 'h')), archived: true, off: undefined, updatedAt: `${plus(today, -9)}T12:00:00.000Z` }); await h.open('habits/habit/h'); // stopped in an older version
    await h.d.tap('Edit habit'); await h.d.type('Habit', 'Fake bad, renamed'); await h.inSheet('Save'); await h.closed(); await h.one('habits', 'h', x => x?.off?.[0].from === plus(today, -9)); // changing its name doesn't move the day
    await h.d.tap('Start again'); const x = await h.one('habits', 'h', x => !x?.archived); assert.deepEqual(x.off, [{ from: plus(today, -9), to: today }]);
    const on = await h.d.run(async today => { const { MEASURES, STORES, gather, reading } = await import('/life-ops/js/logic/review.js'), { db } = await import('/life-ops/js/core/db.js'), { addDays, mondayOf } = await import('/life-ops/js/core/dates.js'), raw = Object.fromEntries(await Promise.all(STORES.map(async s => [s, await db.all(s)]))), m = MEASURES.find(m => m.id === 'clean'); let n = 0; for (let w = mondayOf(addDays(today, -35)); w <= today; w = addDays(w, 7)) n += Number(reading(m, gather(raw), w, today).text?.split(' ').at(-1) ?? 0); return n; }, today); assert.equal(on, 21); // 30 finished days, 9 of them off
  });
  await it('2.20 each trait keeps its own note for the week', async (h, today) => {
    const box = 'How I’ll live it', note = async v => { await h.d.type(box, v); await h.d.see('Saved'); }, use = async n => { await h.go('mind/trait', 'Weekly trait'); await h.d.waitFor(n => { const b = [...document.querySelectorAll('button')].filter(b => b.innerText.trim() === 'Use it this week')[n]; b?.click(); return !!b; }, n, 'a trait to use'); await sleep(300); const t = (await h.rows('weeklyFocus'))[0]; await h.go('mind', 'Mind'); return t.focusId; };
    await h.go('mind', 'Mind'); await note('Fake first note'); const first = (await h.rows('weeklyFocus'))[0].focusId, second = await use(0); assert.notEqual(second, first); await h.holds(box, ''); await note('Fake second note');
    await h.go('mind/trait', 'Weekly trait'); const back = await h.d.run(async id => { const { TRAITS } = await import('/life-ops/js/logic/texts.js'); return TRAITS.find(t => t.id === id).name; }, first); await h.d.waitFor(n => { const c = [...document.querySelectorAll('.card')].find(c => c.querySelector('h2')?.innerText === n), b = c && [...c.querySelectorAll('button')].find(b => b.innerText.trim() === 'Use it this week'); b?.click(); return !!b; }, back, `the ${back} card`); await h.one('weeklyFocus', `${(await h.rows('weeklyFocus'))[0].date}|trait`, w => w?.focusId === first);
    await h.go('mind', 'Mind'); await h.holds(box, 'Fake first note'); await note('Fake first note, more'); await use(0); await h.holds(box, 'Fake second note');
  });

  // ---- iPhone reminders ----
  await it('5.1 a page lists the iPhone reminders to set', async h => {
    await h.go('settings', 'Settings'); await h.d.tap('iPhone reminders'); await h.d.waitFor(() => document.querySelector('h1')?.innerText.trim() === 'iPhone reminders'); const text = await h.d.text();
    for (const w of ['Night checklist', '22:15', 'Sunday review', 'Back up', 'Waist', 'Every 4 weeks', 'Rate the seven pillars', 'Net worth', 'Investments', 'Steps', 'Morning weigh-in', 'Spending review']) assert.ok(text.includes(w), w);
  });
});
