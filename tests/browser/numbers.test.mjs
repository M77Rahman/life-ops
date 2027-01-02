// The wrong numbers fixed in 0.11.0, each through its screen. The numbers are the findings they prove.
// Every name, shop, account and amount is made up.
import assert from 'node:assert/strict';
import { both, plus, sleep } from './kit.mjs';

const L = '£', uk = d => d.split('-').reverse().join('/');
const HEAD = 'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance';
const mixed = l => [HEAD, ...l.map(([product, at, text, amount, balance]) => `Fake,${product},${at},${at},${text},${amount},0.00,GBP,COMPLETED,${balance}`)].join('\n');
const plain = l => ['Date,Description,Amount,Balance', ...l.map(([date, text, amount, balance]) => `${uk(date)},${text},${amount},${balance}`)].join('\n');
const LOOK = o => ({ date: null, text: null, out: null, in: null, amount: null, balance: null, fee: null, state: null, currency: null, style: 'one', flip: false, ...o });

await both('money', async ({ it }) => {
  const file = (h, name, text) => h.go('money/import', 'Bank files').then(() => h.d.waitFor(([a, c]) => { const card = [...document.querySelectorAll('.card')].find(x => x.querySelector('h2')?.innerText === a), i = card?.querySelector('input[type=file]:not(:disabled)'); if (!i) return false; const dt = new DataTransfer(); dt.items.add(new File([c], 'fake.csv')); i.files = dt.files; i.dispatchEvent(new Event('change', { bubbles: true })); return true; }, [name, text], `the file button for ${name}`));
  const undo = async (h, n) => { await h.d.waitFor(n => { const all = [...document.querySelectorAll('details')]; if (all.length < n + 1) return false; all[n].open = true; return true; }, n, 'the list of imports'); const tap = t => h.d.waitFor(([n, t]) => { const b = [...(document.querySelectorAll('details')[n]?.querySelectorAll('button') ?? [])].find(b => b.innerText.trim() === t && !b.disabled); b?.click(); return !!b; }, [n, t], `"${t}"`); await tap('Undo this import'); await tap('Tap again to undo it'); };
  const sums = h => h.d.run(async () => { const { db } = await import('/life-ops/js/core/db.js'), { spent, income } = await import('/life-ops/js/logic/money.js'), l = await db.all('transactions'); return [spent(l), income(l)]; });
  const bal = (h, id, balance, balanceOn) => h.one('accounts', id, a => a?.balance === balance && a.balanceOn === balanceOn);
  const ACC = on => ({ id: 'A', name: 'Fake account', bank: 'other', bankName: 'Fakebank', balance: 10000, balanceOn: on });

  // ---- 2.1 undoing an import ----
  await it('2.1 undoing an import puts the account’s balance back', async (h, today) => {
    const at = n => plus(today, -n); await h.seed({ accounts: [ACC(at(30))] });
    await file(h, 'Fake account', plain([[at(4), 'Fake shop', '-10.00', '990.00'], [at(3), 'Fake pay', '500.00', '1490.00']])); await h.d.tap('These are right'); await h.d.tap('Import 2 lines'); await h.d.see('2 lines added'); await bal(h, 'A', 149000, at(3));
    await undo(h, 0); await h.count('transactions', 0); await bal(h, 'A', 10000, at(30)); await h.d.see(`${L}100.00 on`);
  });
  await it('2.1 two imports undone in either order end at the balance you started with, and one you typed stays', async (h, today) => {
    const at = n => plus(today, -n), one = plain([[at(8), 'Fake shop', '-10.00', '90.00']]), two = plain([[at(4), 'Fake cafe', '-5.00', '85.00']]); await h.seed({ accounts: [ACC(at(30))] });
    const bring = async f => { await file(h, 'Fake account', f); await sleep(200); if ((await h.d.text()).includes('These are right')) await h.d.tap('These are right'); await h.d.tap('Import 1 line'); await h.d.see('1 line added'); };
    for (const order of [[1, 0], [0, 0]]) { await bring(one); await bal(h, 'A', 9000, at(8)); await bring(two); await bal(h, 'A', 8500, at(4)); await h.count('importBatches', 2); await undo(h, order[0]); await h.count('importBatches', 1); await bal(h, 'A', ...(order[0] ? [8500, at(4)] : [9000, at(8)])); await h.go('money', 'Money'); await h.go('money/import', 'Bank files'); await undo(h, 0); await h.count('importBatches', 0); await bal(h, 'A', 10000, at(30)); await h.go('money', 'Money'); }
    await bring(two); await h.go('money/import', 'Bank files'); await h.d.tap('Edit'); await h.d.type('Balance now (optional)', '77'); await h.inSheet('Save'); await h.closed(); await undo(h, 0); await h.count('importBatches', 0); await bal(h, 'A', 7700, at(4));
  });
  await it('2.1 an import from before this version can’t put the balance back, so it asks you to check it', async (h, today) => {
    await h.seed({ accounts: [ACC(plus(today, -3))], transactions: [{ id: 'old|2', date: plus(today, -3), amount: -500, text: 'Fake shop', kind: 'spend', categoryId: null, accountId: 'A', sorted: false, auto: false, pair: null, note: '', from: { date: plus(today, -3), amount: -500, text: 'Fake shop', batch: 'old' } }], importBatches: [{ id: 'old', date: today, at: new Date().toISOString(), accountId: 'A', added: 1, matched: 0 }] });
    await h.go('money/import', 'Bank files'); await undo(h, 0); await h.d.see('Check the balance'); await h.count('transactions', 0); await bal(h, 'A', 10000, plus(today, -3));
  });

  // ---- 2.2 savings in the same file ----
  await it('2.2 a Revolut file with savings in it: moving your own money isn’t spending or income', async (h, today) => {
    const at = (n, t) => `${plus(today, -n)} ${t}`; await h.seed({ accounts: [{ ...ACC(null), id: 'R', name: 'Fake card', bank: 'revolut', bankName: '', balance: null }] });
    const text = mixed([['Current', at(6, '09:00:00'), 'Fake shop', '-20.00', '480.00'], ['Current', at(5, '10:00:00'), 'To fake pot', '-50.00', '430.00'], ['Savings', at(5, '10:00:00'), 'From fake card', '50.00', '150.00'], ['Current', at(4, '11:00:00'), 'Fake pay', '100.00', '530.00']]);
    await file(h, 'Fake card', text); await h.d.see('Savings or pocket'); await h.d.tap('These are right'); await h.d.see('Transfers between your accounts'); await h.d.see('Out, 1 new line'); await h.d.see('In, 1 new line'); await h.d.tap('Import 4 lines'); await h.d.see('4 lines added'); await h.d.see('2 transfers');
    assert.deepEqual(await sums(h), [2000, 10000]); await bal(h, 'R', 53000, plus(today, -4)); const [a, b] = (await h.rows('transactions')).filter(t => t.kind === 'transfer'); assert.equal(a.pair, b.id); assert.equal(b.pair, a.id);
    await file(h, 'Fake card', text); await h.d.see('4 lines already here'); await h.d.tap('Nothing new to add. Finish'); await h.d.see('Nothing new in that file'); await h.count('transactions', 4); assert.deepEqual(await sums(h), [2000, 10000]);
    await undo(h, 0); await h.count('transactions', 0); await h.one('accounts', 'R', r => r.balance === null && r.balanceOn === null);
  });
  await it('2.2 lines the last version brought in wrongly are put right by choosing the file again', async (h, today) => {
    const d1 = plus(today, -5), head = HEAD.toLowerCase().replaceAll(',', '|'), line = (id, amount, text) => ({ id: `old|${id}`, date: d1, amount, text, kind: amount < 0 ? 'spend' : 'income', categoryId: null, accountId: 'R', sorted: false, auto: false, pair: null, note: '', from: { date: d1, amount, text, batch: 'old' } });
    await h.seed({ accounts: [{ ...ACC(null), id: 'R', name: 'Fake card', bank: 'revolut', bankName: '', balance: null }], transactions: [line(2, -5000, 'To fake pot'), line(3, 5000, 'From fake card')], settings: [{ id: 'csvLayouts', value: { revolut: { [head]: LOOK({ date: 2, text: 4, amount: 5, fee: 6, currency: 7, state: 8, balance: 9 }) } } }] }); assert.deepEqual(await sums(h), [5000, 5000]);
    await file(h, 'Fake card', mixed([['Current', `${d1} 10:00:00`, 'To fake pot', '-50.00', '430.00'], ['Savings', `${d1} 10:00:00`, 'From fake card', '50.00', '150.00']])); await h.d.see('2 lines already here'); await h.d.see('will be changed to transfers'); await h.d.tap('Change 2 lines to transfers'); await h.d.see('2 lines changed to transfers'); await h.count('transactions', 2); assert.deepEqual(await sums(h), [0, 0]); await bal(h, 'R', 43000, d1);
  });

  // ---- 2.3 a bill first due in the past ----
  await it('2.3 a new bill with an old date asks before it adds late payments', async (h, today) => {
    const old = plus(today, -100), add = async name => { await h.d.tap('Add a bill'); await h.d.type('Bill', name); await h.d.type('Amount', '10'); await h.d.type('Next due', old); await h.d.see('That date has passed'); await h.inSheet('Save'); await h.d.see('Choose what to do with the late ones'); await h.count('bills', name === 'Fake one' ? 0 : 1); };
    await h.go('money/bills', 'Bills'); await add('Fake one'); await h.hit('^Start from '); await h.inSheet('Save'); await h.closed(); const [one] = await h.count('bills', 1); assert.ok(!(await h.d.text()).includes('late'));
    const next = await h.d.run(async ([b, t]) => (await import('/life-ops/js/logic/money.js')).nextDue(b, [], t), [one, today]); assert.ok(next >= today && next <= plus(today, 31), next);
    await add('Fake two'); await h.hit('^Keep the \\d late ones'); await h.inSheet('Save'); await h.closed(); await h.count('bills', 2); await h.d.see('days late');
    // A change that doesn't touch the dates doesn't ask again.
    await h.hit('^Fake one\\n', '.card:last-of-type button.row, button.row'); await h.d.type('Amount', '12'); assert.ok(!(await h.d.text()).includes('That date has passed')); await h.inSheet('Save'); await h.closed(); await h.one('bills', one.id, b => b.amount === 1200 && b.start === one.start);
    // A date today or later never asks.
    await h.d.tap('Add a bill'); await h.d.type('Bill', 'Fake three'); await h.d.type('Amount', '3'); await h.d.type('Next due', today); await h.inSheet('Save'); await h.closed(); await h.count('bills', 3);
  });

  // ---- 2.4 deleting a car ----
  const garage = (today, o) => ({ id: 't', date: plus(today, -1), amount: -30000, text: 'FAKE GARAGE', kind: 'car', carId: 'c', carPart: 'cost', categoryId: null, accountId: 'A', sorted: true, auto: false, pair: null, note: '', from: { date: plus(today, -1), amount: -30000, text: 'FAKE GARAGE', batch: 'b' }, ...o }), car = today => ({ id: 'c', name: 'Fake car', boughtOn: plus(today, -40), price: 100000, soldOn: null, sale: null, partners: [] });
  await it('2.4 deleting a car sends its bank lines back to Sort, so the money still counts', async (h, today) => {
    await h.seed({ cars: [car(today)], transactions: [garage(today)], carEntries: [{ id: 'e', carId: 'c', date: today, amount: 100, kind: 'cost', what: 'Fake' }] }); assert.deepEqual(await sums(h), [0, 0]);
    await h.go('money/car/c', 'Car'); await h.d.tap('Edit the car'); await h.inSheet('Delete'); await h.d.see('1 bank line goes back to Sort'); await h.hit('^Tap again', '.sheet button'); await h.count('cars', 0); await h.count('carEntries', 0);
    const t = await h.one('transactions', 't', t => t.kind === 'spend'); assert.deepEqual([t.carId, t.carPart, t.sorted, t.auto, t.categoryId], [null, null, false, false, null]); assert.deepEqual(await sums(h), [30000, 0]); await h.go('money/sort', 'Sort'); await h.d.see('FAKE GARAGE');
  });
  await it('2.4 lines left behind by a car deleted in the last version are put right too', async (h, today) => {
    await h.raw('transactions', garage(today, { carId: 'gone' })); await h.open('money/spending'); await h.d.see('FAKE GARAGE'); await h.d.see('Not sorted yet'); await h.one('transactions', 't', t => t.kind === 'spend' && !t.sorted && t.carId === null); await h.go('money/sort', 'Sort'); await h.hit('^Transport$'); await h.one('transactions', 't', t => t.sorted && t.categoryId === 'transport');
  });

  // ---- 2.5 a target's count from last week ----
  await it('2.5 a half-finished change to a target never saves last week’s count into this week', async (h, today) => {
    const [monday, last] = await h.d.run(async t => { const { mondayOf, addDays } = await import('/life-ops/js/core/dates.js'); return [mondayOf(t), addDays(mondayOf(t), -7)]; }, today), T = { id: 'T', title: 'Fake target', area: '', amount: 9, unit: 'times' }, tick = (m, value) => ({ id: `${m}|target|T`, date: m, item: 'target|T', value, goal: 9 });
    await h.seed({ weeklyTargets: [T], ticks: [tick(last, 6), tick(monday, 1)] }); await h.raw('meta', { id: 'draft.target.T', value: { ...T, title: 'Fake targets', amount: '8', count: '6' }, updatedAt: `${plus(last, 2)}T12:00:00.000Z` });
    await h.go('plan', 'Plan'); await h.hit('^Fake target'); await h.d.see('Picked up where you left off'); await h.holds('Target', 'Fake targets'); await h.holds('How many a week', '8'); await h.holds('Done this week', '1'); await h.inSheet('Save'); await h.closed();
    await h.one('weeklyTargets', 'T', t => t.amount === 8); assert.equal((await h.one('ticks', `${monday}|target|T`)).value, 1); assert.equal((await h.one('ticks', `${last}|target|T`)).value, 6);
    // This week's own half-typed count is still kept.
    await h.hit('^Fake targets'); await h.d.type('Done this week', '3'); await sleep(700); await h.open('plan'); await h.hit('^Fake targets'); await h.d.see('Picked up where you left off'); await h.holds('Done this week', '3'); await h.inSheet('Save'); await h.closed(); await h.one('ticks', `${monday}|target|T`, t => t.value === 3);
  });

  // ---- 2.7, 2.8 tasks ----
  await it('2.7 a new task left half-typed yesterday is for today when you finish it', async (h, today) => {
    await h.raw('meta', { id: 'draft.task.new', value: { id: 'n', title: 'Fake ta', area: '', priority: 1, date: plus(today, -1), minutes: 5, pinned: false }, updatedAt: `${plus(today, -1)}T12:00:00.000Z` });
    await h.go('today', 'Today'); await h.d.tap('Add task'); await h.holds('Task', 'Fake ta'); await h.holds('Or pick a date', today); await h.d.type('Task', 'Fake task'); await h.inSheet('Add task'); await h.closed(); const t = await h.one('tasks', 'n'); assert.deepEqual([t.title, t.date, t.priority, t.minutes], ['Fake task', today, 1, 5]);
    await h.raw('meta', { id: 'draft.task.new', value: { id: 'm', title: 'Fake later', area: '', priority: 2, date: plus(today, 4), minutes: null, pinned: false }, updatedAt: `${plus(today, -1)}T12:00:00.000Z` }); await h.d.tap('Add task'); await h.holds('Task', 'Fake later'); await h.holds('Or pick a date', plus(today, 4));
  });
  await it('2.8 a task opened from a past day: Today and Tomorrow mean the real today and tomorrow', async (h, today) => {
    const past = plus(today, -3), title = await h.d.run(async d => (await import('/life-ops/js/core/dates.js')).formatDay(d), past); await h.seed({ tasks: ['a', 'b', 'c'].map(id => ({ id, title: `Fake task ${id}`, area: '', priority: 2, date: past, minutes: null, status: 'open', moves: 0, pinnedOn: null })) });
    await h.go(`today/${past}`, title); const open = id => h.hit(`^Fake task ${id}`, '.tick-text');
    await open('a'); await h.d.see('Edit task'); assert.deepEqual((await h.chips('When')).map(c => c[1]), [false, false, false]); await h.inSheet('Tomorrow'); await h.inSheet('Save'); await h.closed(); await h.one('tasks', 'a', t => t.date === plus(today, 1));
    await open('b'); await h.inSheet('Today'); await h.d.see('Keep in today’s top 3'); await h.d.tap('Keep in today’s top 3'); await h.inSheet('Save'); await h.closed(); await h.one('tasks', 'b', t => t.date === today && t.pinnedOn === today);
    // Ticking it on a past day still counts for that day.
    await h.d.waitFor(() => { const b = document.querySelector('[role=checkbox][aria-label="Fake task c"]'); b?.click(); return !!b; }, null, 'the tick for Fake task c'); await h.one('tasks', 'c', t => t.status === 'done' && t.doneOn === past);
  });

  // ---- 2.9 the spending review's note ----
  await it('2.9 editing a spending review leaves its note on the day you wrote it', async (h, today) => {
    await h.seed({ transactions: [{ id: 't', date: today, amount: -500, text: 'Fake', kind: 'spend', categoryId: 'fun', accountId: null, sorted: true, auto: false, from: null, pair: null, note: '' }] }); await h.go('money/review', 'Sunday spending review');
    const write = async text => { await h.d.waitFor(t => { const a = document.querySelector('.sheet textarea'); if (!a) return false; a.value = t; a.dispatchEvent(new Event('input', { bubbles: true })); return true; }, text, 'the note'); await h.inSheet('Save'); await h.closed(); };
    await h.d.tap('Finish this review'); await write('Fake change'); const [n] = await h.count('notes', 1); assert.equal(n.date, today); const wrote = plus(today, -9); await h.raw('notes', { ...n, date: wrote });
    await h.d.tap('Edit'); await write('Fake change, edited'); const now = await h.one('notes', n.id, x => x.text === 'Fake change, edited'); assert.equal(now.date, wrote);
    await h.d.tap('Edit'); await write(''); await h.count('notes', 0); await h.d.tap('Edit'); await write('Fake again'); assert.equal((await h.one('notes', n.id)).date, today);
  });

  // ---- 2.22 empty weeks ----
  await it('2.22 Trends count an empty gym week as zero after the first one, and say so', async (h, today) => {
    const mondays = await h.d.run(async t => { const { lastWeek } = await import('/life-ops/js/logic/review.js'), { addDays } = await import('/life-ops/js/core/dates.js'); return [0, 1, 2, 3].map(n => addDays(lastWeek(t), -7 * n)); }, today), at = (m, n) => `${plus(m, n)}T10:00:00.000Z`;
    await h.seed({ gymSessions: [0, 1, 2, 3].map(n => ({ id: `g${n}`, date: plus(mondays[3], n), startedAt: at(mondays[3], n), endedAt: at(mondays[3], n).replace('T10', 'T11'), exercises: [], minimum: [] })) });
    await h.go('review/trends', 'Trends'); await h.d.see('1 session'); await h.d.see('count as zero'); const row = await h.d.run(() => [...document.querySelectorAll('a.row')].find(a => a.innerText.includes('Gym sessions')).innerText); assert.ok(!row.includes('From 1 of 4'), row);
    await h.hit('^Gym sessions'); await h.d.see('Week by week'); await h.d.see('0 sessions');
  });
});
