// Habits, the urge button and Routine through their screens. Everything typed is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const rows = (d, store) => d.run(s => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops'); r.onerror = no; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); ok(g.result); }; }; }), store);
const row = async (d, store, id) => (await rows(d, store)).find(r => r.id === id);
const day = (d, n = 0) => d.run(async n => { const { lifeDay } = await import('./js/core/prayer.js'), { addDays } = await import('./js/core/dates.js'); return addDays(lifeDay(), n); }, n);
const seed = (d, recs) => d.run(async recs => { const { db } = await import('./js/core/db.js'); for (const [s, l] of Object.entries(recs)) for (const r of l) await db.put(s, r); }, recs);
const plus = (date, n) => new Date(Date.parse(date) + n * 864e5).toISOString().slice(0, 10);
const ticked = (id, from, days) => days.map(n => ({ id: `${plus(from, n)}|habit|${id}`, date: plus(from, n), item: `habit|${id}`, value: 1 }));
const upTo = n => Array.from({ length: n }, (_, i) => i);
const good = (id, from) => ({ id, name: `Fake ${id}`, kind: 'good', periods: [{ from, to: null }], easy: `Fake two minutes ${id}` });

test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve();
  let d;
  t.after(async () => { await d?.stop(); await s.stop(); });
  const open = async hash => { await d.rest(); await d.goto('about:blank'); await d.goto(`${s.url}#/${hash}`); await d.see('More'); };
  const go = async (hash, see) => { await d.run(h => { location.hash = `#/${h}`; }, hash); await d.waitFor(t => document.querySelector('h1')?.innerText.trim() === t, see, `the ${see} page`); };
  const only = process.env.ONLY && new RegExp(process.env.ONLY);
  const it = (name, fn) => (!only || only.test(name)) && t.test(name, async () => { await d?.stop(); d = await launch(engine); await open('today'); await fn(); if (d.errors) assert.deepEqual(d.errors, []); });
  const inSheet = text => d.waitFor(t => { const b = [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === t && !b.disabled); b?.click(); return !!b; }, text, `"${text}" in the form`);
  const twice = text => d.waitFor(t => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim() === t && !b.disabled); b?.click(); b?.click(); return !!b; }, text, `"${text}" to double tap`);
  const closed = () => d.waitFor(() => !document.querySelector('.sheet'), null, 'the form to close');
  const starts = text => d.waitFor(t => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.startsWith(t)); b?.click(); return !!b; }, text, `something starting "${text}"`);
  const has = async (store, id, ok = r => !!r) => { const end = Date.now() + 5000; for (;;) { const r = await row(d, store, id); if (ok(r)) return r; if (Date.now() > end) assert.fail(`${store} ${id}: ${JSON.stringify(r)}`); await sleep(40); } };
  const numbers = (a, b, c) => d.waitFor(n => [...document.querySelectorAll('.week.three b')].map(b => b.innerText).join() === n, [a, b, c].join(), `the numbers ${a}, ${b}, ${c}`);
  const add = async (name, kind, more = {}) => { await d.tap('Add habit'); await d.type('Habit', name); if (kind) await inSheet(kind); for (const [k, v] of Object.entries(more)) await d.type(k, v); await inSheet('Save habit'); await closed(); };
  const byName = async name => (await rows(d, 'habits')).find(h => h.name === name);

  await it('new habits: 3 start, the 4th waits, and a place opens when one holds for 2 weeks', async () => {
    await go('habits', 'Habits'); await d.see('Start with up to 3');
    for (const n of ['one', 'two', 'three']) { await add(`Fake ${n}`, null, { 'Make it obvious': 'Fake cue', 'Make it easy': 'Fake two minutes' }); await d.see(`Fake ${n}`); }
    await d.see('3 of 3 places used'); await d.see('14 days to go'); await d.tap('Add habit'); await d.see('Every place is taken, so it waits'); await inSheet('Close'); await closed(); await add('Fake four');
    await d.see('Waiting'); assert.ok(!(await byName('Fake four')).periods); assert.equal(await d.run(() => [...document.querySelectorAll('button')].find(b => b.innerText.trim() === 'Start').disabled), true);
    const today = await day(d), one = await byName('Fake one'); assert.deepEqual([one.periods, one.obvious, one.easy], [[{ from: today, to: null }], 'Fake cue', 'Fake two minutes']);
    await go('today', 'Today'); await d.see('Fake cue'); assert.ok(!(await d.text()).includes('Fake four')); await d.press('Fake one', 2); await has('ticks', `${today}|habit|${one.id}`, r => r?.value === 1); // a double tap is one tick
    await seed(d, { ticks: ticked(one.id, today, upTo(14).map(n => -n).filter(n => n !== -4 && n !== -9)) }); await open('habits'); await d.see('3 of 4 places used'); await d.see('Run of 12 days'); // 12 of 14, never two in a row
    await has('habits', one.id, h => h.heldOn === today);
    await twice('Start'); await d.see('4 of 4 places used'); assert.equal((await byName('Fake four')).periods.length, 1);
    await add('Fake five'); await d.tap('Fake five'); await d.see('waiting to start'); await d.see('Every place is taken'); await d.tap('Delete'); await d.tap('Tap again to delete'); await d.see('4 of 4 places used'); assert.equal((await rows(d, 'habits')).length, 4);
  });

  await it('two places taken at once can’t go over the limit, and stopping one frees its place', async () => {
    const today = await day(d); await seed(d, { habits: [good('a', plus(today, -2)), good('b', plus(today, -2)), { id: 'c', name: 'Fake c', kind: 'good' }, { id: 'e', name: 'Fake e', kind: 'good' }], ticks: [...ticked('a', today, [-2, -1]), ...ticked('b', today, [-2, -1])] });
    const errs = await d.run(async day => { const { startHabit } = await import('./js/sections/habits.js'); return (await Promise.allSettled([startHabit('c', new Map(), day), startHabit('e', new Map(), day)])).map(r => r.status); }, today); assert.deepEqual(errs, ['fulfilled', 'rejected']);
    await open('habits/habit/a'); await numbers(2, 2, 2); await d.tap('Stop this habit'); await d.see('stopped'); assert.deepEqual((await row(d, 'habits', 'a')).periods, [{ from: plus(today, -2), to: today }]);
    await go('habits', 'Habits'); await d.see('2 of 3 places used'); await d.tap('Start'); await d.see('3 of 3 places used'); await go('habits/habit/a', 'Fake a'); await d.tap('Start again'); await d.see('Every place for a new habit is taken'); await numbers(2, 2, 2); // nothing lost
  });

  await it('never miss twice: the alert on Today, filling in yesterday, and correcting a day', async () => {
    const today = await day(d), from = plus(today, -9); await seed(d, { habits: [{ id: 'old', name: 'Fake core', kind: 'core', easy: 'Fake short version' }, good('a', from)], ticks: [...ticked('old', today, [-5, -4, -3, -2]), ...ticked('a', from, [0, 1, 2, 3, 4, 5, 6])] });
    await open('today'); await d.see('Never miss twice.'); await d.see('Missed yesterday. Don’t miss twice: Fake short version'); await d.see('Missed 2 days running. Start again today: Fake two minutes a');
    await d.tap('Did it but didn’t tick it?'); await d.waitFor(() => /0 of 5/.test(document.body.innerText) && !document.body.innerText.includes('Never miss twice')); await d.press('Fake core'); await has('ticks', `${plus(today, -1)}|habit|old`);
    await go('today', 'Today'); await d.gone('Never miss twice.'); await d.see('Back on it today.'); await d.press('Fake a'); await d.gone('Back on it today.');
    await go('habits/habit/a', 'Fake a'); await numbers(1, 7, 8); const label = await d.run(async n => { const { formatDay } = await import('./js/core/dates.js'); return `${formatDay(n, { weekday: 'short', day: 'numeric', month: 'short' })}, missed`; }, plus(today, -1));
    await d.press(label); await has('ticks', `${plus(today, -1)}|habit|a`); await numbers(9, 9, 9); await open('habits'); await d.see('Promises kept'); await d.see('9 of 10 days, 4 to go'); await d.see('12 of the last 14 days done, never two misses in a row');
  });

  await it('bad and quit habits: clean days with nothing to log, a slip, and a quit date', async () => {
    const today = await day(d); await go('habits', 'Habits'); await add('Fake bad', 'Bad', { 'Instead, I’ll…': 'Fake swap', 'Make it invisible': 'Fake hide' }); await d.see('Instead: Fake swap'); await d.see('Day 1');
    await d.tap('Fake bad'); await numbers(0, 0, 0); await d.see('Fake hide'); await d.tap('Edit habit'); await d.type('Count clean days from', plus(today, 1)); await inSheet('Save'); await d.see('Choose today or an earlier day'); await d.type('Count clean days from', plus(today, -10)); await inSheet('Save'); await closed(); await numbers(10, 10, 10);
    await d.tap('I slipped'); await d.see('Log a slip'); await d.type('Day', plus(today, -4)); await d.type('Time', '13:00'); await d.type('Place', 'Fake shed'); await inSheet('Save'); await closed(); await numbers(3, 6, 9); await d.see('Gave in');
    await d.tap('I slipped'); await inSheet('Save'); await closed(); await numbers(0, 6, 9); await d.see('You slipped today');
    await go('habits', 'Habits'); await d.tap('Add habit'); await d.type('Habit', 'Fake quit'); await inSheet('Quit by a date'); await inSheet('Save habit'); await d.see('Choose the date you’re quitting'); await d.type('Quit date', plus(today, 12)); await inSheet('Save habit'); await closed(); await d.see('In 12 days');
    await d.tap('Fake quit'); await d.see('12 days to go'); await d.tap('Edit habit'); await d.type('Quit date', plus(today, -30)); await inSheet('Save'); await closed(); await numbers(30, 30, 30); const q = await byName('Fake quit'); assert.deepEqual([q.quitDate, q.cleanFrom ?? null], [plus(today, -30), null]);
    await d.tap('Stop this habit'); await d.see('stopped'); await d.tap('Start again'); await d.gone('stopped'); await numbers(30, 30, 30);
  });

  await it('urge button: one tap starts the timer, closing the app loses nothing, and the result is logged', async () => {
    const today = await day(d); await seed(d, { settings: [{ id: 'vision', value: 'Fake vision' }], habits: [{ id: 'x', name: 'Fake x', kind: 'bad', cleanFrom: plus(today, -5), replacement: 'Fake swap x' }, { id: 'y', name: 'Fake y', kind: 'quit', quitDate: plus(today, -3) }], urges: [{ id: 'u0', date: plus(today, -2), startedAt: `${plus(today, -2)}T12:00:00.000Z`, habitId: 'x', place: 'Fake shed', trigger: 'Fake trigger', strength: 3, result: 'passed' }] });
    await open('today'); await twice('I have an urge'); await d.see('Wait this out'); await d.see('Fake vision'); assert.equal((await rows(d, 'urges')).length, 2);
    await d.waitFor(() => /^(10:00|9:5\d)$/.test(document.querySelector('.timer b').innerText)); await d.see('Drink a glass of water'); await d.tap('Another idea'); await d.see('Step outside for some air');
    await d.tap('Fake x'); await d.see('Fake swap x'); await d.tap('Fake shed'); await d.type('Trigger', 'Fake new trigger'); await d.press('Strength 4 of 5'); await d.reload(); await d.see('Fake swap x'); // closed straight after typing
    assert.deepEqual(await d.run(() => [...document.querySelectorAll('.field input')].map(i => i.value)), ['Fake shed', 'Fake new trigger']); await go('today', 'Today'); await starts('Back to your timer'); await d.see('Wait this out');
    await d.tap('It passed'); await d.see('You beat that one'); await d.see('2 of 2 urges beaten'); await numbers(5, 5, 5); const u = (await rows(d, 'urges')).find(u => u.id !== 'u0'); assert.deepEqual([u.date, u.habitId, u.place, u.trigger, u.strength, u.result], [today, 'x', 'Fake shed', 'Fake new trigger', 4, 'passed']); assert.ok(u.startedAt && u.endedAt);
    await d.tap('Back to Today'); await d.tap('I have an urge'); await d.tap('Fake y'); await d.tap('I gave in'); await d.see('One slip, not two'); await numbers(0, 3, 3); await go('today', 'Today'); await d.tap('I have an urge'); await d.tap('Started by mistake'); await d.tap('Tap again to remove it'); await d.see('Coming up'); assert.equal((await rows(d, 'urges')).length, 3);
    await go('habits/urges', 'Urges'); await d.see('2 of 3'); await starts('Today'); await inSheet('It passed'); await inSheet('Save'); await closed(); await d.see('3 of 3'); await starts('Today'); await inSheet('Delete'); await inSheet('Tap again to delete'); await closed(); await d.see('2 of 2');
  });

  await it('“I gave in” always asks which one: in the timer, logging one later, and editing', async () => {
    const today = await day(d), gave = async () => (await rows(d, 'urges')).filter(u => u.result === 'gave').map(u => u.habitId); await seed(d, { habits: [{ id: 'x', name: 'Fake x', kind: 'bad', cleanFrom: plus(today, -5) }, { id: 'y', name: 'Fake y', kind: 'quit', quitDate: plus(today, -5) }, { id: 'c', name: 'Fake core', kind: 'core' }] });
    await open('today'); await d.tap('I have an urge'); await twice('I gave in'); await d.see('Which one did you give in to?'); assert.deepEqual(await gave(), []); await d.see('Wait this out');
    await d.waitFor(() => { const b = [...document.querySelectorAll('[role=alert] button')].find(b => b.innerText === 'Fake y'); b?.click(); b?.click(); return !!b; }); await d.see('One slip, not two'); await numbers(0, 5, 5); assert.deepEqual(await gave(), ['y']);
    await go('habits/urges', 'Urges'); await d.tap('Log an earlier one'); await d.type('Day', plus(today, -2)); await d.type('Time', '12:00'); await inSheet('I gave in'); await inSheet('Save'); await d.see('Choose the habit you gave in to.'); assert.equal((await rows(d, 'urges')).length, 1);
    await inSheet('Fake x'); await inSheet('Save'); await closed(); assert.deepEqual((await gave()).sort(), ['x', 'y']);
    await d.tap('Log an earlier one'); await inSheet('It passed'); await inSheet('Save'); await closed(); const free = (await rows(d, 'urges')).find(u => u.result === 'passed'); assert.equal(free.habitId, null); // beating one doesn’t need it
    await d.waitFor(() => { const b = [...document.querySelectorAll('button.row')].find(b => b.innerText.includes('Passed')); b?.click(); return !!b; }); await inSheet('I gave in'); await inSheet('Save'); await d.see('Choose the habit you gave in to.'); assert.equal((await row(d, 'urges', free.id)).result, 'passed');
    await inSheet('Fake x'); await inSheet('Save'); await closed(); assert.deepEqual([(await row(d, 'urges', free.id)).result, (await row(d, 'urges', free.id)).habitId], ['gave', 'x']);
    await d.waitFor(() => { const b = [...document.querySelectorAll('button.row')].find(b => b.innerText.includes('Fake y')); b?.click(); return !!b; }); await inSheet('Fake y'); await inSheet('Save'); await d.see('Choose the habit you gave in to.'); await inSheet('Close'); await inSheet('Discard'); await closed(); // taking it off again isn’t allowed either
    await d.run(async () => { const { db } = await import('./js/core/db.js'); for (const h of ['x', 'y']) await db.delete('habits', h); }); await go('today', 'Today'); await d.tap('I have an urge'); await d.tap('I gave in'); await d.see('One slip, not two'); // nothing to choose from: nothing to ask
  });

  await it('replacement pairs and the scorecard', async () => {
    await go('habits/swaps', 'Replacement pairs'); await d.see('Add a habit you want to break first'); await seed(d, { habits: [{ id: 'x', name: 'Fake x', kind: 'bad' }] }); await d.see('Add a swap'); await starts('When I want to'); await d.type('Instead, I’ll…', 'Fake swap'); await inSheet('Save'); await closed(); await d.see('Fake swap'); assert.equal((await row(d, 'habits', 'x')).kind, 'bad');
    await go('habits/scorecard', 'Scorecard'); for (const [x, m] of [['Fake first', 'Good'], ['Fake second', 'Bad'], ['Fake third', 'Neutral']]) { await d.type('Something I do', x); await d.tap(m); await d.tap('Add'); await d.see(x); }
    const order = l => d.waitFor(l => [...document.querySelectorAll('button.row .row-text')].map(x => x.innerText.slice(5)).join() === l, l, l); await d.see('1 good, 1 neutral, 1 bad'); await order('first,second,third');
    const pick = x => d.waitFor(x => { const b = [...document.querySelectorAll('button.row')].find(b => b.innerText.includes(x)); b?.click(); return !!b; }, x); await pick('Fake third'); await inSheet('Move up'); await closed(); await order('first,third,second');
    await pick('Fake second'); await inSheet('Good'); await inSheet('Save'); await closed(); await d.see('2 good, 1 neutral, 0 bad'); await pick('Fake first'); await inSheet('Remove'); await inSheet('Tap again to remove it'); await closed(); await order('third,second');
  });

  await it('Screen Time: a baseline week, then the target, overrides and starting over', async () => {
    const today = await day(d), log = (n, minutes, overrides = 0) => ({ id: plus(today, n), date: plus(today, n), minutes, overrides });
    await go('habits/screen-time', 'Screen Time'); await d.see('Start with a normal week'); await d.tap('Log yesterday'); await inSheet('Save'); await d.see('Type the hours and minutes'); await d.type('Hours', '3'); await d.type('Minutes', '75'); await inSheet('Save'); await d.see('from 0 to 59'); await d.type('Minutes', '30'); await inSheet('Save'); await closed();
    await d.see('Baseline week, day 2 of 7'); await d.press('One more override', 3); await has('screenTime', today, r => r?.overrides === 3 && r.minutes === null); await d.press('One less override'); await has('screenTime', today, r => r.overrides === 2); // every tap counts
    await seed(d, { screenTime: [log(-10, 250), log(-9, 230), log(-8, 240), log(-1, 200, 1)] }); await d.see('3 hr 30 min'); await d.see('You started at 4 hr'); await d.see('This week so far: 3 hr 20 min a day, on target'); await d.see('Target 3 hr 30 min or less, 3 overrides');
    await d.tap('Log today'); await d.type('Hours', '5'); await inSheet('Save'); await closed(); await d.see('4 hr 10 min a day, over target'); assert.deepEqual([(await row(d, 'screenTime', today)).minutes, (await row(d, 'screenTime', today)).overrides], [300, 2]);
    await d.tap('Start a new baseline week'); await d.tap('Tap again to start over'); await d.see('Baseline week, day 1 of 7'); assert.equal((await rows(d, 'screenTime')).length, 5);
  });

  await it('boredom menu: 3 lengths, all editable', async () => {
    await go('habits/bored', 'Boredom menu'); for (const x of ['5 minutes', '30 minutes', '1 hour or more', 'Go for a walk']) await d.see(x); await d.type('New idea', 'Fake idea'); await d.tap('1 hour+'); await d.tap('Add idea'); await d.see('Fake idea');
    await starts('Fake idea'); await d.type('Idea', 'Fake better idea'); await inSheet('5 min'); await inSheet('Save'); await closed(); await d.see('Fake better idea'); await starts('Go for a walk'); await inSheet('Remove'); await inSheet('Tap again to remove it'); await closed(); await d.gone('Go for a walk');
    const v = (await row(d, 'settings', 'boredomMenu')).value; assert.deepEqual([v.length, v.find(i => i.text === 'Fake better idea').minutes], [9, 5]); await open('habits/bored'); await d.see('Fake better idea'); await go('habits/help', 'Alert when apps open'); await d.see('Is Opened'); await d.see('Show Alert');
  });

  await it('routine: a template, one tap for tomorrow, and asking before losing your own changes', async () => {
    const today = await day(d), tomorrow = plus(today, 1), plan = () => row(d, 'dayPlans', tomorrow); await go('routine', 'Routine'); await d.tap('Add a template'); await d.type('Template name', 'Fake shift'); await d.type('Must be up by (optional)', '03:30'); await d.tap('Add block'); await d.tap('Save template'); await d.see('needs a name'); await d.type('Block', 'Fake work'); await d.tap('Save template'); await d.see('up by 03:30');
    await seed(d, { templates: [{ id: 'off', name: 'Fake day off', kind: 'off', blocks: [{ start: '10:00', end: '11:00', title: 'Fake rest' }] }] }); await go('routine', 'Routine'); await twice('Fake shift'); await d.see('Up at 03:30'); await d.see('Fake shift needs you up by then');
    const p = await has('dayPlans', tomorrow); assert.deepEqual([p.templateName, p.mustBeUpBy, p.blocks.length], ['Fake shift', '03:30', 1]); await d.tap('Fake day off'); await has('dayPlans', tomorrow, r => r.templateName === 'Fake day off' && r.mustBeUpBy === null); await d.gone('Up at 03:30');
    await d.tap('1 block. Change them'); await d.type('Block', 'Fake changed'); await d.tap('Save blocks'); await d.waitFor(() => document.querySelector('h1')?.innerText === 'Routine'); await d.tap('Fake shift'); await d.see('You’ve changed tomorrow’s blocks yourself'); await d.tap('Keep mine'); assert.equal((await plan()).blocks[0].title, 'Fake changed');
    await d.tap('Fake shift'); await d.tap('Replace'); await has('dayPlans', tomorrow, r => r.blocks[0].title === 'Fake work'); await go('routine/templates', 'Day templates'); await d.tap('Fake shift'); await d.type('Template name', 'Fake new name'); await d.type('Must be up by (optional)', '04:00'); await d.reload(); await d.see('aren’t saved yet'); await d.tap('Save template'); await d.see('Fake new name');
    assert.deepEqual([(await plan()).mustBeUpBy, (await plan()).templateName], ['03:30', 'Fake shift']); // a planned day never changes
    await d.tap('Fake new name'); await d.tap('Delete template'); await d.tap('Tap again to delete'); await d.gone('Fake new name'); assert.equal((await rows(d, 'templates')).length, 1); await go('routine/times', 'Wake and sleep times'); await d.type('Asleep by', '22:00'); await d.tap('Save'); await d.see('has to start before you’re asleep'); await d.type('Night checklist from', '21:30'); await d.tap('Save'); await d.waitFor(() => document.querySelector('h1')?.innerText === 'Routine'); assert.equal((await row(d, 'settings', 'routine')).value.asleep, '22:00');
  });

  await it('night checklist: 12 steps, Isha and the adhkar tick themselves, and it’s yours to edit', async () => {
    const today = await day(d), n = `${today}|night|`; await go('routine/checklist', 'Night checklist'); await d.waitFor(() => document.querySelectorAll('.night .step').length === 12, null, '12 steps'); await d.see('Isha isn’t logged'); await d.press('Stretch', 2); await has('ticks', `${today}|stretch`, r => r?.value === 1);
    await seed(d, { salah: [{ id: `${today}|isha`, date: today, prayer: 'isha', status: 'jamaat' }], ticks: [{ id: `${today}|dhikr|sleep`, date: today, item: 'dhikr|sleep', value: 1, counts: { wudu: 1, kursi: 1, baqarah: 1, quls: 3 } }] }); await d.see('Isha is logged. Witr isn’t yet'); await d.waitFor(() => document.querySelectorAll('.night .tick[aria-checked=true]').length === 3); await d.press('Pray if not done'); await sleep(200); assert.ok(!await row(d, 'ticks', `${n}pray`)); // it follows what’s logged
    await d.tap('Edit checklist'); await starts('Skincare'); await inSheet('Remove'); await inSheet('Tap again to remove it'); await closed(); await d.type('Add a step', 'Fake step'); await d.tap('Add'); await d.see('Fake step'); await go('routine/checklist', 'Night checklist'); await d.press('Fake step'); await d.waitFor(() => document.querySelectorAll('.night .tick[aria-checked=true]').length === 4); await go('routine', 'Routine'); await d.see('4 of 12');
  });

  await it('sleep: times typed in, hours in bed and the weekly average', async () => {
    const today = await d.run(async () => (await import('./js/core/dates.js')).localDay()); await go('routine/sleep', 'Sleep'); await starts('Night to today'); await inSheet('Save'); await d.see('Type at least one time'); await d.type('Going to sleep', '23:30'); await d.type('Got up', '07:00'); await inSheet('Close'); await d.see('Discard what you typed?'); await inSheet('Keep editing'); await inSheet('Save'); await closed(); await d.see('23:30 to 07:00');
    const ms = async id => { const s = await row(d, 'sleep', id); return new Date(s.up) - new Date(s.bed); }; await starts('Night to yesterday'); await d.type('Going to sleep', '08:00'); await d.type('Got up', '07:00'); await inSheet('Save'); await d.see('before you went to bed'); await d.type('Going to sleep', '00:30'); await inSheet('Save'); await closed(); const real = (await ms(today) + await ms(plus(today, -1))) / 2;
    const avg = await d.run(async ms => (await import('./js/logic/routine.js')).hours(ms), real); await d.see(`${avg} (2 nights)`); await go('routine', 'Routine'); await d.see(`Last 7 nights: ${avg} in bed on average, from 2 nights`); await d.see('In bed from 23:30 to 07:00');
    await d.tap('Change'); await inSheet('Clear this night'); await inSheet('Tap again to clear it'); await closed(); assert.equal((await rows(d, 'sleep')).length, 1);
  });

  if (engine === 'chromium') {
    const clock = async iso => { await d.p.clock.install({ time: new Date(iso) }); d.errors = []; }, jump = async (iso, hash) => { await d.p.clock.setSystemTime(new Date(iso)); await open(hash); };

    await it('urge timer: ten real minutes, even if the app was closed for most of them', async () => {
      await clock('2030-06-03T12:00:00Z'); await open('today'); await d.tap('I have an urge'); await d.see('10:00'); await d.p.clock.runFor(61000); await d.see('8:59'); await jump('2030-06-03T12:09:30Z', 'today'); await d.waitFor(() => /0:(30|2\d) left/.test(document.body.innerText)); await starts('Back to your timer'); await d.waitFor(() => /^0:(30|2\d)$/.test(document.querySelector('.timer b')?.innerText));
      await d.p.clock.runFor(31000); await d.see('Ten minutes done'); await go('today', 'Today'); await d.see('Log how that urge went'); await jump('2030-06-04T09:00:00Z', 'today'); await d.see('I have an urge'); await go('habits/urges', 'Urges'); await d.see('Not finished'); // the next day it’s just unfinished
    });

    await it('midnight: a slip at 01:30 after the clocks change belongs to the night before', async () => {
      await clock('2030-04-01T00:30:00Z'); await open('today'); await seed(d, { habits: [{ id: 'q', name: 'Fake quit', kind: 'quit', quitDate: '2030-03-25' }, good('a', '2030-03-25')], ticks: ticked('a', '2030-03-25', [0, 1, 2, 3, 4, 5]) }); // 01:30 on Monday 1 April, still Sunday here
      await open('habits/habit/q'); await numbers(6, 6, 6); await d.tap('I have an urge'); await d.tap('I gave in'); await numbers(0, 6, 6); assert.equal((await rows(d, 'urges'))[0].date, '2030-03-31'); await go('today', 'Today'); await d.see('Sunday 31 March'); await d.press('Fake a'); await has('ticks', '2030-03-31|habit|a');
      await jump('2030-04-01T08:00:00Z', 'habits/habit/q'); await numbers(0, 6, 6); await jump('2030-04-02T08:00:00Z', 'habits/habit/q'); await numbers(1, 6, 7); await go('habits', 'Habits'); await d.see('Missed yesterday'); await d.see('Fake two minutes a'); assert.equal((await rows(d, 'urges')).length, 1);
    });

    await it('a quit date arrives by itself, and the 2-week place opens day by day', async () => {
      await clock('2030-10-20T19:00:00Z'); await open('today'); await seed(d, { habits: [{ id: 'q', name: 'Fake quit', kind: 'quit', quitDate: '2030-10-22' }, good('a', '2030-10-14'), good('b', '2030-10-20'), good('c', '2030-10-20'), { id: 'w', name: 'Fake w', kind: 'good' }], ticks: ticked('a', '2030-10-14', upTo(6)) }); // over the October change
      await open('habits'); await d.see('In 2 days'); for (const [date, text] of [['21', 'Tomorrow'], ['22', 'Day 1'], ['23', '1 day clean'], ['27', '5 days clean']]) { await jump(`2030-10-${date}T19:00:00Z`, 'habits'); await d.see(text); }
      for (const n of [20, 21, 22, 23, 25, 26]) await d.run(async day => { const { db } = await import('./js/core/db.js'); await db.put('ticks', { id: `${day}|habit|a`, date: day, item: 'habit|a', value: 1 }); }, `2030-10-${n}`); // the 24th was missed
      await d.see('3 of 3 places used'); await d.see('Fake a has 1 day to go'); await d.press('Fake a'); await d.see('3 of 4 places used'); await d.tap('Start'); await d.see('4 of 4 places used');
      await jump('2030-12-05T19:00:00Z', 'habits'); await d.see('4 of 4 places used'); await d.see('Missed 38 days running'); // weeks of misses later, it's still open
      await go('habits/habit/a', 'Fake a'); await d.see('stays open'); await d.run(async () => { const { db } = await import('./js/core/db.js'); for (const t of await db.all('ticks')) await db.delete('ticks', t.id); }); await go('habits', 'Habits'); await d.see('4 of 4 places used'); // and if old ticks are corrected away
    });

    await it('wake times: winter, summer, and the morning and night cards on Today', async () => {
      await clock('2030-12-20T22:20:00Z'); await open('routine'); await d.see('Up at 07:29'); await d.see('35 minutes before sunrise, 08:04'); await go('routine/checklist', 'Night checklist'); await d.see('It came in at'); await go('today', 'Today'); await d.see('Asleep by 23:00'); await d.tap('Going to sleep'); await d.see('Going to sleep at 22:20'); await d.gone('Asleep by 23:00');
      await jump('2030-12-21T07:35:00Z', 'today'); await d.see('Good morning'); await d.see('Plan: 07:29'); await twice('I’m up'); await d.gone('Good morning'); await go('routine', 'Routine'); await d.see('9 hr 15 min'); assert.deepEqual((await rows(d, 'sleep')).map(s => [s.id, s.bed.slice(0, 16), s.up.slice(0, 16)]), [['2030-12-21', '2030-12-20T22:20', '2030-12-21T07:35']]);
      await jump('2030-06-20T21:20:00Z', 'today'); await d.gone('Night checklist'); await go('routine', 'Routine'); await d.see('04:08 for Fajr, then up at 08:30'); await d.see('Later than usual because Isha is at 22:41'); await jump('2030-06-20T21:45:00Z', 'today'); await d.see('Asleep by 23:26'); await d.tap('Going to sleep');
      await jump('2030-06-21T03:15:00Z', 'today'); await d.see('Fajr 04:08, up 08:30'); await d.see('not for Fajr'); await jump('2030-06-21T07:30:00Z', 'today'); await d.tap('I’m up'); await go('routine', 'Routine'); await d.see('9 hr 45 min');
    });

    await it('hours in bed across both clock changes, tapped after midnight', async () => {
      await clock('2030-03-30T23:30:00Z'); await open('routine'); await d.tap('Going to sleep'); await d.see('Going to sleep at 23:30'); await jump('2030-03-31T06:30:00Z', 'routine'); await d.tap('I’m up'); await d.see('7 hr'); await d.see('In bed from 23:30 to 07:30'); // 8 hours on the clock
      await jump('2030-10-26T23:40:00Z', 'routine'); await d.tap('Going to sleep'); await d.see('Going to sleep at 00:40'); await jump('2030-10-27T07:10:00Z', 'routine'); await d.tap('I’m up'); await d.see('7 hr 30 min'); await d.see('In bed from 00:40 to 07:10'); assert.deepEqual((await rows(d, 'sleep')).map(s => s.id), ['2030-03-31', '2030-10-27']);
    });
  }
}))));
