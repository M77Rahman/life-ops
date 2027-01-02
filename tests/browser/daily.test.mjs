// Today, Plan and Journal, used through their screens.
import test from 'node:test';
import assert from 'node:assert/strict';
import { serve } from '../../tools/serve.mjs';
import { launch, missing, ENGINES } from './driver.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Reads a whole store straight from the database.
const rows = (d, store) => d.run(s => new Promise((ok, no) => { const r = indexedDB.open('m77-life-ops'); r.onerror = no; r.onsuccess = () => { const g = r.result.transaction(s).objectStore(s).getAll(); g.onsuccess = () => { r.result.close(); ok(g.result); }; }; }), store);
const day = (d, n = 0) => d.run(n => { const t = new Date(); if (t.getHours() < 3) t.setDate(t.getDate() - 1); t.setDate(t.getDate() + n); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`; }, n);

test('both engines', { concurrency: 2 }, top => Promise.all(ENGINES.map(engine => top.test(engine, { skip: missing(engine) }, async t => {
  const s = await serve();
  let d;
  t.after(async () => { await d?.stop(); await s.stop(); });
  const open = async hash => { await d.rest(); await d.goto('about:blank'); await d.goto(`${s.url}#/${hash}`); await d.see('More'); };
  const go = hash => d.run(h => { location.hash = `#/${h}`; }, hash);
  const it = (name, fn) => t.test(name, async () => { await d?.stop(); d = await launch(engine); await open('today'); await fn(); if (d.errors) assert.deepEqual(d.errors, []); });
  const val = async label => (await d.waitFor(l => { const i = document.getElementById([...document.querySelectorAll('.field label')].find(e => e.innerText === l)?.htmlFor); return i && { v: i.value }; }, label, `a field called "${label}"`)).v;

  await it('tasks: a half-typed one survives the app closing, and double taps do nothing extra', async () => {
    await d.see('Nothing for today yet'); await d.tap('Add task'); await d.type('Task', 'Fake task one'); await d.tap('High');
    await d.reload(); await d.see('More'); await d.tap('Add task'); // closed straight after typing
    await d.see('Picked up where you left off'); assert.equal(await val('Task'), 'Fake task one');
    await d.run(() => { const b = [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === 'Add task'); b.click(); b.click(); });
    await d.gone('Picked up where'); await d.see('Fake task one');
    let all = await rows(d, 'tasks'); assert.equal(all.length, 1); assert.deepEqual([all[0].priority, all[0].status, all[0].date], [1, 'open', await day(d)]);
    await d.press('Fake task one', 2); await d.waitFor(() => document.querySelector('.tick-text .done')); await sleep(200);
    assert.equal((await rows(d, 'tasks'))[0].status, 'done');
    await sleep(500); await d.press('Fake task one'); await d.waitFor(() => !document.querySelector('.tick-text .done'));
    await d.tap('Add task'); assert.equal(await val('Task'), ''); // the saved draft is gone
    await d.tap('Close');
  });

  await it('unfinished tasks from missed days ask to be moved or dropped', async () => {
    const y = await day(d, -1), old = await day(d, -40);
    for (const [name, date] of [['Fake A', y], ['Fake B', old], ['Fake C', y]]) { await go('plan'); await d.see('Weekly targets'); await d.tap('Add task'); await d.type('Task', name); await d.type('Or pick a date', date); await d.run(() => [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === 'Add task').click()); await d.see(name); }
    await go('today'); await d.see('Coming up'); await d.see('3 unfinished tasks');
    const act = (task, what, n = 1) => d.waitFor(([t, w, n]) => { const c = [...document.querySelectorAll('.warn-card .choose')].find(c => c.querySelector('b').innerText === t); if (!c) return false; const b = [...c.querySelectorAll('button')].find(b => b.innerText === w); for (let i = 0; i < n; i++) b.click(); return true; }, [task, what, n], `${what} on ${task}`);
    await act('Fake A', 'Tomorrow', 2); await d.see('2 unfinished tasks'); await act('Fake B', 'Drop'); await d.see('1 unfinished task'); await act('Fake C', 'Today'); await d.gone('unfinished task');
    const by = Object.fromEntries((await rows(d, 'tasks')).map(t => [t.title, t]));
    assert.deepEqual([by['Fake A'].date, by['Fake A'].moves, by['Fake B'].status, by['Fake C'].date], [await day(d, 1), 1, 'dropped', await day(d)]);
    await go('plan'); await d.tap('Done'); await d.see('Fake B'); await d.see('Dropped');
  });

  await it('weekly targets count every tap, however fast', async () => {
    await go('plan'); await d.see('No targets yet'); await d.tap('Add target'); await d.type('Target', 'Fake target'); await d.type('How many a week', 'lots');
    const save = () => d.run(() => [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === 'Add target').click());
    await save(); await d.see('should be a number'); await d.type('How many a week', '20'); await save(); await d.see('0 of 20 times');
    await d.press('One more: Fake target', 17); await d.see('17 of 20 times'); await d.press('One less: Fake target', 3); await d.see('14 of 20 times');
    await d.press('One more: Fake target', 6); await d.see('20 of 20 times, done');
    await open('plan'); await d.see('20 of 20 times');
  });

  await it('journal: saves as you type, even if the app closes straight away', async () => {
    await go('journal'); await d.see('No passcode yet');
    await d.type('What I did', 'Fake entry about a Café'); await d.reload(); await d.see('What I did');
    assert.equal(await val('What I did'), 'Fake entry about a Café');
    await d.press('Mood 4 of 5'); await d.press('Energy 2 of 5'); await d.type('Plan for tomorrow', '- Fake one\n- Fake two'); await d.see('Saved');
    await d.run(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.startsWith('Add each line')); b.click(); b.click(); });
    await d.see('2 tasks added'); await d.run(() => [...document.querySelectorAll('button')].find(b => b.innerText.startsWith('Add each line')).click()); await d.see('already in your tasks');
    assert.deepEqual((await rows(d, 'tasks')).map(t => t.date), Array(2).fill(await day(d, 1)));
    await d.type('What am I grateful for today?', 'Fake answer'); await d.see('Saved');
    await d.tap('Change the questions'); await d.type('Question 1', 'Fake new question?'); await d.tap('Save'); await d.gone('Question 1');
    await d.see('What am I grateful for today?'); // today is already answered, so it keeps its question
    const y = await day(d, -1); await go(`journal/${y}`); await d.see('Fake new question?'); await d.type('Win of the day', 'Fake win'); await go('journal/past'); // leaving saves too
    await d.see('Fake win'); await d.see('Fake entry'); await d.type('Search', 'cafe'); await d.gone('Fake win'); await d.see('Fake entry');
    await d.type('Search', 'nothing like this'); await d.see('Nothing found');
    const j = await rows(d, 'journal'); assert.equal(j.length, 2); const e = j.find(x => x.did); assert.deepEqual([e.mood, e.energy, e.did], [4, 2, 'Fake entry about a Café']);
  });

  await it('today: vision, salah, habits, career, dates, blocks, spare time and earlier days', async () => {
    await d.tap('Write your vision: who you’re becoming and why.'); await d.type('Vision', 'Fake vision'); await d.tap('Save'); await d.gone('Your vision'); await d.see('Fake vision');
    const salah = p => d.run(p => [...document.querySelectorAll('.salah button')].find(b => b.innerText.startsWith(p)).click(), p);
    await salah('Fajr'); await d.tap('Jamaat'); await d.see('1 of 5'); await salah('Dhuhr'); await d.tap('Missed'); await d.see('Missed'); await d.see('1 of 5');
    await d.tap('Late'); await d.see('2 of 5'); await d.tap('Clear Dhuhr'); await d.tap('Tap again to clear it'); await d.see('1 of 5');
    const add = async name => { await d.tap('Add habit'); await d.type('Habit', name); await d.tap('Core'); await d.run(() => { const b = [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === 'Save habit'); b.click(); b.click(); }); };
    await go('habits'); const shut = () => d.waitFor(() => !document.querySelector('.sheet')); await add('Fake habit'); await shut(); await add('FAKE habit'); await d.see('already have'); await d.tap('Close'); await d.tap('Discard'); await shut();
    assert.equal((await rows(d, 'habits')).length, 1);
    await go('today'); await d.press('Fake habit', 2); await d.press('Career work done'); await d.waitFor(() => document.querySelectorAll('.tick[aria-checked=true]').length === 2);
    await go('today/dates'); await d.tap('Add date'); await d.type('Name', 'Fake date'); await d.type('Date', await day(d, 12)); await d.tap('Save'); await d.see('12 days');
    await go('today/blocks'); await d.tap('Add block'); await d.type('Block', 'Fake block'); await d.type('Start', '03:00'); await d.type('End', '02:59');
    await d.tap('Save as a template too'); await d.type('Template name', 'Fake template'); await d.tap('Save template'); await d.see('Start from a template');
    await d.tap('Save blocks'); await d.see('Coming up'); await d.see('Fake block'); await d.see('left'); await d.see('12 days');
    await d.tap('5 min'); await d.see('Tidy one surface'); await d.tap('Other ideas'); await d.see('Reply to one message');
    await open('today'); for (const x of ['Fake vision', 'Fake block', '1 of 5']) await d.see(x);
    await go(`today/${await day(d, -1)}`); await d.see('0 of 5'); assert.ok(!(await d.text()).includes('Fake vision'));
    await d.press('Fake habit'); await d.waitFor(() => document.querySelectorAll('.tick[aria-checked=true]').length === 1);
    assert.deepEqual((await rows(d, 'ticks')).map(t => t.date).sort(), [await day(d, -1), await day(d)]);
    assert.equal((await rows(d, 'templates')).length, 1);
  });

  if (engine === 'chromium') {
    await it('03:00 on a Monday after the clocks change: new day, new week, and the journal stays put', async () => {
      d.errors = []; await d.p.clock.install({ time: new Date('2030-04-01T01:50:00Z') }); // Monday 02:50, still Sunday here
      await open('today'); await d.see('Sunday 31 March');
      await d.press('Career work done'); await d.waitFor(() => document.querySelector('.tick[aria-checked=true]'));
      await d.tap('Add task'); await d.type('Task', 'Fake left over'); await d.p.clock.runFor(500); await d.run(() => [...document.querySelectorAll('.sheet button')].find(b => b.innerText.trim() === 'Add task').click()); await d.see('Fake left over');
      await go('plan'); await d.see('Week of 25 March');
      await d.p.clock.fastForward(11 * 60000); await d.see('Week of 1 April'); await d.see('1 unfinished task');
      await go('today'); await d.see('Monday 1 April'); await d.waitFor(() => !document.querySelector('.tick[aria-checked=true]'));
      assert.deepEqual((await rows(d, 'days')).map(x => [x.date, x.careerDone]), [['2030-03-31', true]]);
      // typing across 03:00 stays on the day it was started
      await d.p.clock.setSystemTime(new Date('2030-04-02T01:59:00Z')); await open('journal'); await d.see('Monday 1 April 2030');
      await d.type('What I did', 'Fake late entry'); await d.p.clock.fastForward(5 * 60000); await d.see('It’s a new day');
      assert.equal(await val('What I did'), 'Fake late entry'); await d.type('What I did', 'Fake late entry, more'); await d.p.clock.fastForward(1000); await d.see('Saved');
      assert.deepEqual((await rows(d, 'journal')).map(x => [x.id, x.did]), [['2030-04-01', 'Fake late entry, more']]);
      await d.tap('Open today’s'); await d.see('Tuesday 2 April 2030'); assert.equal(await val('What I did'), '');
    });
  }
}))));
