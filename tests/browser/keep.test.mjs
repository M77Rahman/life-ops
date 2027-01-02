// Nothing you've saved or typed is lost by one tap, a closed app or a tidy-up. The numbers are the
// findings they prove. All names, dates and amounts are made up.
import assert from 'node:assert/strict';
import { both, picture, plus, sleep } from './kit.mjs';

const hand = (id, date, amount, o = {}) => ({ id, date, amount, text: '', kind: 'spend', categoryId: 'fun', accountId: null, sorted: true, auto: false, from: null, pair: null, note: '', ...o });

both('today', async ({ it }) => {
  // ---- 1.1 ----
  await it('1.1 a new progress photo asks before it replaces one, and keeps the old one if you say no', async ({ d, go, rows, count }) => {
    const choose = (at, size) => d.waitFor(([i, b]) => { const f = [...document.querySelectorAll('input[type=file]')][i]; if (!f || f.disabled) return false; const dt = new DataTransfer(); dt.items.add(new File([new Uint8Array(b)], 'fake.png', { type: 'image/png' })); f.files = dt.files; f.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [at, picture(size)], 'a photo button');
    const front = async () => (await rows('measures')).find(r => r.kind === 'photos')?.photos.front;
    await go('body/photos', 'Photos'); await choose(0, 192); await d.see('Front, again'); const first = await front(); assert.ok(first);
    await choose(0, 512); await d.see('Replace the front photo?'); assert.equal(await front(), first); assert.equal((await count('photos', 1))[0].id, first);
    await d.tap('Keep the old one'); await d.gone('Replace the front photo?'); await sleep(200); assert.equal(await front(), first); await count('photos', 1);
    await choose(0, 512); await d.tap('Replace it'); await d.gone('Replace the front photo?'); const next = (await count('photos', 1))[0].id; assert.notEqual(next, first); assert.equal(await front(), next);
    // Another view on the same day has nothing to replace, so it doesn't ask.
    await choose(1, 192); await d.see('Side, again'); await count('photos', 2);
  });

  // ---- 1.2 ----
  await it('1.2 weight and steps: after a delete the box starts empty and saves what you type', async ({ d, go, one, count, holds, inSheet, closed, noDrafts }, today) => {
    const typeAndSave = async (label, v, shown) => { await d.type(label, v); await holds(label, v); await d.tap('Save'); await d.see(shown); };
    await go('body/weight', 'Weight'); await typeAndSave('This morning (kg)', '50', `50.0 ${'kg'} today`); await d.tap('Change'); await inSheet('Delete'); await d.tap('Tap again to delete').catch(() => {}); await closed(); await count('measures', 0);
    await holds('This morning (kg)', ''); await typeAndSave('This morning (kg)', '51', `51.0 ${'kg'} today`); await one('measures', `${today}|weight`, r => r?.value === 51); await noDrafts();
    await go('body/performance', 'Performance'); await typeAndSave('Steps today', '5000', '5,000 today'); await d.tap('Change'); await inSheet('Delete'); await d.tap('Tap again to delete').catch(() => {}); await closed(); await count('measures', 1);
    await holds('Steps today', ''); await typeAndSave('Steps today', '6000', '6,000 today'); await one('measures', `${today}|steps`, r => r?.value === 6000); await noDrafts();
  });
  await it('1.2 the shared form code: a form that stays on screen starts fresh, with a new id, and can be typed in again', async ({ d }) => {
    const out = await d.run(async () => {
      const { render } = await import('/life-ops/vendor/preact.js'), { html, useDraft } = await import('/life-ops/js/ui/kit.js'), { db } = await import('/life-ops/js/core/db.js'), { typing } = await import('/life-ops/js/core/updates.js');
      const root = document.body.appendChild(document.createElement('div')), wait = ms => new Promise(r => setTimeout(r, ms)); let now, n = 0;
      const Box = () => { now = useDraft('fake.box', { id: `id${++n}`, text: '' }); return now.form ? html`<i>${now.form.text}</i>` : null; };
      render(html`<${Box} />`, root); for (let i = 0; i < 100 && !now?.form; i++) await wait(50); const first = now.form.id, got = [];
      now.set({ text: 'one' }); await wait(600); got.push(now.form.text, now.dirty, !!await db.get('meta', 'draft.fake.box'), typing.busy());
      // What the keyboard sends while it's being cleared is still ignored.
      const c = now.clear(); now.set({ text: 'late' }); await c; await wait(600); got.push(now.form.text, now.dirty, !!await db.get('meta', 'draft.fake.box'), typing.busy(), now.form.id !== first, now.restored);
      now.set({ text: 'two' }); await wait(600); got.push(now.form.text, now.dirty, (await db.get('meta', 'draft.fake.box'))?.value.text, typing.busy());
      // One that stays on screen empties at once, and what comes next is new typing.
      const id = now.form.id, more = now.again(); await wait(0); got.push(now.form.text, now.form.id !== id); now.set({ text: 'three' }); await more; await wait(600); got.push(now.form.text, (await db.get('meta', 'draft.fake.box'))?.value.text);
      const set = now.set; await now.clear(); render(null, root); set({ text: 'ghost' }); await wait(600); got.push(!!await db.get('meta', 'draft.fake.box')); root.remove();
      return got;
    });
    assert.deepEqual(out, ['one', true, true, true, '', false, false, false, true, false, 'two', true, 'two', true, '', true, 'three', 'three', false]);
  });
  await it('1.2 every form that stays on screen after saving takes a second and a third entry', async ({ d, go, rows, seed, noDrafts, one, holds }, today) => {
    const texts = async (store, id) => ((await rows(store)).find(r => r.id === id)?.value ?? []).map(x => x.text);
    const add = async (label, button, words) => { for (const w of words) { await d.type(label, w); await holds(label, w); await d.tap(button); await holds(label, ''); await d.see(w); } await noDrafts(); };
    await go('deen/sunnah', 'Sunnah of the week'); await add('Add a Sunnah', 'Add', ['Fake line 1', 'Fake line 2', 'Fake line 3']); assert.deepEqual((await texts('settings', 'sunnahs')).slice(-3), ['Fake line 1', 'Fake line 2', 'Fake line 3']);
    await go('today/ideas', 'Extra time ideas'); await add('New idea', 'Add idea', ['Fake idea 1', 'Fake idea 2', 'Fake idea 3']); assert.deepEqual((await texts('settings', 'extraTime')).slice(-3), ['Fake idea 1', 'Fake idea 2', 'Fake idea 3']);
    await go('habits/scorecard', 'Scorecard'); await add('Something I do', 'Add', ['Fake habit 1', 'Fake habit 2', 'Fake habit 3']); assert.equal((await rows('scorecard')).length, 3);
    await seed({ plans: [{ id: 'p1', title: 'Fake plan', status: 'idea', month: null, start: null, end: null, who: '', notes: '', checklist: [], steps: [], docs: [] }] }); await go('life/plan/p1', 'Fake plan'); await add('Add to the checklist', 'Add', ['Fake step 1', 'Fake step 2', 'Fake step 3']); assert.deepEqual((await one('plans', 'p1')).checklist.map(i => i.text), ['Fake step 1', 'Fake step 2', 'Fake step 3']);
    await go('body/waist', 'Waist'); await d.type('Waist today (cm)', '90'); await holds('Waist today (cm)', '90'); await d.tap('Save'); await one('measures', `${today}|waist`, r => r?.value === 90); await noDrafts();
    await go('mind/struggling', 'I’m struggling'); for (const w of ['Fake 1', 'Fake 2']) { await d.type('What are you feeling?', w); await holds('What are you feeling?', w); await d.tap('Save'); await holds('What are you feeling?', ''); } assert.deepEqual((await rows('struggles')).map(s => s.feeling).sort(), ['Fake 1', 'Fake 2']); await noDrafts();
  });
  await it('1.2 what you type straight after adding something is kept, even when the phone is slow', async h => {
    const { d, go, holds, noDrafts } = h; await go('money/words', 'Transfer words'); await d.type('Word or name', 'Fake first'); await holds('Word or name', 'Fake first');
    // A slow phone: each delete waits until it's let go.
    await d.run(async () => { const { db } = await import('/life-ops/js/core/db.js'), del = db.delete; window.letGo = null; const wait = new Promise(ok => { window.letGo = ok; }); db.delete = async function (...a) { const r = await del.apply(this, a); await wait; return r; }; });
    const words = async () => ((await h.rows('settings')).find(r => r.id === 'transferWords')?.value ?? []).map(w => w.text); await d.tap('Add'); await h.one('settings', 'transferWords'); await d.type('Word or name', 'Fake second'); await sleep(100); await d.run(() => window.letGo()); await sleep(600);
    await holds('Word or name', 'Fake second'); await d.tap('Add'); await d.see('Fake second'); await holds('Word or name', ''); await noDrafts(); assert.deepEqual(await words(), ['Fake first', 'Fake second']);
  });

  // ---- 1.3, 1.4 and 2.6 ----
  const startPush = async ({ d, go, seed }) => { await d.run(async () => { const { db } = await import('/life-ops/js/core/db.js'), { PLAN } = await import('/life-ops/js/logic/gym-plan.js'); await db.put('gymPlans', structuredClone(PLAN)); }); await go('body', 'Body'); await d.tap('Start, 75 min'); await d.see('Warm up, 10 min'); };
  const typeSet = async ({ fill }, name, v) => { for (const [k, label] of [['weight', 'weight in kg'], ['reps', 'reps'], ['left', 'reps left']]) if (v[k] !== undefined) await fill(`${name}, ${label}`, v[k]); };
  const bench = async h => (await h.rows('gymSets')).filter(x => x.exerciseId === 'bench').sort((a, b) => a.n - b.n).map(x => [x.weight, x.reps, x.left, x.done]), ticked = (d, name) => d.run(n => [...document.querySelectorAll('button.tick')].find(b => b.getAttribute('aria-label') === n)?.getAttribute('aria-checked'), `${name}, done`);
  await it('1.3 a set that Finish marked done stays done when you add reps left afterwards', async h => {
    const { d, fill } = h; await startPush(h); await typeSet(h, 'Bench press, Top', { weight: '40', reps: '8' }); await d.tap('Finish session'); await d.see('Push done'); await d.see('1 of');
    assert.equal(await ticked(d, 'Bench press, Top'), 'true'); await fill('Bench press, Top, reps left', '2'); await sleep(900); assert.deepEqual(await bench(h), [[40, 8, 2, true]]); assert.equal(await ticked(d, 'Bench press, Top'), 'true'); await h.go('body', 'Body'); await h.go('body/history', 'Gym history'); await d.see('1 set');
  });
  await it('1.4 Finish names half-filled sets and asks, and loses nothing if you go back', async h => {
    const { d, go } = h; await startPush(h); await typeSet(h, 'Bench press, Top', { weight: '40', reps: '8', left: '1' }); await typeSet(h, 'Bench press, Back-off 1', { weight: '36' }); await typeSet(h, 'Bench press, Back-off 2', { weight: '36.' });
    await d.tap('Finish session'); await d.see('2 sets aren’t finished'); await d.see('Bench press, Back-off 1. Add how many reps you did'); await d.see('Bench press, Back-off 2.'); await sleep(300);
    assert.deepEqual((await bench(h)).slice(0, 2), [[40, 8, 1, false], [36, null, null, false]]); assert.equal((await h.rows('gymSessions'))[0].endedAt, null);
    await d.tap('Go back to them'); await d.gone('2 sets aren’t finished'); await typeSet(h, 'Bench press, Back-off 1', { reps: '10' }); await typeSet(h, 'Bench press, Back-off 2', { weight: '' });
    await d.tap('Finish session'); await d.see('Push done'); assert.deepEqual(await bench(h), [[40, 8, 1, true], [36, 10, null, true]]);
  });
  await it('1.4 Finish without them leaves the half-filled sets out, only after you say so', async h => {
    const { d } = h; await startPush(h); await typeSet(h, 'Bench press, Top', { weight: '40', reps: '8', left: '1' }); await typeSet(h, 'Bench press, Back-off 1', { reps: '9' });
    await d.tap('Finish session'); await d.see('1 set isn’t finished'); await d.see('Add the weight'); await d.tap('Finish without it'); await d.see('Push done'); assert.deepEqual(await bench(h), [[40, 8, 1, true]]);
  });
  await it('2.6 Finish makes the same checks as the tick, so a mistyped set can’t become your best', async h => {
    const { d, go } = h; await startPush(h); await typeSet(h, 'Bench press, Top', { weight: '800', reps: '8' }); await typeSet(h, 'Bench press, Back-off 1', { weight: '36', reps: '8.5' }); await typeSet(h, 'Bench press, Back-off 2', { weight: '36', reps: '8', left: '99' });
    await d.tap('Finish session'); await d.see('3 sets aren’t finished'); await d.see('Bench press, Top. That weight looks wrong'); await d.see('Bench press, Back-off 1. Add how many reps'); await d.see('Bench press, Back-off 2. Check the reps left'); assert.equal((await h.rows('gymSessions'))[0].endedAt, null);
    await d.tap('Go back to them'); await typeSet(h, 'Bench press, Top', { weight: '80' }); await typeSet(h, 'Bench press, Back-off 1', { reps: '8' }); await typeSet(h, 'Bench press, Back-off 2', { left: '9' }); await d.tap('Finish session'); await d.see('Push done'); assert.deepEqual((await bench(h)).map(x => x[3]), [true, true, true]);
    await go('body/performance', 'Performance'); await d.see('Best 80 kg x 8');
  });

  // ---- 1.5 ----
  const iso = (day, time) => `${day}T${time}:00.000Z`, bill = today => ({ id: 'b1', name: 'Fake bill', amount: 900, every: 'month', start: today, categoryId: 'home', skipped: [], stopped: null });
  // Each: what it is, where it's kept, the record, the page, how to reach the button, the button, and anything else it needs.
  const ONCE = today => [
    ['salah record', 'salah', { id: `${today}|fajr`, date: today, prayer: 'fajr', status: 'missed', reason: 'Fake reason' }, ['today', 'Today'], h => h.d.waitFor(() => { const b = document.querySelector('.salah button'); b?.click(); return !!b; }, null, 'the salah buttons'), 'Clear Fajr'],
    ['fast', 'fasts', { id: today, date: today, status: 'missed', kind: 'ramadan', reason: 'Other', notes: 'Fake note', for: null }, ['deen/ramadan', 'Ramadan'], null, 'Clear fast', { seasons: [{ id: 's1', kind: 'ramadan', start: plus(today, -4), end: plus(today, 25), expected: false, khatms: null, mushafPages: null, asked: null, rituals: {} }] }],
    ['knowledge session', 'knowledgeLog', { id: 'k1', date: today, topic: 'Fake topic', minutes: 20, learnt: 'Fake long note', willDo: '' }, ['deen/knowledge', 'Knowledge'], h => h.hit('^Fake topic'), 'Delete'],
    ['teacher lesson', 'teacherLog', { id: 't1', date: today, heard: 'Fake heard', said: 'Fake said', work: '' }, ['deen/hifz/teacher', 'Teacher log'], h => h.hit('^Fake heard'), 'Delete'],
    ['listening', 'quranLog', { id: 'li1', date: today, kind: 'listen', what: 'Fake listening', minutes: 10 }, ['deen/quran', 'Quran'], h => h.hit('^Fake listening'), 'Delete'],
    ['line in a list', 'settings', { id: 'sunnahs', value: [{ id: 'x1', text: 'Fake own line' }] }, ['deen/sunnah', 'Sunnah of the week'], h => h.hit('^Fake own line$', 'button.row'), 'Remove'],
    ['weight', 'measures', { id: `${today}|weight`, date: today, kind: 'weight', value: 50 }, ['body/weight', 'Weight'], h => h.d.tap('Change'), 'Delete'],
    ['cardio', 'cardio', { id: 'c1', date: today, kind: 'run', minutes: 20, notes: 'Fake note' }, ['body/performance', 'Performance'], h => h.hit('Fake note'), 'Delete'],
    ['sleep night', 'sleep', { id: today, date: today, bed: iso(plus(today, -1), '22:00'), up: iso(today, '06:00') }, ['routine/sleep', 'Sleep'], h => h.hit('^Night to today'), 'Clear this night'],
    ['waiting habit', 'habits', { id: 'h1', name: 'Fake waiting habit', kind: 'good', obvious: 'Fake cue' }, ['habits/habit/h1', 'Fake waiting habit'], null, 'Delete'],
    ['scorecard line', 'scorecard', { id: 's1', text: 'Fake line', mark: 'good', at: 1 }, ['habits/scorecard', 'Scorecard'], h => h.hit('Fake line'), 'Remove'],
    ['urge started by mistake', 'urges', { id: 'u1', date: today, startedAt: new Date(Date.now() - 60000).toISOString(), habitId: null, place: 'Fake place', trigger: 'Fake trigger', strength: 3, result: null }, ['habits/urge', 'Urge'], null, 'Started by mistake'],
    ['Screen Time day', 'screenTime', { id: today, date: today, minutes: 200, overrides: 2 }, ['habits/screen-time', 'Screen Time'], h => h.d.tap('Log today'), 'Clear this day'],
    ['idea', 'settings', { id: 'extraTime', value: [{ id: 'i1', minutes: 5, text: 'Fake own idea' }] }, ['today/ideas', 'Extra time ideas'], h => h.hit('^Fake own idea$', 'button.row'), 'Remove'],
    ['contact log', 'contactLog', { id: `${plus(today, -3)}|p1|called`, date: plus(today, -3), personId: 'p1', how: 'called' }, ['life/people', 'People'], async h => { await h.hit('^Fake Person'); await h.d.waitFor(() => { const l = [...document.querySelectorAll('.sheet details')]; l.forEach(x => { x.open = true; }); return l.length; }); }, 'Remove', { people: [{ id: 'p1', name: 'Fake Person', every: null, since: null }] }],
    ['trusted contact', 'settings', { id: 'trusted', value: { name: 'Fake Friend', phone: '020 7946 0000' } }, ['mind/struggling', 'I’m struggling'], h => h.d.tap('Change Fake Friend'), 'Remove'],
    ['follow-up', 'decisions', { id: 'd1', date: plus(today, -40), title: 'Fake decision', why: 'x', expect: 'y', confidence: 60, result: { date: today, outcome: 'yes', happened: 'Fake words', learnt: 'Fake learnt' } }, ['mind/decision/d1', 'Decision'], h => h.d.tap('Change this'), 'Undo the follow-up'],
    ['typed bill payment', 'transactions', hand(`bill|b1|${today}`, today, -900, { text: 'Fake bill', note: 'Fake note', billId: 'b1', billDue: today }), ['money/bills', 'Bills'], h => h.hit('^Fake bill.*Today', 'button.row'), 'It wasn’t this bill', { bills: [bill(today)] }],
  ];
  const gone = { settings: r => !r || Array.isArray(r.value) && !r.value.length, decisions: r => !r.result };
  await it('1.5 nothing is deleted by one tap: all 18 ask for a second', async ({ d, go, seed, rows, one }, today) => {
    for (const [name, store, rec, [hash, title], reach, button, more] of ONCE(today)) {
      const now = async () => (await rows(store)).find(r => r.id === rec.id) ?? null, is = gone[store] ?? (r => !r);
      await go('more', 'More'); await seed({ ...more, [store]: [rec] }); await go(hash, title); await reach?.({ d, hit: (re, where) => d.waitFor(([r, w]) => { const b = [...document.querySelectorAll(w)].filter(e => new RegExp(r, 's').test(e.innerText.trim()) && !e.disabled).at(-1); b?.click(); return !!b; }, [re, where ?? 'button,a'], `${name}: ${re}`) });
      await d.tap(button).catch(e => { throw new Error(`${name}: ${e.message}`); }); await sleep(250); assert.ok(!is(await now()), `${name}: one tap deleted it`);
      const again = await d.waitFor(() => { const b = [...document.querySelectorAll('button')].filter(b => /^(Tap again|Sure\?)/.test(b.innerText.trim())).at(-1); return b && { t: b.innerText.trim() }; }, null, `${name}: a second tap to confirm`);
      await d.tap(again.t); await one(store, rec.id, is);
      for (const s of [store, ...Object.keys(more ?? {})]) await d.run(async ([s]) => { const { db } = await import('/life-ops/js/core/db.js'); for (const r of await db.all(s)) await db.delete(s, r.id); }, [s]);
    }
  });

  // ---- 1.6 ----
  const DAY = { id: 'tpl', name: 'Fake shift', kind: 'work', mustBeUpBy: null, getUp: null, blocks: [{ title: 'Fake work', start: '09:00', end: '17:00' }] };
  await it('1.6 a template asks before it replaces time blocks you’ve half changed, for tomorrow and in the Sunday review', async ({ d, go, seed, rows, drafts, one }, today) => {
    const next = plus(today, 1), half = async () => { await go(`today/blocks/${next}`, 'Time blocks'); await d.tap('Add block'); await d.type('Block', 'Fake half-typed block'); await sleep(600); };
    await seed({ templates: [DAY] }); await half(); await go('routine', 'Routine'); await d.tap('Fake shift'); await d.see('Use Fake shift?'); await d.see('haven’t saved'); await sleep(200);
    assert.deepEqual(await rows('dayPlans'), []); assert.deepEqual(await drafts(), [`draft.blocks.${next}`]); await d.tap('Keep mine'); await d.gone('Use Fake shift?'); await go(`today/blocks/${next}`, 'Time blocks'); assert.equal(await d.waitFor(() => { const i = document.querySelector('.block-edit input'); return i && { v: i.value }; }).then(x => x.v), 'Fake half-typed block');
    await go('routine', 'Routine'); await d.tap('Fake shift'); await d.see('Use Fake shift?'); await d.tap('Replace'); await one('dayPlans', next, r => r?.blocks[0].title === 'Fake work'); assert.deepEqual(await drafts(), []);
    // Nothing half-typed: still one tap.
    await seed({ templates: [{ ...DAY, id: 'tp2', name: 'Fake day off' }] }); await d.tap('Fake day off'); await one('dayPlans', next, r => r?.templateId === 'tp2'); await d.gone('Use Fake day off?');
  });
  await it('1.6 the Sunday review’s shift picker asks too', async ({ d, go, seed, rows, drafts, one }, today) => {
    const [last, name] = await d.run(async t => { const { mondayOf, addDays, formatDay } = await import('/life-ops/js/core/dates.js'); return [addDays(mondayOf(t), -7), formatDay(t, { weekday: 'long' })]; }, today);
    await seed({ templates: [DAY] }); await go(`today/blocks/${today}`, 'Time blocks'); await d.tap('Add block'); await d.type('Block', 'Fake half-typed block'); await sleep(600); await go(`review/week/${last}`, 'Week review');
    await d.waitFor(([day, v]) => { const r = [...document.querySelectorAll('label.shift')].find(l => l.innerText.includes(day)), s = r?.querySelector('select'), o = s && [...s.options].find(o => o.text === v); if (!o) return false; s.value = o.value; s.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [name, 'Fake shift'], `Fake shift for ${name}`);
    await d.see('Use Fake shift?'); await d.see('haven’t saved'); await sleep(200); assert.deepEqual(await rows('dayPlans'), []); assert.deepEqual(await drafts(), [`draft.blocks.${today}`]); await d.tap('Replace'); await one('dayPlans', today, r => r?.templateId === 'tpl'); assert.deepEqual(await drafts(), []);
  });

  // ---- 1.7 ----
  await it('1.7 paying a bill keeps a half-typed amount and day when the app closes', async ({ d, go, open, seed, holds, inSheet, closed, noDrafts, one }, today) => {
    await seed({ bills: [bill(today)] }); const pay = async () => { await go('money/bills', 'Bills'); await d.waitFor(() => { const b = [...document.querySelectorAll('button.row')].find(b => /Due today/.test(b.innerText)); b?.click(); return !!b; }, null, 'the bill to pay'); };
    await pay(); await holds('Amount paid', '9'); await d.type('Amount paid', '12.34'); await d.type('Day paid', plus(today, -2)); await sleep(600); await open('money'); await pay(); await d.see('Picked up where you left off'); await holds('Amount paid', '12.34'); await holds('Day paid', plus(today, -2));
    await inSheet('Close'); await d.see('Discard what you typed?'); await inSheet('Keep editing'); await inSheet('Mark as paid'); await closed(); await noDrafts(); const t = await one('transactions', `bill|b1|${today}`); assert.deepEqual([t.amount, t.date, t.billDue], [-1234, plus(today, -2), today]);
  });
  await it('1.7 About you keeps what’s half-typed when the app closes, and saves or discards it', async ({ d, go, open, rows, holds, noDrafts, one }) => {
    await go('settings/about', 'About you'); await d.type('Date of birth', '2000-01-01'); await d.type('Height (cm)', '15'); await sleep(600); await open('settings/about'); await d.see('Picked up where you left off'); await holds('Date of birth', '2000-01-01'); await holds('Height (cm)', '15');
    await d.tap('Save'); await d.see('between 100 and 250'); assert.deepEqual((await rows('settings')).filter(r => r.id.startsWith('profile.')), []); // neither half is saved alone
    await d.type('Height (cm)', '150'); await d.tap('Save'); await d.see('Saved'); await one('settings', 'profile.heightCm', r => r?.value === 150); await one('settings', 'profile.dateOfBirth', r => r?.value === '2000-01-01'); await noDrafts(); await holds('Height (cm)', '150');
    await d.type('Height (cm)', '199'); await sleep(600); await open('settings/about'); await d.tap('Discard changes'); await holds('Height (cm)', '150'); await noDrafts(); await one('settings', 'profile.heightCm', r => r?.value === 150);
    await d.type('Height (cm)', ''); await d.tap('Save'); await d.see('Saved'); await one('settings', 'profile.heightCm', r => !r); await holds('Height (cm)', '');
  });
  await it('1.7 the name in “Save as a template too” is kept when the app closes', async ({ d, go, open, holds, inSheet, closed, rows, drafts }, today) => {
    await go(`today/blocks/${today}`, 'Time blocks'); await d.tap('Add block'); await d.type('Block', 'Fake block'); await d.tap('Save as a template too'); await d.type('Template name', 'Fake half a na'); await inSheet('Day off'); await sleep(600);
    await open(`today/blocks/${today}`); await d.tap('Save as a template too'); await holds('Template name', 'Fake half a na'); await d.type('Template name', 'Fake whole name'); await inSheet('Save template'); await closed(); const [t] = await rows('templates'); assert.deepEqual([t.name, t.kind, t.blocks.length], ['Fake whole name', 'off', 1]); assert.deepEqual((await drafts()).filter(x => !x.startsWith('draft.blocks')), []);
  });

  // ---- 1.8 ----
  await it('1.8 a setup file with two things of the same name adds both, as the preview says', async ({ d, go, rows, seed }) => {
    await seed({ lifeDates: [{ id: 'own', title: 'Fake own day', date: '2030-02-02', kind: 'event' }] });
    const file = JSON.stringify({ kind: 'life-ops-setup', format: 1, habits: [{ id: 'one', name: 'Fake habit', kind: 'good' }, { id: 'two', name: 'Fake habit', kind: 'bad' }], dates: [{ id: 'a', title: 'Fake day', date: '2030-01-01' }, { id: 'b', title: 'Fake day', date: '2030-01-01', notes: 'second' }, { id: 'c', title: 'Fake own day', date: '2030-02-02' }] });
    await go('settings/setup', 'Setup file'); await d.choose('fake.json', file); await d.see('4 to add'); await d.see('You already have one with this name'); await d.tap('Import 4 entries'); await d.see('4 added, 1 left as they were');
    assert.deepEqual([(await rows('habits')).map(h => h.id).sort(), (await rows('lifeDates')).map(h => h.id).sort()], [['setup.one', 'setup.two'], ['own', 'setup.a', 'setup.b']]);
    await d.choose('fake.json', file); await d.see('4 entries already on your phone'); // and a second import adds nothing
  });
});
