// Bank files. The column names are guesses at common layouts and every line is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, readTable, ukDate, bankPence, guess, mapProblem, readRows, closing, planImport } from '../../js/logic/csv.js';

const ONE = 'Type,Product,Started Date,Completed Date,Description,Amount,Fee,Currency,State,Balance', TWO = 'Transaction Date,Transaction Type,Description,Debit Amount,Credit Amount,Balance';
const read = text => { const t = readTable(text), map = guess(t.headers); return { t, map, ...readRows(t, map) }; };
const one = (...l) => read([ONE, ...l].join('\n')), two = (...l) => read([TWO, ...l].join('\r\n'));
const r1 = (date, text, amount, o = {}) => `CARD,Current,${date} 10:00:00,${date} 11:00:00,${text},${amount},${o.fee ?? '0.00'},${o.cur ?? 'GBP'},${o.state ?? 'COMPLETED'},${o.bal ?? ''}`;
const saved = (plan, batch = 'b') => [...plan.add.map(({ line, ...r }) => ({ ...r, id: `${batch}|${line}`, from: { date: r.date, amount: r.amount, text: r.text, batch } })), ...plan.match.map(({ row, tx }) => ({ ...tx, accountId: 'A', from: { date: row.date, amount: row.amount, text: row.text, batch } }))];
const plan = (rows, txs = [], o = {}) => planImport(rows, { txs, bills: o.bills ?? [], words: o.words ?? [] }, o.account ?? 'A', o.apart);
const row = (line, date, amount, text) => ({ line, date, amount, text, balance: null });
const hand = (id, date, amount, o = {}) => ({ id, date, amount, text: '', kind: 'spend', categoryId: 'fun', accountId: null, sorted: true, auto: false, from: null, pair: null, ...o });

test('UK dates: the day comes first, and an American date is refused rather than swapped', () => {
  for (const [s, d] of [['05/04/2030', '2030-04-05'], ['5/4/30', '2030-04-05'], ['31-12-2030', '2030-12-31'], ['2030-04-05', '2030-04-05'], ['2030-04-05 23:59:59', '2030-04-05'], ['2030-04-05T00:10:00Z', '2030-04-05'], ['05/04/2030 00:30', '2030-04-05'], ['5 Apr 2030', '2030-04-05'], ['05-Apr-30', '2030-04-05'], ['Fri 5th April 2030', '2030-04-05'], ['29/02/2028', '2028-02-29']]) assert.equal(ukDate(s), d, s);
  for (const s of ['04/25/2030', '29/02/2030', '31/04/2030', '00/01/2030', '', 'Example', '12.50', '5 Foo 2030', '1/2', null]) assert.equal(ukDate(s), null, String(s));
});
test('bank amounts: every way of writing money out, and the nearest penny', () => {
  for (const [s, p] of [['-4.50', -450], ['−4.50', -450], ['(4.50)', -450], ['4.50-', -450], ['4.50 DR', -450], ['4.50 CR', 450], ['+4.50', 450], ['1,234.5', 123450], [`-${'£'}3.07`, -307], ['12', 1200], ['0.00', 0], ['-0.00', 0]]) assert.equal(bankPence(s), p, s);
  for (const [s, p] of [['1.005', 101], ['1.004', 100], ['-1.005', -101], ['0.615', 62], ['8.165', 817], ['1.9999', 200], ['2.675', 268]]) assert.equal(bankPence(s), p, s); // these go wrong as decimal numbers
  for (const s of ['', '-', 'abc', '1.2.3', '--4', null]) assert.equal(bankPence(s), null, String(s));
});
test('the file itself: quotes, commas, line breaks, other separators and lines above the names', () => {
  assert.deepEqual(parseCsv('\uFEFFa,b\r\n"x, y","say ""hi""\nthere"\n'), [['a', 'b'], ['x, y', 'say "hi"\nthere']]); assert.deepEqual(parseCsv('a;b;c\n1;2,50;3'), [['a', 'b', 'c'], ['1', '2,50', '3']]);
  const t = readTable(`Example statement\n\n${TWO}\n01/02/2030,DEB,Fake,1.00,,5.00\n\n`); assert.equal(t.headers[0], 'Transaction Date'); assert.deepEqual(t.rows.map(r => r.line), [4]);
  const bare = readTable('01/02/2030,Fake,-1.00\n02/02/2030,Fake,-2.00'); assert.deepEqual([bare.headers, bare.rows.length, bare.sign], [['Column 1', 'Column 2', 'Column 3'], 2, '3 columns']); // no names: no row's contents in what's remembered
});
test('files that aren’t a statement say why, and never half-load', () => {
  for (const [s, re] of [['', /empty/], ['  \n', /empty/], ['PK\u0003\u0004', /isn’t a CSV/], ['%PDF-1.4', /isn’t a CSV/], ['<html><body>', /isn’t a CSV/], ['a\0b', /isn’t a CSV/], ['just one line', /doesn’t look like/], [ONE, /no transactions/], [`${ONE}\n"broken`, /cut short/]]) assert.throws(() => readTable(s), re, s);
});
test('columns are guessed for one amount column and for two, and a clash is caught', () => {
  const a = one(r1('2030-02-01', 'Fake', '-1.00')).map, b = two('01/02/2030,DEB,Fake,1.00,,5.00').map;
  assert.deepEqual([a.style, a.date, a.text, a.amount, a.fee, a.currency, a.state, a.balance], ['one', 2, 4, 5, 6, 7, 8, 9]); assert.deepEqual([b.style, b.date, b.text, b.out, b.in, b.balance], ['two', 0, 2, 3, 4, 5]);
  assert.equal(mapProblem(a), null); assert.match(mapProblem({ ...a, date: null }), /Choose the columns/); assert.match(mapProblem({ ...b, in: 3 }), /same column/); assert.match(mapProblem(guess(['Fake', 'Other', 'Third'])), /Choose/);
});
test('money out and money in: two columns, one column, and banks that leave out the minus', () => {
  assert.deepEqual(two('01/02/2030,DEB,Out,12.34,,1.00', '02/02/2030,CR,In,,50.00,1.00', '03/02/2030,DEB,Zeros,2.00,0.00,1.00', '04/02/2030,DEB,Signed,-3.00,,1.00').rows.map(r => r.amount), [-1234, 5000, -200, -300]);
  const t = readTable('Date,Description,Amount\n01/02/2030,Out,12.34\n02/02/2030,In,-50.00'), map = guess(t.headers); assert.deepEqual([readRows(t, map).rows.map(r => r.amount), readRows(t, { ...map, flip: true }).rows.map(r => r.amount)], [[1234, -5000], [-1234, 5000]]);
});
test('pending, failed, foreign and empty lines are left out and counted, a fee is taken off, and bad lines are named', () => {
  const r = one(r1('2030-02-01', 'Fake', '-10.00', { fee: '0.35' }), r1('2030-02-01', 'P', '-1', { state: 'PENDING' }), r1('2030-02-01', 'R', '-1', { state: 'REVERTED' }), r1('2030-02-01', 'E', '-1', { cur: 'EUR' }), r1('2030-02-01', 'Z', '0.00'), r1('04/25/2030', 'US', '-1'), r1('2030-02-01', 'Bad', 'abc'), r1('2030-02-02', 'In', '10.00', { fee: '1.00' }));
  assert.deepEqual(r.rows.map(x => x.amount), [-1035, 900]); assert.deepEqual(r.left, { pending: 1, failed: 1, currency: 1, zero: 1 }); assert.deepEqual(r.problems.map(p => p.line), [7, 8]); assert.match(r.problems[0].why, /UK date/);
});
test('the closing balance, whichever way round the file is, and none when it doesn’t add up', () => {
  const up = [{ ...row(2, '2030-02-01', -100, 'a'), balance: 900 }, { ...row(3, '2030-02-02', 50, 'b'), balance: 950 }, { ...row(4, '2030-02-02', -10, 'c'), balance: 940 }]; assert.deepEqual(closing(up), { balance: 940, date: '2030-02-02' }); assert.deepEqual(closing([...up].reverse()), { balance: 940, date: '2030-02-02' });
  assert.equal(closing([up[0], { ...up[1], balance: 1 }]), null); assert.equal(closing([up[0], { ...up[1], balance: null }]), null); assert.equal(closing([]), null); assert.deepEqual(closing([up[0]]), { balance: 900, date: '2030-02-01' });
});

test('duplicates: the same file, an overlapping one, and two real lines that look the same', () => {
  const a = one(r1('2030-02-01', 'Fake shop', '-3.00'), r1('2030-02-01', 'Fake shop', '-3.00'), r1('2030-02-02', 'Fake cafe', '-2.00')).rows, first = plan(a); assert.equal(first.add.length, 3); // two coffees on one day are two coffees
  const txs = saved(first), again = plan(a, txs); assert.deepEqual([again.add.length, again.already], [0, 3]);
  const over = plan(one(r1('2030-02-01', 'FAKE  SHOP', '-3.00'), r1('2030-02-01', 'Fake shop', '-3.00'), r1('2030-02-01', 'Fake shop', '-3.00'), r1('2030-02-02', 'Fake cafe', '-2.00'), r1('2030-02-03', 'Fake new', '-1.00')).rows, txs); assert.deepEqual([over.add.map(r => r.text), over.already], [['Fake shop', 'Fake new'], 3]);
  const shorter = plan(a.slice(2), txs); assert.deepEqual([shorter.add.length, shorter.already], [0, 1]);
});
test('duplicates: lines you renamed, moved or deleted still don’t come back', () => {
  const a = one(r1('2030-02-01', 'Fake shop', '-3.00'), r1('2030-02-02', 'Fake cafe', '-2.00')).rows, [x, y] = saved(plan(a)); assert.equal(plan(a, [{ ...x, text: 'Mine', date: '2030-02-05', kind: 'transfer', sorted: true }, { ...y, kind: 'ignored' }]).add.length, 0);
  const other = plan(a, [x, y], { account: 'B' }); assert.deepEqual([other.already, other.other], [0, 2]); // the wrong account is noticed
});
test('a spend added by hand is matched once, up to 5 days before the bank shows it', () => {
  const rows = [row(2, '2030-02-10', -450, 'Fake cafe')]; for (const [d, n] of [['2030-02-04', 0], ['2030-02-05', 1], ['2030-02-10', 1], ['2030-02-11', 1], ['2030-02-12', 0]]) assert.equal(plan(rows, [hand('h', d, -450)]).match.length, n, d);
  const both = plan([...rows, row(3, '2030-02-10', -450, 'Fake cafe')], [hand('h', '2030-02-09', -450)]); assert.deepEqual([both.match.length, both.add.length], [1, 1]); assert.equal(plan(rows, [hand('h', '2030-02-09', -451)]).match.length, 0); assert.equal(plan(rows, [hand('h', '2030-02-09', 450)]).match.length, 0);
  const nearer = plan(rows, [hand('far', '2030-02-06', -450), hand('near', '2030-02-09', -450)]); assert.equal(nearer.match[0].tx.id, 'near'); assert.equal(plan(rows, [hand('h', '2030-02-09', -450)], { apart: new Set([2]) }).add.length, 1);
  assert.equal(plan(rows, saved(plan(rows, [hand('h', '2030-02-09', -450)]))).already, 1); // and the next import knows it
});
test('transfers between your own accounts are found, and never spending or income', () => {
  const out = saved(plan([row(2, '2030-02-10', -20000, 'To fake card')], [], { account: 'A' })), p = plan([row(2, '2030-02-12', 20000, 'Top up')], out, { account: 'B' }); assert.deepEqual([p.add[0].kind, p.add[0].pair, p.add[0].auto], ['transfer', 'b|2', true]);
  assert.equal(plan([row(2, '2030-02-14', 20000, 'Top up')], out, { account: 'B' }).add[0].kind, 'income'); assert.equal(plan([row(2, '2030-02-12', 20000, 'Top up')], out, { account: 'A' }).add[0].kind, 'income');
  assert.equal(plan([row(2, '2030-02-12', 20000, 'Top up')], [{ ...out[0], sorted: true, categoryId: 'fun' }], { account: 'B' }).add[0].kind, 'income'); // you said it was spending
  const w = plan([row(2, '2030-02-10', -5000, 'FAKE INVEST CO'), row(3, '2030-02-11', 700, 'Example Me')], [], { words: ['fake invest', 'example me'] }); assert.deepEqual(w.add.map(r => r.kind), ['transfer', 'transfer']);
});
test('a shop you’ve sorted is sorted next time, by the latest choice, and a refund isn’t a spend', () => {
  const was = (date, o) => ({ ...hand(`x${date}`, date, -500, o), text: 'FAKE SHOP 12', from: { date, amount: -500, text: 'FAKE SHOP 12', batch: 'z' }, accountId: 'A' }), txs = [was('2030-01-01', { categoryId: 'fun' }), was('2030-01-09', { categoryId: 'groceries' }), { ...was('2030-01-20', { categoryId: 'health' }), sorted: false, auto: true }];
  const p = plan([row(2, '2030-02-10', -900, 'Fake Shop 77'), row(3, '2030-02-11', 900, 'Fake Shop 77')], txs); assert.deepEqual(p.add.map(r => [r.kind, r.categoryId, r.auto]), [['spend', 'groceries', true], ['income', null, false]]);
});
test('a bill you’ve paid before is ticked off by the next bank line, once', () => {
  const bills = [{ id: 'b', name: 'Fake', amount: 1000, every: 'month', start: '2030-01-15', skipped: [] }], was = { ...hand('x', '2030-01-15', -1000, { billId: 'b', billDue: '2030-01-15', categoryId: 'home', accountId: 'A' }), from: { date: '2030-01-15', amount: -1000, text: 'FAKE POWER', batch: 'z' }, text: 'FAKE POWER' };
  const p = plan([row(2, '2030-02-17', -1040, 'FAKE POWER'), row(3, '2030-02-18', -1040, 'FAKE POWER')], [was], { bills }); assert.deepEqual(p.add.map(r => r.billDue ?? null), ['2030-02-15', null]);
});
test('a big file is worked out quickly', () => {
  const rows = Array.from({ length: 4000 }, (_, i) => row(i + 2, `2030-0${1 + i % 9}-1${i % 10}`, -(100 + i), `Fake ${i % 50}`)), txs = saved(plan(rows)), t = performance.now(); assert.equal(plan(rows, txs).already, 4000); assert.ok(performance.now() - t < 3000);
});
