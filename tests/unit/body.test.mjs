// Weight averages, calories and reviews, waist, cardio, food, stretch. Every figure here is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../js/core/dates.js';
import { average, trend, latest, age, maintenance, protein, energy, review, OPTIONS, waist, cardioWeek, readTime, clockTime, fastest, FOOD, foodFor, STRETCHES, STRETCH, stretchAt, stretchGone, stretchDays, streak, one } from '../../js/logic/body.js';

const D = '2030-05-06', at = n => addDays(D, n), w = (n, value) => ({ id: `${at(n)}|weight`, date: at(n), kind: 'weight', value });
// A weight every morning, falling by `rate` kilos a week from 100.
const fall = (from, to, rate, skip = []) => Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(n => !skip.includes(n)).map(n => w(n, 100 - rate * n / 7));
const fast = (a, b) => ({ id: 'r', kind: 'ramadan', start: at(a), end: at(b) }), start = { id: D, date: D, kind: 'start', target: 2600 };

test('the 7-day average uses the days you weighed, and nothing else', () => {
  const rows = [w(-7, 200), w(-6, 100), w(-3, 102), w(0, 101), { ...w(0, 90), kind: 'waist' }, w(1, 300)];
  assert.deepEqual(average(rows, 'weight', D), { n: 3, value: 101 }); assert.deepEqual(average([], 'weight', D), { n: 0, value: null }); assert.equal(latest(rows, 'weight').value, 300); assert.equal(one(101.25), '101.3');
  assert.deepEqual(trend([w(0, 100), w(1, 102), w(9, 90)]).map(t => t.average), [100, 101, 90]);
  assert.equal(average(['2030-03-27', '2030-03-31', '2030-04-02'].map(date => ({ date, kind: 'weight', value: 100 })), 'weight', '2030-04-02').n, 3); // over a clock change
});

test('age turns over on the birthday, also for 29 February', () => {
  assert.deepEqual([age('2000-05-06', '2030-05-05'), age('2000-05-06', '2030-05-06'), age('2000-02-29', '2030-02-28'), age('2000-02-29', '2030-03-01')], [29, 30, 29, 30]);
});

test('maintenance, cut, protein and Ramadan follow the formula', () => {
  assert.equal(maintenance({ kg: 100, cm: 200, age: 40 }), (1000 + 1250 - 200 + 5) * 1.55); assert.equal(protein(100), 210);
  const e = o => energy({ rows: [w(0, 100)], reviews: [], seasons: [], born: '1990-01-01', cm: 200, day: D, ...o }), base = e(); // 3185.25
  assert.deepEqual([base.maintenance, base.cut, base.protein, base.target, base.cutting, base.review], [3190, 2690, 210, 3190, false, null]);
  assert.deepEqual([e({ reviews: [start] }).target, e({ reviews: [start], seasons: [fast(-3, 5)] }).target, e({ reviews: [start, { ...start, date: at(0), kind: 'stop' }] }).target], [2600, 3190, 3190]); // Ramadan eats at maintenance, then the cut comes back
  assert.deepEqual(e({ rows: [], born: null, cm: null }).missing, ['date of birth', 'height', 'weight']); assert.equal(e({ rows: [], born: null }).target, null);
  assert.equal(e({ rows: [w(-30, 100)] }).kg, 100); assert.equal(e({ rows: [w(-30, 100)] }).averaged, false); // falls back to the last one
  assert.equal(e({ reviews: [start], rows: [w(0, 100), w(-1, 90)] }).target, 2600); // one odd morning never moves the target
});

test('the review: due after 2 weeks, and what each result means', () => {
  const r = (rate, day = 14, o = {}) => review(fall(-6, day, rate), start, o.seasons ?? [], at(day));
  assert.deepEqual([r(.5, 13).state, r(.5, 13).due, r(.5).state], ['waiting', at(14), 'due']); assert.deepEqual([r(.5).rate, r(.5).advice], [.5, 'keep']);
  assert.deepEqual([.29, .3, .8, .81, 0, -.4].map(x => [r(x).rate, r(x).advice]), [[.29, 'less'], [.3, 'keep'], [.8, 'keep'], [.81, 'more'], [0, 'less'], [-.4, 'less']]); // exactly 0.3 or 0.8 is fine; gaining asks for less
  assert.deepEqual(OPTIONS, { less: [-150, -200], more: [200], keep: [] });
});

test('a late review divides by the weeks that really passed', () => {
  const r = review(fall(-6, 35, .5), start, [], at(35)); assert.deepEqual([r.rate, r.advice, r.due], [.5, 'keep', at(14)]);
});

test('a review needs at least 4 weights at each end', () => {
  const rows = fall(-6, 14, .5), last = rows.filter(r => r.date <= at(7) || r.date > at(11)); assert.deepEqual([review(last, start, [], at(14)).state, review(last, start, [], at(14)).have], ['short', 3]);
  assert.equal(review(rows.filter(r => r.date !== at(9) && r.date !== at(11) && r.date !== at(12)), start, [], at(14)).state, 'due'); // 4 of 7 is enough
  const late = review(fall(0, 14, .7), start, [], at(14)); assert.deepEqual([late.state, late.rate], ['due', .7]); // not weighed before starting: the first week is the "before"
  assert.equal(review(fall(0, 14, .7, [0, 1, 2, 3]), start, [], at(14)).state, 'short');
});

test('Ramadan pauses the review, and 2 new weeks start after it', () => {
  const s = [fast(7, 35)], rows = fall(-6, 60, .5), r = d => review(rows, start, s, at(d)); assert.equal(r(6).state, 'waiting'); assert.equal(r(7).state, 'paused'); assert.equal(r(35).state, 'paused');
  assert.deepEqual([r(36).state, r(36).due, r(49).state, r(50).state, r(50).from, r(50).rate], ['waiting', at(50), 'waiting', 'due', at(36), .5]);
  assert.equal(review(rows, { ...start, date: at(50) }, s, at(63)).state, 'waiting'); assert.equal(review(rows, { ...start, date: at(50) }, s, at(63)).due, at(64)); // one already done since
});

test('waist every 4 weeks', () => {
  const m = n => ({ date: at(n), kind: 'waist', value: 100 }); assert.deepEqual([waist([], D).isDue, waist([m(0)], at(27)).isDue, waist([m(0)], at(28)).isDue, waist([m(0)], D).due], [true, false, true, at(28)]); assert.equal(waist([m(-28), m(0)], D).before.date, at(-28));
});

test('cardio: two of 25 minutes a week, or one easy walk in Ramadan', () => {
  const c = (n, kind, minutes) => ({ date: at(n), kind, minutes }), rows = [c(0, 'run', 25), c(1, 'bike', 24), c(2, 'walk', 10), c(-1, 'run', 60), c(6, 'incline', 30)];
  assert.deepEqual([cardioWeek(rows, at(5), false), cardioWeek(rows, at(6), false), cardioWeek(rows, at(6), true)], [{ done: 1, target: 2 }, { done: 2, target: 2 }, { done: 1, target: 1 }]);
});

test('5 km times', () => {
  assert.deepEqual(['30:05', ' 9:59', '10:00', '99:59', '30:60', '30', ''].map(readTime), [1805, null, 600, 5999, null, null, null]); assert.equal(clockTime(1805), '30:05');
  assert.equal(fastest([{ date: D, kind: '5k', value: 1900 }, { date: at(9), kind: '5k', value: 1800 }]).value, 1800); assert.equal(fastest([]), null);
});

test('food: 8 ticks, with vitamin D from October to March', () => {
  const n = d => foodFor(FOOD, d).length; assert.equal(FOOD.filter(f => f.id.startsWith('meal')).length, 4); assert.deepEqual(['2030-09-30', '2030-10-01', '2030-12-31', '2031-01-01', '2031-03-31', '2031-04-01'].map(n), [7, 8, 8, 8, 8, 7]);
});

test('the stretch: 7 in 10 minutes, swapping sides halfway', () => {
  const s = at => stretchAt(at * 1000), each = STRETCH / 7000; assert.equal(STRETCHES.length, 7);
  assert.deepEqual([s(0).name, s(0).side, s(each * .6).side, s(each + 1).name, s(each + 1).side, s(each * 6.5).name, s(each * 6.5).next], ['Couch stretch', 'First side', 'Other side', 'Deep squat', null, 'Child’s pose', null]);
  assert.deepEqual([s(599).done, s(600).done, s(9999).done], [false, true, true]); assert.equal(s(0).total, STRETCH);
  const at = '2030-06-03T20:00:00Z', now = Date.parse(at) + 90000; assert.deepEqual([stretchGone({ startedAt: at }, now), stretchGone({ startedAt: at, gone: 60000 }, now), stretchGone({ startedAt: null, gone: 60000 }, now)], [90000, 150000, 60000]); // paused, it stays put
});

test('the stretch has its own streak', () => {
  assert.deepEqual([...stretchDays([{ date: D, item: 'stretch', value: 1 }, { date: at(1), item: 'night|stretch', value: 1 }, { date: at(2), item: 'stretch', value: 0 }, { date: at(3), item: 'night|brush', value: 1 }])], [D, at(1)]);
  const s = (days, n) => { const x = streak(new Set(days.map(at)), at(n)); return [x.current, x.best, x.today]; };
  assert.deepEqual([s([], 0), s([0], 0), s([0, 1, 2], 3), s([0, 1, 2], 4), s([0, 1, 2, 4], 4), s([5], 4)], [[0, 0, false], [1, 1, true], [3, 3, false], [0, 3, false], [1, 3, true], [0, 0, false]]);
  for (const from of ['2030-03-29', '2030-10-25', '2032-02-27', '2030-12-30']) assert.equal(streak(new Set([0, 1, 2, 3, 4].map(n => addDays(from, n))), addDays(from, 4)).current, 5, from);
});
