// The sums behind the 0.11.0 fixes. The numbers are the findings they prove. Every name and amount is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { guess, readTable, readRows, closing, mainRows, planImport } from '../../js/logic/csv.js';
import { spent, income, toSort, possiblePairs, unpaid, nextDue, lateFrom, fromNext, homeless } from '../../js/logic/money.js';
import { MEASURES, STORES, gather, trend, scoreboard } from '../../js/logic/review.js';
import { setProblem, started, linesOf, nameOfSet } from '../../js/logic/gym.js';
import { TEXTS } from '../../js/logic/texts.js';
import { addDays } from '../../js/core/dates.js';

const HEAD = 'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance';
// [product, date and time, text, amount, balance, state]
const file = rows => readTable(`${HEAD}\n${rows.map(([p, at, text, amount, balance = '', state = 'COMPLETED']) => `Fake,${p},${at},${at},${text},${amount},0.00,GBP,${state},${balance}`).join('\n')}\n`);
const read = rows => { const t = file(rows), map = guess(t.headers); return readRows(t, map).rows; };
const NOTHING = { txs: [], bills: [], words: [] };
// What the import would leave saved, the same way the app saves it.
const save = (plan, batch = 'b', before = []) => {
  const txs = structuredClone(before), id = line => `${batch}|${line}`;
  for (const { line, pairLine, product, ...r } of plan.add) { txs.push({ ...r, id: id(line), pair: pairLine ? id(pairLine) : r.pair, from: { date: r.date, amount: r.amount, text: r.text, batch, ...(product && { product }) } }); if (r.pair) Object.assign(txs.find(t => t.id === r.pair), { kind: 'transfer', pair: id(line), auto: true }); }
  for (const { id, ...p } of plan.mend) Object.assign(txs.find(t => t.id === id), p);
  return txs;
};
const MIX = [
  ['Current', '2030-03-04 09:00:00', 'Fake shop', '-20.00', '480.00'],
  ['Current', '2030-03-05 10:00:00', 'To fake pot', '-50.00', '430.00'],
  ['Savings', '2030-03-05 10:00:00', 'From fake card', '50.00', '150.00'],
  ['Savings', '2030-03-06 02:00:00', 'Fake interest', '0.12', '150.12'],
  ['Current', '2030-03-07 11:00:00', 'Fake pay', '100.00', '530.00'],
];

test('2.2 a Revolut file: money moved to savings is a transfer, not spending and income', () => {
  const rows = read(MIX), plan = planImport(rows, NOTHING, 'A'), txs = save(plan);
  assert.deepEqual([plan.add.length, spent(txs), income(txs)], [5, 2000, 10012]);
  const moved = txs.filter(t => t.kind === 'transfer'); assert.deepEqual(moved.map(t => t.amount).sort(), [-5000, 5000].sort()); assert.equal(moved[0].pair, moved[1].id); assert.equal(moved[1].pair, moved[0].id);
  assert.deepEqual(toSort(txs).map(t => t.text), ['Fake shop', 'Fake interest', 'Fake pay']); assert.equal(txs.find(t => t.text === 'From fake card').from.product, 'Savings');
});
test('2.2 the balance that’s saved is the current account’s, and a savings-only file never replaces it', () => {
  const rows = read(MIX); assert.equal(closing(rows), null); assert.deepEqual(closing(mainRows(rows, [], 'A')), { balance: 53000, date: '2030-03-07' });
  const only = read(MIX.filter(r => r[0] === 'Savings')), mine = [{ id: 'x', accountId: 'A', from: { date: '2030-03-01', amount: -1, text: 'x' } }];
  assert.equal(closing(mainRows(only, mine, 'A')), null); assert.deepEqual(closing(mainRows(only, [], 'A')), { balance: 15012, date: '2030-03-06' }); assert.deepEqual(closing(mainRows(only, mine, 'B')), { balance: 15012, date: '2030-03-06' });
});
test('2.2 the right line is picked when two are the same amount, and a name that isn’t clear is left to ask about', () => {
  const at = '2030-03-05 10:00:00', two = planImport(read([['Current', '2030-03-05 08:00:00', 'Fake friend', '-50.00'], ['Current', at, 'To fake pot', '-50.00'], ['Savings', at, 'From fake card', '50.00']]), NOTHING, 'A');
  assert.deepEqual(two.add.map(t => [t.text, t.kind]), [['Fake friend', 'spend'], ['To fake pot', 'transfer'], ['From fake card', 'transfer']]);
  const unclear = save(planImport(read([['Current', '2030-03-05 08:00:00', 'Fake friend', '-50.00'], ['Current', '2030-03-05 09:00:00', 'Fake other', '-50.00'], ['Savings', at, 'From fake card', '50.00']]), NOTHING, 'A'));
  assert.deepEqual(unclear.map(t => [t.kind, !!t.pair]), [['spend', false], ['spend', false], ['transfer', false]]); assert.equal(possiblePairs(unclear).length, 1); // Sort asks, within one account
});
test('2.2 a withdrawal from savings, a pocket, and a file with only one side', () => {
  const back = save(planImport(read([['Savings', '2030-03-05 10:00:00', 'To fake card', '-30.00'], ['Current', '2030-03-05 10:00:01', 'From fake pot', '30.00'], ['Pocket', '2030-03-08 10:00:00', 'Fake pocket', '5.00']]), NOTHING, 'A'));
  assert.deepEqual([spent(back), income(back)], [0, 0]); assert.equal(back[0].pair, back[1].id); assert.equal(back[2].pair, null);
});
test('2.2 savings and current lines from two files still meet, and importing again adds nothing', () => {
  const rows = read(MIX), first = save(planImport(rows.filter(r => !r.product), NOTHING, 'A'), 'one'); assert.equal(spent(first), 7000); // only one side: it can’t know yet
  const plan = planImport(rows, { ...NOTHING, txs: first }, 'A'), both = save(plan, 'two', first); assert.deepEqual([plan.already, plan.add.length, spent(both), income(both)], [3, 2, 2000, 10012]);
  const again = planImport(rows, { ...NOTHING, txs: both }, 'A'); assert.deepEqual([again.add.length, again.mend.length, again.already], [0, 0, 5]);
});
test('2.2 lines 0.10.0 already saved wrongly are put right by importing the file again, but never ones you sorted', () => {
  const rows = read(MIX), old = rows.map(r => ({ id: `o|${r.line}`, date: r.date, amount: r.amount, text: r.text, accountId: 'A', kind: r.amount < 0 ? 'spend' : 'income', categoryId: null, sorted: false, auto: false, pair: null, from: { date: r.date, amount: r.amount, text: r.text, batch: 'o' } }));
  assert.deepEqual([spent(old), income(old)], [7000, 15012]);
  const plan = planImport(rows, { ...NOTHING, txs: old }, 'A'), now = save(plan, 'n', old); assert.deepEqual([plan.add.length, plan.already, plan.mend.length], [0, 5, 2]); assert.deepEqual([spent(now), income(now)], [2000, 10012]); assert.equal(planImport(rows, { ...NOTHING, txs: now }, 'A').mend.length, 0);
  const mine = old.map(t => t.text === 'To fake pot' ? { ...t, categoryId: 'fun', sorted: true } : t), kept = save(planImport(rows, { ...NOTHING, txs: mine }, 'A'), 'n', mine); assert.equal(kept.find(t => t.text === 'To fake pot').kind, 'spend'); assert.equal(kept.find(t => t.text === 'From fake card').kind, 'transfer');
});
test('2.2 other banks: a product column that isn’t about savings changes nothing', () => {
  const t = readTable('Date,Product,Description,Amount,Balance\n04/03/2030,Fake gold card,Fake shop,-20.00,80.00\n05/03/2030,Fake gold card,Fake pay,30.00,110.00\n'), rows = readRows(t, guess(t.headers)).rows;
  assert.ok(rows.every(r => !r.product)); const txs = save(planImport(rows, NOTHING, 'A')); assert.deepEqual([spent(txs), income(txs)], [2000, 3000]); assert.deepEqual(closing(mainRows(rows, [], 'A')), { balance: 11000, date: '2030-03-05' });
});

test('2.3 a bill first due long ago: the late ones are counted first, then kept or skipped', () => {
  const bill = (start, every = 'month') => ({ id: 'b', name: 'Fake', amount: 1000, every, start, skipped: [], stopped: null }), today = '2030-06-20';
  assert.deepEqual(lateFrom(bill('2029-06-15'), [], today).length, 13); assert.deepEqual(lateFrom(bill('2030-06-20'), [], today), []); assert.deepEqual(lateFrom(bill('2029-06-15', 'once'), [], today), []);
  const next = (b, want) => { const n = fromNext(b, [], today); assert.deepEqual(unpaid([n], [], addDays(today, -1)).length, 0); assert.equal(nextDue(n, [], today), want); return n; };
  next(bill('2029-06-15'), '2030-07-15'); next(bill('2030-06-01', 'week'), '2030-06-22'); next(bill('2028-01-03', 'year'), '2031-01-03'); next(bill('1990-01-05', 'week'), '2030-06-21');
  const end = next(bill('2030-01-31'), '2030-06-30'); assert.equal(unpaid([end], [], '2030-07-31').at(-1).due, '2030-07-31'); // the 31st stays the 31st
});
test('2.4 lines sorted to a car that’s gone count again and go back to Sort', () => {
  const t = (id, carId, amount) => ({ id, date: '2030-03-05', amount, text: 'Fake garage', kind: 'car', carId, carPart: 'cost', categoryId: null, sorted: true, auto: false, pair: null, from: null }), txs = [t('a', 'gone', -30000), t('b', 'here', -100), t('c', 'gone', 500)], got = homeless(txs, [{ id: 'here' }]);
  assert.deepEqual([spent(got), income(got), toSort(got).map(x => x.id)], [30000, 500, ['a', 'c']]); assert.deepEqual(got[1], txs[1]); assert.equal(txs[0].kind, 'car');
});

test('2.6 the tick and Finish use one set of checks', () => {
  const x = { kind: 'top', weight: 40, reps: 8, left: 1, failure: false }, bad = (p, tick = false) => setProblem({ ...x, ...p }, tick);
  assert.equal(bad({}), null); assert.match(bad({ weight: 601 }), /looks wrong/); assert.equal(bad({ weight: 0 }), null); for (const reps of [null, 8.5, 201]) assert.match(bad({ reps }), /how many reps/); for (const left of [31, 1.5]) assert.match(bad({ left }), /reps left/); assert.match(bad({ weight: null }), /Add the weight/);
  assert.equal(bad({ left: null }), null); assert.match(bad({ left: null }, true), /reps left/); assert.equal(bad({ left: null, failure: true }, true), null); assert.equal(setProblem({ kind: 'ramp', weight: null, reps: null }), null);
  assert.deepEqual([{ weight: 1 }, { reps: 1 }, { left: 0 }, { left: 0, failure: true }, {}].map(started), [true, true, true, false, false]);
  const ex = { sets: [{ kind: 'top', count: 1, reps: [6, 8] }, { kind: 'backoff', count: 2, reps: [8, 10] }] }, extra = { n: 3, kind: 'backoff' }; assert.deepEqual(linesOf(ex, [extra]).map(l => l.n), [0, 1, 2, 3]); assert.deepEqual([0, 2].map(n => nameOfSet(ex, { n, kind: n ? 'backoff' : 'top' }, [])), ['Top', 'Back-off 2']); assert.equal(nameOfSet(ex, extra, [extra]), 'Back-off 3'); assert.equal(nameOfSet(ex, { n: 101, kind: 'find' }, []), 'Try 2');
});

// Today is a Sunday, so the newest week is this one: Monday 3 June. Earlier weeks go back 7 days at a time.
const today = '2030-06-09', monday = n => addDays('2030-06-03', -7 * n), data = raw => gather(Object.fromEntries(STORES.map(s => [s, raw[s] ?? []])));
const gym = (date, i) => ({ id: `${date}-${i}`, date, startedAt: `${date}T10:00:00Z`, endedAt: `${date}T11:00:00Z`, exercises: [], minimum: [] }), mind = (kind, date, minutes) => ({ id: `${kind}${date}`, kind, date, minutes, startedAt: `${date}T10:00:00Z` }), of = (id, d, n = 4) => trend(MEASURES.find(m => m.id === id), d, today, n);
test('2.22 gym, learning and deep work: an empty week is zero, but only after the first entry', () => {
  const four = data({ gymSessions: [0, 1, 2, 3].map(i => gym(addDays(monday(3), i), i)) }), g = of('gym', four); assert.deepEqual([g.now.n, g.now.weeks, g.now.text], [1, 4, '1 session']); assert.deepEqual(g.list.map(w => w.n), [4, 0, 0, 0]); assert.equal(g.list[1].text, '0 sessions'); assert.equal(g.before.n, null); // nothing before the first one, so no zeros there
  const late = of('gym', data({ gymSessions: [gym(monday(1), 1), gym(monday(0), 2)] })); assert.deepEqual([late.list.map(w => w.n), late.now.n], [[null, null, 1, 1], 1]);
  const learn = of('learning', data({ focusSessions: [mind('learning', monday(2), 60)] })); assert.deepEqual([learn.list.map(w => w.n), learn.now.n], [[null, 60, 0, 0], 20]);
  const deep = of('deep', data({ focusSessions: [mind('learning', monday(7), 60), mind('deep', monday(5), 90), mind('deep', monday(0), 90)] })); assert.deepEqual([deep.list.map(w => w.n), deep.now.n, deep.before.weeks, deep.before.n], [[0, 0, 0, 1], .25, 2, .5]);
  for (const id of ['gym', 'learning', 'deep']) assert.equal(of(id, data({})).now.n, null);
});
test('2.22 everything else still leaves empty weeks out, and a single week still says “No data”', () => {
  const d = data({ gymSessions: [gym(monday(3), 1)], urges: [{ id: 'u', date: monday(3), startedAt: `${monday(3)}T10:00:00Z`, result: 'passed' }] }); assert.deepEqual(of('urges', d).list.map(w => w.n), [100, null, null, null]); assert.equal(of('urges', d).now.n, 100);
  assert.equal(scoreboard(d, monday(0), today).find(r => r.m.id === 'gym').text, null);
});

test('6.1 softened tanween: the Quran verses have all 7 places the mushaf has one, as the app’s font draws it', () => {
  const count = (k, re) => TEXTS[k].ar.map(t => t.match(re)?.length ?? 0), open = k => count(k, /[\u08F0-\u08F2]/g), plain = k => count(k, /[\u064B-\u064D]/g);
  assert.deepEqual([open('kursi'), open('baqarah'), open('rabbana')], [[3], [1, 1], [2]]); assert.deepEqual([plain('kursi'), plain('baqarah'), plain('rabbana')], [[0], [1, 1], [0]]); // both counted in the King Fahd Complex text
  // Some copies write it as tanween and a small meem. This font draws that as a real meem, which is a different sound.
  for (const [k, t] of Object.entries(TEXTS)) if (t.from.startsWith('quran:')) assert.ok(!/[\u064B\u064C]\u06ED|\u064D\u06E2/.test(t.ar.join()), k);
});
