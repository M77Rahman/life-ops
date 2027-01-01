// Money sums. Every amount, name and date is made up. Amounts are whole pence.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../js/logic/money.js';

const L = '£', tx = (date, amount, o = {}) => ({ id: o.id ?? `${date}|${amount}|${o.categoryId ?? ''}`, date, amount, text: '', kind: amount < 0 ? 'spend' : 'income', categoryId: null, sorted: true, auto: false, from: null, pair: null, ...o });
const none = { accounts: [], pots: [], potBalances: [], investments: [], cars: [], carEntries: [], txs: [] };

test('typed amounts become whole pence, and anything unclear is refused', () => {
  for (const [s, p] of [['4', 400], ['4.5', 450], ['4.50', 450], ['.5', 50], ['0.07', 7], ['12,50', 1250], ['1,234.50', 123450], ['1,234', 123400], [`${L}8.15`, 815], [' 19.99 ', 1999], ['0', 0], ['4.', 400], ['1000000', 1e8]]) assert.equal(M.toPence(s), p, s);
  for (const s of ['', ' ', '.', L, 'abc', '-4', '4.505', '1.2.3', '1,23,4', '4e3', 'NaN', 'Infinity', null, undefined, '9999999999999']) assert.equal(M.toPence(s), null, String(s));
  for (let p = 0; p <= 20000; p++) assert.equal(M.toPence((p / 100).toFixed(2)), p); // every penny comes back as itself
  for (let p = 1; p <= 3000; p++) assert.equal(M.toPence(M.typed(p)), p);
});
test('amounts are written in full, with pence when there are any', () => {
  assert.deepEqual([M.pounds(123400), M.pounds(123405), M.exact(-50), M.exact(0), M.signed(250), M.signed(-250), M.pounds(-1)], [`${L}1,234`, `${L}1,234.05`, `−${L}0.50`, `${L}0.00`, `+${L}2.50`, `−${L}2.50`, `−${L}0.01`]);
});
test('adding pence never drifts, and a share is rounded to the nearest penny either way', () => {
  assert.equal(M.spent(Array.from({ length: 1000 }, () => tx('2030-01-01', -10))), 10000); assert.equal(M.spent([tx('2030-01-01', -10), tx('2030-01-01', -20)]), 30);
  assert.deepEqual([M.percentOf(1001, 50), M.percentOf(-1001, 50), M.percentOf(1000, 33.33), M.percentOf(1, 50), M.percentOf(99, 0), M.percentOf(12345, 100)], [501, -501, 333, 1, 0, 12345]);
});
test('money in against money out: refunds, transfers, car money and deleted lines', () => {
  const t = [tx('2030-02-01', -5000, { categoryId: 'fun' }), tx('2030-02-02', 1500, { kind: 'spend', categoryId: 'fun' }), tx('2030-02-03', 90000), tx('2030-02-04', -30000, { kind: 'transfer' }), tx('2030-02-04', 30000, { kind: 'transfer' }), tx('2030-02-05', -7000, { kind: 'car', carId: 'c', carPart: 'cost' }), tx('2030-02-06', -900, { kind: 'ignored' }), tx('2030-03-01', -100)], m = M.inMonth(t, '2030-02');
  assert.equal(M.spent(m), 3500); assert.equal(M.income(m), 90000); assert.deepEqual([...M.byCategory(m, M.CATEGORIES)], [['fun', 3500]]); assert.equal(Object.is(M.spent([]), 0), true);
  assert.deepEqual([...M.byCategory([tx('2030-02-01', -5, { categoryId: 'removed' }), tx('2030-02-01', -6)], M.CATEGORIES)], [[null, 11]]);
});
test('a month is its own days, at both ends, in a leap year and when the clocks change', () => {
  const t = ['2028-01-31', '2028-02-01', '2028-02-29', '2028-03-01', '2028-03-26', '2028-03-31', '2028-04-01', '2028-10-29', '2028-10-31', '2028-11-01'].map(d => tx(d, -100));
  assert.deepEqual(['2028-02', '2028-03', '2028-10', '2028-11', '2028-12'].map(m => M.spent(M.inMonth(t, m))), [200, 300, 200, 100, 0]);
});
test('the same shop is recognised without its numbers, and money in is kept apart from money out', () => {
  assert.equal(M.shop('EXAMPLE SHOP 1234 CD 5678'), M.shop('Example  Shop 9 CD')); assert.equal(M.shop('12345'), '12345');
  assert.notEqual(M.sameKey(tx('2030-01-01', -5, { text: 'Example' })), M.sameKey(tx('2030-01-01', 5, { text: 'Example' })));
});
test('transfer words need 3 letters, so one letter can’t hide your spending', () => {
  assert.equal(M.isOwn('PAYMENT TO EXAMPLE  ME', ['example me']), true);
  for (const w of ['e', 'pa', ' ', '']) assert.equal(M.isOwn('PAYMENT TO EXAMPLE', [w]), false, w);
});
test('categories: yours are saved over the start ones, by id', () => {
  const c = M.categoriesFrom([{ id: 'fun', name: 'Fake games', order: 6 }, { id: 'other', gone: true }, { id: 'n', name: 'Fake new', order: 50 }]);
  assert.equal(c.find(x => x.id === 'fun').name, 'Fake games'); assert.equal(c.find(x => x.id === 'other').gone, true); assert.equal(c.at(-1).id, 'n'); assert.equal(c.length, M.CATEGORIES.length + 1);
});
test('a budget lasts until it’s changed, and changing it never rewrites earlier months', () => {
  const b = [{ month: '2030-03', categoryId: 'fun', amount: 9000 }, { month: '2030-01', categoryId: 'fun', amount: 5000 }, { month: '2030-02', categoryId: 'home', amount: 100 }, { month: '2030-04', categoryId: 'home', amount: 0 }];
  assert.deepEqual(['2029-12', '2030-01', '2030-02', '2030-03', '2030-04', '2031-01'].map(m => Object.fromEntries(M.budgetsFor(b, m))), [{}, { fun: 5000 }, { fun: 5000, home: 100 }, { fun: 9000, home: 100 }, { fun: 9000 }, { fun: 9000 }]);
});

// ---- bills ----
const bill = (o = {}) => ({ id: 'b', name: 'Fake bill', amount: 1000, every: 'month', start: '2030-01-31', skipped: [], stopped: null, categoryId: 'home', ...o });
test('bills on the 31st use the last day of short months, then go back to the 31st', () => {
  assert.deepEqual(M.dueDates(bill(), '2030-05-31'), ['2030-01-31', '2030-02-28', '2030-03-31', '2030-04-30', '2030-05-31']); assert.equal(M.dueDates(bill({ start: '2027-12-31' }), '2028-02-29').at(-1), '2028-02-29');
  assert.deepEqual(M.dueDates(bill({ every: 'year', start: '2028-02-29' }), '2032-03-01'), ['2028-02-29', '2029-02-28', '2030-02-28', '2031-02-28', '2032-02-29']);
  assert.deepEqual(M.dueDates(bill({ every: 'week', start: '2030-03-25' }), '2030-04-08'), ['2030-03-25', '2030-04-01', '2030-04-08']); // over the clock change
  assert.deepEqual(M.dueDates(bill({ every: 'once' }), '2031-01-01'), ['2030-01-31']); assert.deepEqual(M.dueDates(bill({ skipped: ['2030-02-28'] }), '2030-03-31'), ['2030-01-31', '2030-03-31']);
});
test('the warning starts 3 days before, stays while it’s late, and stops once paid', () => {
  const b = [bill({ start: '2030-03-02' })], due = (day, txs = []) => M.billsDue(b, txs, day).map(u => M.dueText(u.due, day));
  assert.deepEqual(['2030-02-26', '2030-02-27', '2030-03-01', '2030-03-02', '2030-03-03', '2030-03-06'].map(d => due(d)), [[], ['Due in 3 days'], ['Due tomorrow'], ['Due today'], ['1 day late'], ['4 days late']]);
  assert.equal(due('2030-04-01').length, 2); // a missed one doesn't disappear when the next comes
  const paid = tx('2030-03-01', -1000, { billId: 'b', billDue: '2030-03-02' }); assert.deepEqual(due('2030-03-03', [paid]), []); assert.equal(due('2030-03-03', [{ ...paid, kind: 'ignored' }]).length, 1); assert.equal(M.nextDue(b[0], [paid], '2030-03-03'), '2030-04-02');
});
test('left to spend: paying a bill moves it from unpaid to spent, never both', () => {
  const d = { txs: [tx('2030-04-03', -2000)], budgets: [{ month: '2030-01', categoryId: 'home', amount: 30000 }], bills: [bill({ start: '2030-04-20', amount: 5000 }), bill({ id: 'n', start: '2030-05-02', amount: 999 })] }, before = M.leftToSpend(d, '2030-04-10');
  assert.deepEqual(before, { budget: 30000, spent: 2000, bills: 5000, left: 23000, days: 21 });
  const after = M.leftToSpend({ ...d, txs: [...d.txs, tx('2030-04-19', -5000, { billId: 'b', billDue: '2030-04-20' })] }, '2030-04-19'); assert.deepEqual([after.spent, after.bills, after.left], [7000, 0, 23000]);
  assert.equal(M.leftToSpend({ ...d, budgets: [] }, '2030-04-10').left, null); assert.equal(M.leftToSpend(d, '2030-04-30').days, 1);
});

// ---- cars, totals, target ----
const car = { id: 'c', name: 'Fake car', boughtOn: '2030-01-01', price: 100000, soldOn: null, sale: null, partners: [{ id: 'p', name: 'Fake Friend', paidIn: 40000, percent: 50 }] };
test('a car: costs from both places, days, and the other person’s money kept apart', () => {
  const e = [{ carId: 'c', date: '2030-01-05', kind: 'cost', amount: 5001 }, { carId: 'x', kind: 'cost', amount: 9 }], t = [tx('2030-01-06', -2000, { kind: 'car', carId: 'c', carPart: 'cost' }), tx('2030-01-01', -100000, { kind: 'car', carId: 'c', carPart: 'price' }), tx('2030-01-09', 500, { kind: 'car', carId: 'c', carPart: 'cost' })], s = M.carSums(car, e, t, '2030-02-01');
  assert.deepEqual([s.costs, s.spent, s.days, s.profit, s.owed, s.mine], [6501, 106501, 31, null, 0, 60000]);
  const sold = M.carSums({ ...car, soldOn: '2030-01-31', sale: 120000 }, [...e, { carId: 'c', date: '2030-02-01', kind: 'paid', partnerId: 'p', amount: 40000 }], t, '2030-09-01'); assert.deepEqual([sold.profit, sold.days, sold.partners[0].share, sold.owed, sold.mine], [13499, 30, 6750, 6750, 0]);
  const loss = M.carSums({ ...car, soldOn: '2030-01-31', sale: 80000 }, [], [], '2030-09-01'); assert.deepEqual([loss.profit, loss.partners[0].share, loss.owed], [-20000, -10000, 30000]);
});
test('totals: cars at what you paid, debts and shares taken off, nothing counted twice', () => {
  const d = { ...none, accounts: [{ balance: 1000 }, { balance: null }, { balance: -300 }], pots: [{ id: 's', kind: 'savings' }, { id: 'i', kind: 'investment' }, { id: 'a', kind: 'asset' }, { id: 'o', kind: 'debt' }, { id: 'new', kind: 'savings' }], potBalances: [{ potId: 's', date: '2030-02-01', amount: 5000 }, { potId: 's', date: '2030-01-01', amount: 1 }, { potId: 'a', date: '2030-01-01', amount: 700 }, { potId: 'o', date: '2030-01-01', amount: 400 }], investments: [{ potId: 'i', date: '2030-01-31', value: 3000, paidIn: 2500 }], cars: [car] }, t = M.totals(d, '2030-02-01');
  assert.deepEqual(t, { accounts: 700, savings: 5000, investments: 3000, assets: 700, cars: 60000, debts: 400, owed: 0, saved: 68700, net: 69000 }); assert.equal(M.totals(none, '2030-01-01').net, 0);
});
test('monthly pace: rounded up so it’s always enough, and this month counts', () => {
  const t = { floor: 100000, stretch: 200000, by: '2030-12-31' }; assert.deepEqual(M.pace(0, t, '2030-10-15'), { left: 3, floor: 33334, stretch: 66667 }); assert.deepEqual(M.pace(150000, t, '2030-12-31'), { left: 1, floor: 0, stretch: 50000 });
  assert.deepEqual(M.pace(0, t, '2031-01-01'), { left: 0, floor: null, stretch: null }); assert.equal(M.pace(0, { ...t, stretch: null }, '2030-01-01').stretch, null);
});
test('net worth is asked for at the end of the month, or the last one in the first 14 days', () => {
  const s = m => [{ month: m }]; assert.deepEqual(['2030-03-14', '2030-03-15', '2030-03-28', '2030-03-29', '2030-03-31', '2030-04-01', '2030-04-14', '2030-04-15'].map(d => M.snapshotDue(s('2030-02'), d)), [null, null, null, '2030-03', '2030-03', '2030-03', '2030-03', null]);
  assert.deepEqual(['2031-01-14', '2031-01-15'].map(d => M.snapshotDue([], d)), ['2030-12', '2031-01']); assert.equal(M.snapshotDue(s('2030-03'), '2030-03-31'), null);
  assert.deepEqual(['2030-12-31', '2031-01-01', '2031-01-14', '2031-01-15'].map(M.snapshotMonth), ['2030-12', '2030-12', '2030-12', '2031-01']);
});
test('zakat: 2.5% to the nearest penny at or above the nisab, nothing under it', () => {
  assert.deepEqual([M.zakatOn(100000, 50000), M.zakatOn(50000, 50000), M.zakatOn(49999, 50000), M.zakatOn(100020, 1), M.zakatOn(100019, 1), M.zakatOn(100000, null), M.zakatOn(-5, 1)], [2500, 1250, 0, 2501, 2500, 0, 0]);
});
test('the Sunday review: due on Sunday and until Wednesday, for Monday to Sunday, once', () => {
  const t = [tx('2030-07-24', -700)]; assert.deepEqual(['2030-07-27', '2030-07-28', '2030-07-29', '2030-07-31', '2030-08-01', '2030-08-04'].map(d => M.reviewDue([], t, d)), [null, '2030-07-22', '2030-07-22', '2030-07-22', null, null]); assert.equal(M.reviewDue([{ id: '2030-07-22|money' }], t, '2030-07-28'), null); assert.equal(M.reviewDue([], [], '2030-07-28'), null);
  const w = M.week([...t, tx('2030-07-28', -300), tx('2030-07-21', -400), tx('2030-07-10', -800), tx('2030-07-25', 50, { kind: 'spend' })], '2030-07-22'); assert.deepEqual([w.spent, w.last, w.usual, w.biggest.map(x => x.amount)], [950, 400, 600, [-700, -300]]); assert.equal(M.week(t, '2030-07-22').last, null);
});
test('Today gets counts only, never a name or an amount', () => {
  assert.deepEqual(M.moneyDue({ bills: [bill({ start: '2030-07-29' })], txs: [], reviews: [], snaps: [], hasMoney: false }, '2030-07-28'), { bills: 1, review: null, month: null });
});
