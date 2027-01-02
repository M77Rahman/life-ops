// Salah, Quran and prayer times through their screens, and pop-up forms that keep typing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const rows = (d, store) => d.run(s => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops'); r.onerror = no; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); ok(g.result); }; }; }), store);
const day = (d, n = 0) => d.run(async n => { const { lifeDay } = await import('./js/core/prayer.js'), { addDays } = await import('./js/core/dates.js'); return addDays(lifeDay(), n); }, n);
// Puts records straight in, as if logged earlier, then reopens the app.
const seed = (d, recs) => d.run(async recs => { const { db } = await import('./js/core/db.js'); for (const [s, l] of Object.entries(recs)) for (const r of l) await db.put(s, r); }, recs);
const fullDay = (date, over = {}) => ({
  salah: ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map(p => ({ id: `${date}|${p}`, date, prayer: p, status: over[p] ?? 'ontime' })).filter(s => s.status !== '-'),
  quranLog: [{ id: `${date}|read|none`, date, kind: 'read', khatmId: null, pages: 1 }], ticks: [{ id: `${date}|hifz`, date, item: 'hifz', value: 1, kind: 'new' }],
});

test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve();
  let d;
  t.after(async () => { await d?.stop(); await s.stop(); });
  const open = async hash => { await d.rest(); await d.goto('about:blank'); await d.goto(`${s.url}#/${hash}`); await d.see('More'); };
  const go = async (hash, see) => { await d.run(h => { location.hash = `#/${h}`; }, hash); await d.waitFor(t => document.querySelector('h1')?.innerText.trim() === t, see, `the ${see} page`); };
  const it = (name, fn) => t.test(name, async () => { await d?.stop(); d = await launch(engine); await open('today'); await fn(); if (d.errors) assert.deepEqual(d.errors, []); });
  const val = async label => (await d.waitFor(l => { const i = document.getElementById([...document.querySelectorAll('.sheet .field label')].find(e => e.innerText === l)?.htmlFor); return i && { v: i.value }; }, label, `a field called "${label}"`)).v;
  const inSheet = text => d.waitFor(t => { const b = [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === t && !b.disabled); b?.click(); return !!b; }, text, `"${text}" in the form`);
  const outside = () => d.waitFor(() => { const s = document.querySelector('dialog.sheet[open]'); s?.click(); return !!s; }, null, 'an open form');
  const escape = () => d.run(() => document.querySelector('dialog.sheet').dispatchEvent(new Event('cancel', { cancelable: true })));
  const closed = () => d.waitFor(() => !document.querySelector('.sheet'), null, 'the form to close');
  const salah = p => d.waitFor(p => { const b = [...document.querySelectorAll('.salah button')].find(b => b.innerText.startsWith(p)); b?.click(); return !!b; }, p, `${p} to tap`);

  await it('every pop-up form asks before typing is thrown away', async () => {
    const today = await day(d);
    await seed(d, {
      tasks: [{ id: 't', title: 'Fake task', priority: 2, date: today, status: 'open', area: '', moves: 0 }], weeklyTargets: [{ id: 'w', title: 'Fake target', amount: 3, unit: 'times', area: '' }],
      habits: [{ id: 'h', name: 'Fake habit', kind: 'core' }, { id: 'hb', name: 'Fake bad habit', kind: 'bad', cleanFrom: today }], scorecard: [{ id: 'sc', text: 'Fake thing', mark: 'good', at: 1 }], urges: [{ id: 'u', date: today, startedAt: new Date().toISOString(), habitId: 'hb', place: 'Fake place', trigger: '', strength: 2, result: 'passed' }], lifeDates: [{ id: 'l', title: 'Fake date', date: today }], dayPlans: [{ id: today, date: today, blocks: [{ id: 'b', title: 'Fake block', start: '09:00', end: '10:00' }] }],
      salah: [{ id: `${today}|asr`, date: today, prayer: 'asr', status: 'missed' }], khatms: [{ id: 'k', startDate: today, startPage: 1, totalPages: 100 }], quranLog: [{ id: 'q', date: today, kind: 'listen', what: 'Fake listening', minutes: 5 }],
      hifzPages: [1, 2].map(n => ({ id: `1-00${n}`, para: 1, n, page: 900 + n, known: false })), teacherLog: [{ id: 'tl', date: today, heard: 'Fake lesson', said: '', work: '' }], knowledgeLog: [{ id: 'kl', date: today, topic: 'Fake topic', minutes: 20, learnt: 'Fake', willDo: '' }],
      fasts: [{ id: today, date: today, status: 'fasted', kind: 'sunnah', notes: '', reason: '', for: null }], seasons: [{ id: 'sr', kind: 'ramadan', start: await day(d, 30), end: await day(d, 59) }], settings: [{ id: 'sunnahs', value: [{ id: 'x', text: 'Fake sunnah' }] }],
      focusSessions: [{ id: 'fl', kind: 'learning', date: today, what: 'Fake course', minutes: 5, learnt: '' }], library: [{ id: 'lb', title: 'Fake book', author: '', kind: 'book', status: 'want', startedOn: null, finishedOn: null, notes: '', applied: '' }], setbacks: [{ id: 'sb', date: today, what: 'Fake setback', learnt: '', next: '' }],
      decisions: [{ id: 'de', date: today, title: 'Fake decision', why: '', expect: 'Fake', confidence: 50, result: null }], struggles: [{ id: 'st', date: today, at: `${today}T12:00:00.000Z`, feeling: 'Fake feeling', happened: '', control: '', action: '', did: false }],
      transactions: [{ id: 'sp', date: today, amount: -5, text: 'Fake spend', kind: 'spend', categoryId: 'fun', sorted: true, from: null }], bills: [{ id: 'bi', name: 'Fake bill', amount: 500, every: 'month', start: today, skipped: [], stopped: null, categoryId: 'home' }], cars: [{ id: 'cr', name: 'Fake car', boughtOn: today, price: 100, soldOn: null, sale: null, partners: [] }],
    });
    await d.run(async day => { const { db } = await import('./js/core/db.js'), { PLAN } = await import('./js/logic/gym-plan.js'); await db.put('gymPlans', structuredClone(PLAN)); await db.put('cardio', { id: 'ca', date: day, kind: 'bike', minutes: 25, notes: '' }); for (const [kind, value] of [['weight', 100], ['waist', 100], ['5k', 1800]]) await db.put('measures', { id: `${day}|${kind}`, date: day, kind, value }); }, today);
    const tap = t => () => d.tap(t), row = t => () => d.waitFor(t => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.startsWith(t)); b?.click(); return !!b; }, t, `"${t}"`);
    const first = () => d.waitFor(() => { const b = document.querySelector('button.row'); b?.click(); return !!b; });
    const forms = [
      ['today', 'Today', tap('Write your vision: who you’re becoming and why.'), 'Vision'], ['plan', 'Plan', tap('Add task'), 'Task'], ['plan', 'Plan', row('Fake task'), 'Task'],
      ['plan', 'Plan', tap('Add target'), 'Target'], ['plan', 'Plan', row('Fake target'), 'Target'], ['habits', 'Habits', tap('Add habit'), 'Habit'], ['habits/habit/h', 'Fake habit', tap('Edit habit'), 'Habit'], ['habits/habit/hb', 'Fake bad habit', tap('I slipped'), 'Place'],
      ['habits/swaps', 'Replacement pairs', first, 'Instead, I’ll…'], ['habits/scorecard', 'Scorecard', first, 'What I do'], ['habits/urges', 'Urges', tap('Log an earlier one'), 'Trigger'], ['habits/urges', 'Urges', first, 'Place'],
      ['habits/screen-time', 'Screen Time', tap('Log today'), 'Hours'], ['habits/bored', 'Boredom menu', first, 'Idea'], ['today/ideas', 'Extra time ideas', first, 'Idea'], ['routine/checklist/edit', 'Edit checklist', first, 'Text'], ['today/dates', 'Big dates', tap('Add date'), 'Name'],
      ['today/dates', 'Big dates', row('Fake date'), 'Name'], ['today/blocks', 'Time blocks', tap('Save as a template too'), 'Template name'], ['journal', 'Journal', tap('Change the questions'), 'Question 1'],
      ['deen/makeup', 'Make-up list', row('Asr'), 'Reason'], ['deen', 'Deen', tap('Log listening'), 'What you listened to'], ['deen', 'Deen', tap('I’m on page…'), 'Last page you finished'],
      ['deen/quran', 'Quran', row('Fake listening'), 'What you listened to'], ['deen/quran', 'Quran', tap('Edit khatm'), 'Pages in your mushaf'],
      ['deen/hifz/para-1', 'Para 1', tap('Edit page numbers and target'), 'I already know up to page (optional)'], ['deen/hifz/para-1', 'Para 1', row('901'), 'Page number in your mushaf'], ['deen/hifz/teacher', 'Teacher log', tap('Log a lesson'), 'What they said (optional)'], ['deen/hifz/teacher', 'Teacher log', row('Fake lesson'), 'What your teacher heard'],
      ['deen/knowledge', 'Knowledge', tap('Log a session'), 'What I learnt'], ['deen/knowledge', 'Knowledge', row('Fake topic'), 'What you studied'], ['deen/fasting', 'Fasting', tap('Log a fast'), 'Note (optional)'],
      ['deen/sunnah', 'Sunnah of the week', first, 'Text'], ['deen/ramadan', 'Ramadan', tap('Edit dates and goal'), 'Khatm goal (optional)'],
      ['body/weight', 'Weight', first, 'Weight (kg)'], ['body/weight', 'Weight', tap('Add an earlier one'), 'Weight (kg)'], ['body/waist', 'Waist', first, 'Waist (cm)'], ['body/performance', 'Performance', row('Bike'), 'Notes (optional)'], ['body/performance', 'Performance', tap('Log cardio'), 'Notes (optional)'],
      ['body/performance', 'Performance', row('30:00'), 'Time (minutes:seconds)'], ['body/performance', 'Performance', tap('Add an earlier day'), 'Steps'], ['body/food/edit', 'Edit food ticks', first, 'Text'], ['body/plan/push', 'Push', first, 'Exercise'], ['body/plan/push', 'Push', tap('Add an exercise'), 'Form notes'],
      ['mind/pillars', 'Seven pillars', row('Rate '), 'What shows it?'], ['mind/deep', 'Deep work', tap('Log one I did'), 'What did you work on?'], ['mind/learning', 'Learning', tap('Log learning'), 'What from?'], ['mind/learning', 'Learning', row('Fake course'), 'One thing I learnt (optional)'],
      ['mind/library', 'Library', tap('Add to the library'), 'Title'], ['mind/book/lb', 'Fake book', tap('Edit details'), 'Author (optional)'], ['mind/decisions', 'Decisions', tap('Add a decision'), 'Why (optional)'], ['mind/decision/de', 'Decision', tap('Edit the decision'), 'What do you expect to happen?'], ['mind/decision/de', 'Decision', tap('Follow up early'), 'What happened (optional)'],
      ['mind/setbacks', 'Setbacks', tap('Log a setback'), 'What happened?'], ['mind/setbacks', 'Setbacks', row('Fake setback'), 'What did it teach you? (optional)'], ['mind/struggling', 'I’m struggling', tap('Add someone you trust'), 'Name'], ['mind/struggles', 'Earlier entries', row('Fake feeling'), 'What do I control here?'],
      ['money/spending', 'Spending', tap('Add money in or out'), 'What was it? (optional)'], ['money/spending', 'Spending', row('Fake spend'), 'Note (optional)'], ['money/budgets', 'Budgets', tap('Add a category'), 'Name'], ['money/bills', 'Bills', tap('Add a bill'), 'Bill'], ['money/bills', 'Bills', row('Fake bill'), 'Amount paid'], ['money/import', 'Bank files', tap('Add an account'), 'Name'],
      ['money/savings', 'Savings and investments', tap('Add a pot or investment'), 'Name'], ['money/savings', 'Savings and investments', tap('Set a yearly target'), 'Target'], ['money/family', 'Family giving', tap('Add giving'), 'Who for? (optional)'], ['money/car/cr', 'Car', tap('Add a cost'), 'What was it for?'], ['money/car/cr', 'Car', tap('I sold it'), 'Sold for'], ['money/car/cr', 'Car', tap('Edit the car'), 'Car'], ['money/zakat', 'Zakat', tap('Set your zakat date and nisab'), 'Nisab today'], ['money/review', 'Sunday spending review', tap('Finish this review'), 'What will you change next week? (optional)'],
    ];
    for (const [i, [hash, title, show, field]] of forms.entries()) {
      await go(hash, title); await show(); const was = await val(field);
      await outside(); await closed(); // nothing typed: closes straight away
      await show(); await d.type(field, 'Fake words'); await [outside, escape, () => inSheet('Close')][i % 3]();
      await d.see('Discard what you typed?'); await outside(); await escape(); // tapping outside again isn't a yes
      assert.equal(await val(field), 'Fake words', `${title}: ${field}`);
      await inSheet('Keep editing'); await d.gone('Discard what you typed?'); assert.equal(await val(field), 'Fake words');
      await d.type(field, was); await inSheet('Close'); await closed(); // put back as it was: nothing to lose
      await show(); await d.type(field, 'Fake words'); await outside(); await inSheet('Discard'); await closed();
      await show(); assert.equal(await val(field), was, `${title}: ${field} after discarding`); await inSheet('Close'); await closed();
    }
    assert.deepEqual((await rows(d, 'meta')).filter(m => m.id.startsWith('draft.')), []); // no drafts left behind
    await go('plan', 'Plan'); await d.tap('Add task'); await d.type('Task', 'Fake kept'); await outside(); await d.see('Discard what you typed?');
    await d.reload(); await d.see('More'); await d.tap('Add task'); await d.see('Picked up where you left off'); assert.equal(await val('Task'), 'Fake kept'); // closed while it was asking
  });

  await it('time blocks: if saving fails, what you typed is still there', async () => {
    await go('today/blocks', 'Time blocks'); await d.tap('Add block'); await d.type('Block', 'Fake block'); await sleep(600);
    await d.run(() => { const put = IDBObjectStore.prototype.put; window.mend = () => { IDBObjectStore.prototype.put = put; }; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'dayPlans') throw new Error('fake failure'); return put.apply(this, a); }; });
    await d.tap('Save blocks'); await d.see('fake failure'); if (d.errors) d.errors = d.errors.filter(e => !/fake failure/.test(e));
    assert.equal((await rows(d, 'dayPlans')).length, 0); assert.equal((await rows(d, 'meta')).filter(m => m.id.startsWith('draft.blocks')).length, 1);
    await d.reload(); await d.see('Picked up where you left off'); assert.equal(await d.run(() => document.querySelector('.block-edit input').value), 'Fake block');
    await d.tap('Save blocks'); await d.see('Coming up'); await d.see('Fake block');
    await d.waitFor(() => !document.querySelector('.block-edit')); await sleep(600);
    assert.equal((await rows(d, 'dayPlans'))[0].blocks.length, 1); assert.equal((await rows(d, 'meta')).filter(m => m.id.startsWith('draft.blocks')).length, 0);
  });

  await it('salah: every status, the mosque bonus, reasons, the make-up list and the streak', async () => {
    const y = await day(d, -1), before = [-4, -3, -2].map(n => n); const recs = { salah: [], quranLog: [], ticks: [] };
    for (const n of before) for (const [k, l] of Object.entries(fullDay(await day(d, n)))) recs[k].push(...l);
    for (const [k, l] of Object.entries(fullDay(y, { isha: '-' }))) recs[k].push(...l);
    await seed(d, recs); await open('deen');
    await d.see('to keep your 3-day streak'); await d.see('Not logged: Isha.'); await d.see('0 days'); await d.see('Best: 3 days');
    await d.tap('Log it'); await d.see('4 of 5'); await salah('Isha'); await d.tap('Late'); await d.see('5 of 5'); await d.see('A full day');
    await go('deen', 'Deen'); await d.see('4 days'); await d.gone('to keep your');
    for (const [p, v] of [['Fajr', 'Jamaat'], ['Dhuhr', 'On time'], ['Asr', 'Late'], ['Maghrib', 'On time'], ['Isha', 'On time']]) { await salah(p); await d.tap(v); }
    await d.see('5 of 5 salah'); await d.see('At the mosque'); await d.run(() => document.querySelector('.switch').click()); await d.see('Jamaat 1, Mosque 1');
    await d.press('One page more'); await d.tap('Scheduled revision'); await d.see('5 days');
    await salah('Asr'); await d.tap('Missed'); await d.see('Why was it missed?'); await d.see('0 days'); await d.see('1 to make up'); await d.tap('Asleep'); // breaks at once
    await d.waitFor(() => [...document.querySelectorAll('[aria-pressed=true]')].some(b => b.innerText === 'Asleep'));
    await d.tap('Other reason'); assert.equal(await val('Reason'), 'Asleep'); await d.type('Reason', 'Fake reason'); await inSheet('Save'); await closed(); await d.see('Fake reason');
    await d.tap('Missed witr?'); await d.run(() => { const g = [...document.querySelectorAll('[role=group]')].find(g => g.getAttribute('aria-label') === 'Witr'); [...g.querySelectorAll('button')].find(b => b.innerText === 'Missed').click(); }); await d.see('2 to make up');
    await go('deen/makeup', 'Make-up list'); await d.see('Asr 1, Witr 1'); await d.see('Fake reason');
    const made = name => d.waitFor(n => { const b = [...document.querySelectorAll('button')].find(b => b.getAttribute('aria-label')?.startsWith(n)); b?.click(); b?.click(); return !!b; }, name);
    await made('Made up Asr'); await d.see('1 to make up'); await made('Made up Witr'); await d.see('Nothing to make up'); await d.see('Made up today');
    await go('deen', 'Deen'); await d.see('0 days'); await d.see('Best: 4 days'); // made up doesn't rebuild it
    await go('deen/makeup', 'Make-up list'); await made('Undo Asr'); await d.see('1 to make up');
    const asr = (await rows(d, 'salah')).find(r => r.date > y && r.prayer === 'asr'); assert.deepEqual([asr.status, asr.reason, asr.madeUpOn], ['missed', 'Fake reason', null]);
    await go('today', 'Today'); await d.see('4 of 5'); await salah('Asr'); await d.tap('Late'); await d.see('5 of 5'); await go('deen', 'Deen'); await d.see('5 days'); // logged wrongly, now fixed
    await salah('Fajr'); await d.tap('Clear Fajr'); await d.tap('Tap again to clear it'); await d.see('4 of 5 salah'); await d.see('4 days');
  });

  await it('sunnah, witr, Quran pages, khatm and listening', async () => {
    await go('deen', 'Deen'); for (const n of ['Before Fajr', 'Before Dhuhr', 'After Dhuhr', 'After Maghrib', 'After Isha', 'Witr']) await d.press(n, 2); // double taps count once
    await d.see('12 of 12 rak’ahs'); await d.see('Sunnah 5, Witr 1');
    await d.press('One page more', 6); await d.see('6 pages read today'); await d.press('One page less', 2); await d.see('4 pages read today');
    await d.tap('Start a khatm'); await d.see('Last 7 days'); await d.tap('Start a khatm'); await d.type('Pages in your mushaf', 'lots'); await inSheet('Start'); await d.see('Type how many pages');
    await d.type('Pages in your mushaf', '20'); await d.type('Starting page', '11'); await d.type('Finish by (optional)', await day(d, 4)); await inSheet('Start'); await closed(); await d.see('Page 10 of 20, 10 left'); await d.see('2 pages a day');
    await go('deen', 'Deen'); await d.press('One page more', 3); await d.see('page 13 of 20'); await d.see('7 pages read today');
    await d.tap('I’m on page…'); await d.type('Last page you finished', '5'); await inSheet('Save'); await d.see('already finished page 10'); await d.type('Last page you finished', '19'); await inSheet('Save'); await closed(); await d.see('page 19 of 20');
    await d.press('One page more', 5); await d.see('page 20 of 20'); await sleep(200); assert.equal((await rows(d, 'quranLog')).find(r => r.khatmId).pages, 10); // never past the end
    await go('deen/quran', 'Quran'); await d.see('100%'); await d.tap('Mark this khatm finished'); await d.see('Finished:'); await d.see('Start a khatm');
    await d.tap('Add'); await inSheet('Save'); await d.see('Write what you listened to'); await d.type('What you listened to', 'Fake listening'); await d.type('Minutes (optional)', '20'); await inSheet('Save'); await closed(); await d.see('20 min');
    await d.waitFor(() => { const b = [...document.querySelectorAll('button.row')].find(b => b.innerText.startsWith('Fake')); b?.click(); return !!b; }); await d.type('What you listened to', 'Fake second'); await inSheet('Save'); await closed(); await d.see('Fake second');
    await open('deen'); await d.see('Listened: Fake second'); await d.see('14 pages read today'); await d.see('Listening 1');
    await go('deen/quran', 'Quran'); await d.waitFor(() => { const b = [...document.querySelectorAll('button.row')].find(b => b.innerText.startsWith('Fake')); b?.click(); return !!b; }); await inSheet('Delete'); await inSheet('Tap again to delete'); await closed(); await d.see('Nothing logged yet');
  });

  await it('prayer times: adjustments, method and high-latitude rule are kept, and reset', async () => {
    await go('deen/times', 'Prayer times'); await d.see('Next 7 days'); const table = () => d.run(() => [...document.querySelectorAll('.times tbody tr')].map(r => [...r.querySelectorAll('td')].map(c => c.innerText.trim())));
    const first = await table(), mins = t => t.split(':').reduce((h, m) => h * 60 + Number(m), 0); assert.equal(first.length, 7); assert.ok(first.flat().every(x => /^\d\d:\d\d$/.test(x)));
    await d.press('Fajr one minute later', 12); await d.see('+12 min'); await d.press('Isha one minute earlier', 3); await d.see('−3 min');
    assert.deepEqual((await table()).map((r, i) => r.map((t, j) => mins(t) - mins(first[i][j]))), Array(7).fill([12, 0, 0, 0, 0, -3]));
    await open('deen/times'); await d.see('+12 min'); // kept after closing
    const choose = v => d.waitFor(v => { const s = document.querySelector('select'); if (!s) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return true; }, v);
    await d.see('only matters if you change the method'); await choose('MuslimWorldLeague'); await d.gone('only matters if you change the method'); await d.tap('Twilight angle');
    await choose('Other'); await d.type('Fajr angle', '99'); await d.see('From 5 to 25'); await d.type('Fajr angle', '15'); await d.gone('From 5 to 25'); await sleep(200);
    const v = (await rows(d, 'settings')).find(r => r.id === 'prayer').value; assert.deepEqual([v.method, v.highLatitude, v.fajrAngle, v.adjust.fajr], ['Other', 'twilightangle', 15, 12]);
    await d.tap('Reset to the defaults'); await d.tap('Tap again to reset everything'); await d.gone('+12 min'); assert.deepEqual(await table(), first);
  });

  if (engine === 'chromium') await it('midnight, an early June Fajr and both clock changes, logged through the screen', async () => {
    await d.p.clock.install({ time: new Date('2030-03-27T12:00:00Z') }); d.errors = [];
    const jump = async iso => { await d.p.clock.setSystemTime(new Date(iso)); await open('deen'); };
    const logAll = async () => { for (const p of ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']) { await salah(p); await d.tap('On time'); } await d.press('One page more'); await d.tap('New page'); await d.see('5 of 5 salah'); };
    // 00:30 on a clock-change night, then 02:30 after the clocks jumped: both still Saturday
    for (const [iso, name, n] of [['2030-03-29T20:00:00Z', 'Friday 29 March', 1], ['2030-03-31T00:30:00Z', 'Saturday 30 March', 2], ['2030-04-01T00:30:00Z', 'Sunday 31 March', 3], ['2030-04-01T20:00:00Z', 'Monday 1 April', 4]]) {
      await jump(iso); await d.see(name); await logAll(); await d.see(n === 1 ? '1 day' : `${n} days`);
    }
    // open across 03:00 with the clocks going back: Sunday starts, the streak stands
    for (const [iso, name] of [['2030-10-25T20:00:00Z', 'Friday 25 October'], ['2030-10-27T01:30:00Z', 'Saturday 26 October']]) { await jump(iso); await d.see(name); await logAll(); }
    await d.see('2 days'); await d.see('Best: 4 days'); await d.p.clock.fastForward(91 * 60000); await d.see('Sunday 27 October'); await d.see('0 of 5 salah'); await d.see('2 days');
    // in June the day turns at Fajr, a few minutes before 03:00
    await jump('2030-06-30T12:00:00Z'); const fajr = await d.run(async () => { const { timesFor } = await import('./js/core/prayer.js'); return timesFor('2030-07-01').fajr.toISOString(); });
    assert.match(fajr, /T01:5\d/); await jump(new Date(Date.parse(fajr) - 60000).toISOString()); await d.see('Sunday 30 June'); await d.p.clock.fastForward(76000); await d.see('Monday 1 July');
  });
}))));
