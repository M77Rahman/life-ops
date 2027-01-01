// Runs, unlocking, clean days, quit dates and Screen Time targets. Everything is made up.
process.env.TZ = 'Europe/London';
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, appDay } from '../../js/core/dates.js';
import { run, slots, justHeld, needsHabit, promises, clean, spans, turnOn, turnOff, going, waiting, wasOn, doneDays, timeLeft, clock, openUrge, suggest, TIMER, weekTarget, onTarget, screenPlan, hm } from '../../js/logic/habits.js';

const D = '2030-06-03', at = n => addDays(D, n), days = (...n) => new Set(n.map(at)), upTo = n => Array.from({ length: n }, (_, i) => i);
const good = (id, from = D, over = {}) => ({ id, name: `Fake ${id}`, kind: 'good', createdAt: `${from}T12:00:00Z`, periods: [{ from, to: null }], ...over });
const slip = (date, habitId = 'q', over = {}) => ({ id: `${date}${habitId}`, date, habitId, startedAt: `${date}T12:00:00Z`, result: 'gave', ...over });

test('never miss twice: one miss keeps the run, two in a row end it', () => {
  const r = (...done) => { const x = run(good('a'), days(...done), at(6)); return [x.run, x.missed]; };
  assert.deepEqual(r(0, 1, 2, 3, 4, 5), [6, 0]);
  assert.deepEqual(r(0, 1, 2, 3, 4), [5, 1]); // yesterday missed: the alert shows, the run stands
  assert.deepEqual(r(0, 1, 2, 3, 4, 6), [6, 0]); // done today, so it wasn't missed twice
  assert.deepEqual(r(0, 1, 2, 3), [0, 2]); // missed twice: back to the start
  assert.deepEqual(r(0, 1, 2, 3, 6), [1, 0]);
  assert.deepEqual(r(0, 2, 4, 6), [4, 0]); // misses never come in pairs, but each one costs its day
});

test('today and the day you started are never a miss until they’re over', () => {
  assert.deepEqual([run(good('a'), new Set(), D).missed, run(good('a'), new Set(), at(1)).missed, run(good('a'), new Set(), at(2)).missed, run(good('a'), new Set(), at(3)).missed], [0, 0, 1, 2]);
});

test('filling in yesterday later brings the run back', () => {
  const done = days(0, 1, 2, 3); assert.equal(run(good('a'), done, at(6)).run, 0);
  done.add(at(5)); assert.deepEqual([run(good('a'), done, at(6)).run, run(good('a'), done, at(6)).missed], [5, 0]);
});

test('best and total survive a broken run', () => {
  const x = run(good('a'), days(0, 1, 2, 3, 4, 10, 11), at(11)); assert.deepEqual([x.run, x.best, x.total, x.held], [2, 5, 7, false]);
});

const open = (done, n, over) => slots([good('a', D, over)], new Map([['a', new Set(done.map(at))]]), at(n)).total === 4;
const but = (n, ...missed) => upTo(n).filter(i => !missed.includes(i));

test('unlocking: 3 places, and a 4th opens when one habit has held for 14 days', () => {
  const habits = ['a', 'b', 'c'].map(i => good(i)), place = n => slots(habits, new Map([['a', new Set(upTo(n).map(at))]]), at(n - 1));
  assert.deepEqual([place(13).total, place(13).free, place(13).closest], [3, 0, { name: 'Fake a', left: 1 }]);
  assert.deepEqual([place(14).total, place(14).free], [4, 1]);
  assert.deepEqual([slots([], new Map(), D).free, slots(habits.slice(0, 2), new Map(), D).free], [3, 1]);
  assert.ok(!open(upTo(12), 11)); assert.ok(!open(upTo(12), 12)); // 12 done, but it hasn't been 14 days
});

test('unlocking: 12 of the last 14 days, never two misses in a row', () => {
  assert.ok(open(but(14, 6), 13)); assert.ok(open(but(14, 3, 9), 13)); // one or two misses are fine
  assert.ok(!open(but(14, 2, 6, 10), 13)); assert.ok(!open(but(16, 2, 6, 10), 15)); assert.ok(open(but(17, 2, 6, 10), 16)); // 11 of 14: wait until the first miss is over 14 days old
  assert.ok(!open(but(14, 6, 7), 13)); assert.ok(!open(but(20, 6, 7), 19)); assert.ok(open(but(21, 6, 7), 20)); // 12 of 14, but two in a row
  assert.ok(!open(but(14, 0, 1), 13)); assert.ok(open(but(15, 0, 1), 14)); // the first two days missed
});

test('unlocking: today joins in once it’s ticked or over', () => {
  assert.ok(!open(upTo(13), 13)); assert.ok(open(upTo(13), 14)); // day 14 was missed, which is allowed
  assert.ok(!open(but(13, 12), 13)); assert.ok(!open(but(13, 12), 14)); assert.ok(open(but(14, 12), 13)); // yesterday missed: today decides it
});

test('unlocking: how far there is to go', () => {
  const p = (done, n) => { const x = run(good('a'), new Set(done.map(at)), at(n)); return [x.recent, x.days, x.left]; };
  assert.deepEqual(p([], 0), [0, 0, 14]); assert.deepEqual(p([0], 0), [1, 1, 13]); assert.deepEqual(p(upTo(13), 13), [13, 13, 1]);
  assert.deepEqual(p(but(13, 2, 6, 10), 13), [10, 13, 4]); // today and 3 more days
  assert.deepEqual(p(but(10, 8, 9), 10), [8, 10, 13]); // missed twice running
  const often = but(30, 2, 5, 8, 11, 14, 17, 20, 23, 26); assert.deepEqual(p(often, 29), [10, 14, 5]); // a longer one looks back 14 days only
  for (const [done, n] of [[but(13, 2, 6, 10), 13], [but(10, 8, 9), 10], [often, 30], [[], 3]]) { // and the promise comes true
    const { left } = run(good('a'), new Set(done.map(at)), at(n)), all = new Set(done.map(at)); let d = n;
    for (let i = 0; i < left; i++, d++) { assert.ok(!run(good('a'), all, at(d)).held, `${n} ${i}`); all.add(at(d)); } assert.ok(run(good('a'), all, at(d - 1)).held);
  }
});

test('unlocking: once a place opens it stays open', () => {
  const two = new Set(upTo(14).map(at)), m = new Map([['a', two], ['b', two]]);
  assert.equal(slots([good('a')], m, at(40)).total, 4); // slipped since
  assert.deepEqual([slots([turnOff(good('a'), two, at(20))], m, at(40)).total, slots([turnOff(good('a'), two, at(20))], m, at(40)).free], [4, 4]); // stopped since
  assert.equal(slots([good('a'), good('b')], m, at(14)).total, 5);
  assert.equal(slots([{ ...good('a'), kind: 'core' }], m, at(14)).total, 3); // core habits don't use or open places
  assert.deepEqual(justHeld([good('a'), good('b', D, { heldOn: at(13) }), good('c')], m, at(13)).map(h => h.id), ['a']); // noted once
  assert.ok(!open(but(14, 2, 6, 10), 13)); assert.ok(open(but(14, 2, 6, 10), 13, { heldOn: at(13) })); // even if old ticks are corrected later
});

test('“I gave in” needs a habit whenever there is a bad or quit one', () => {
  const bad = { id: 'x', kind: 'bad' }, quit = { id: 'y', kind: 'quit', quitDate: D }, core = { id: 'c', kind: 'core' }, need = (habits, result, habitId = null) => needsHabit(habits, { result, habitId });
  assert.ok(need([bad], 'gave')); assert.ok(need([core, quit], 'gave')); assert.ok(need([bad, quit], 'gave', 'gone')); assert.ok(need([bad, core], 'gave', 'c')); // a good habit isn't what you gave in to
  for (const r of ['passed', 'swapped', null]) assert.ok(!need([bad, quit], r));
  assert.ok(!need([bad, quit], 'gave', 'y')); assert.ok(!need([core], 'gave')); assert.ok(!need([], 'gave')); assert.ok(!need([{ ...bad, archived: true }], 'gave')); assert.ok(!need([{ ...bad, archived: true }, quit], 'gave', 'x')); // an old one on a stopped habit
});

test('starting, stopping and starting again: time off isn’t a miss, and it’s a new run', () => {
  const idea = { id: 'a', name: 'Fake', kind: 'good' }; assert.ok(waiting(idea) && !going(idea)); assert.deepEqual(slots([idea], new Map(), D).on, 0);
  const on = turnOn(idea, undefined, D), done = days(0, 1, 2), off = turnOff(on, done, at(3)); assert.ok(going(on) && !going(off)); assert.deepEqual(off.periods, [{ from: D, to: at(3) }]);
  assert.equal(run(off, done, at(20)).missed, 0); assert.deepEqual([wasOn(off, done, at(2)), wasOn(off, done, at(3))], [true, false]);
  const again = turnOn(off, done, at(20)); assert.deepEqual([run(again, new Set([...done, at(20)]), at(20)).run, run(again, done, at(20)).best], [1, 3]);
  assert.deepEqual(turnOn(off, done, at(3)).periods, [{ from: D, to: null }]); assert.deepEqual(turnOff(on, undefined, D).periods, []); // same day
  assert.deepEqual(turnOn(on, done, at(9)).periods, on.periods); // already on: a double tap changes nothing
});

test('core habits from before this section start at their first tick', () => {
  const old = { id: 'a', name: 'Fake', kind: 'core', createdAt: '2030-06-01T09:00:00Z', updatedAt: '2030-06-01T09:00:00Z' };
  assert.deepEqual(spans(old), [{ from: '2030-06-01', to: null }]); assert.deepEqual(spans(old, days(0, 1)), [{ from: D, to: null }]);
  assert.equal(spans(good('a'), days(-3, 0))[0].from, at(-3)); // ticking an earlier day moves the start back
  assert.deepEqual([...doneDays([{ item: 'habit|a', date: D, value: 1 }, { item: 'habit|a', date: at(1), value: 0 }, { item: 'hifz', date: D, value: 1 }]).get('a')], [D]);
});

test('promises kept: the last 7 finished days, only habits that were on, never today', () => {
  const habits = [good('a'), good('b', at(4)), { id: 'x', name: 'Fake bad', kind: 'bad', createdAt: `${D}T12:00:00Z` }], done = new Map([['a', days(0, 1, 2, 3, 7)], ['b', days(4, 5)]]);
  assert.deepEqual(promises(habits, done, at(7)), { kept: 6, due: 10, percent: 60 }); assert.equal(promises([], new Map(), D).percent, null);
});

test('clean days: counted once a day is over, with no logging', () => {
  const h = { id: 'q', kind: 'bad', cleanFrom: D }, c = (n, ...s) => { const x = clean(h, s.map(d => slip(at(d))), at(n)); return [x.current, x.best, x.total]; };
  assert.deepEqual([c(0), c(1), c(10)], [[0, 0, 0], [1, 1, 1], [10, 10, 10]]);
  assert.deepEqual(c(10, 4), [5, 5, 9]); assert.deepEqual(c(10, 6), [3, 6, 9]); // best and total survive a slip
  assert.deepEqual(c(10, 10), [0, 10, 10]); assert.ok(clean(h, [slip(at(10))], at(10)).slipToday); assert.deepEqual(c(11, 10), [0, 10, 10]); assert.deepEqual(c(12, 10), [1, 10, 11]);
  assert.deepEqual(c(10, 4, 4), [5, 5, 9]); // twice in a day is one slip
});

test('clean days: only giving in counts, and only for that habit', () => {
  const h = { id: 'q', kind: 'bad', cleanFrom: D }, u = [slip(at(2), 'q', { result: 'passed' }), slip(at(3), 'q', { result: 'swapped' }), slip(at(4), 'q', { result: null }), slip(at(5), 'other'), slip(at(-2)), slip(at(6), null)];
  assert.equal(clean(h, u, at(10)).current, 10);
});

test('quit dates: a countdown, then day 1, then days clean', () => {
  const h = { id: 'q', kind: 'quit', quitDate: at(5) }, c = (n, u = []) => clean(h, u, at(n));
  assert.deepEqual([c(0).before, c(4).before, c(5).before], [5, 1, 0]); assert.deepEqual([c(4).total, c(5).current, c(6).current, c(35).current], [0, 0, 1, 30]);
  assert.equal(c(10, [slip(at(3))]).current, 5); // giving in before the date isn't a slip
  const s = c(20, [slip(at(10))]); assert.deepEqual([s.current, s.best, s.total, s.lastSlip], [9, 9, 14, at(10)]);
});

test('clean days and runs across both clock changes, leap day and new year', () => {
  for (const [from, to, n] of [['2030-03-29', '2030-04-02', 4], ['2030-10-25', '2030-10-29', 4], ['2032-02-27', '2032-03-02', 4], ['2030-12-30', '2031-01-02', 3]]) {
    assert.equal(clean({ id: 'q', kind: 'quit', quitDate: from }, [], to).current, n, from);
    const all = new Set(); for (let d = from; d <= to; d = addDays(d, 1)) all.add(d); assert.equal(run(good('a', from), all, to).run, n + 1, from);
  }
  const through = from => { const all = new Set(upTo(14).map(n => addDays(from, n))); return slots([good('a', from)], new Map([['a', all]]), addDays(from, 13)).total; };
  assert.deepEqual([through('2030-03-24'), through('2030-10-20')], [4, 4]); // 2 weeks with a clock change inside
});

test('midnight: a slip or tick at 01:30 belongs to the night before, also when the clocks change', () => {
  const on = iso => appDay(new Date(iso));
  assert.equal(on('2030-06-05T01:30'), '2030-06-04'); assert.equal(on('2030-03-31T00:30'), '2030-03-30'); assert.equal(on('2030-03-31T03:10'), '2030-03-31'); assert.equal(on('2030-10-27T01:30'), '2030-10-26');
  const h = { id: 'q', kind: 'quit', quitDate: '2030-06-01' }; assert.deepEqual([clean(h, [slip(on('2030-06-05T01:30'))], '2030-06-05').current, clean(h, [slip(on('2030-06-05T01:30'))], '2030-06-06').current], [0, 1]);
});

test('urge timer: ten minutes of real time, right after the phone sleeps and across a clock change', () => {
  const u = { startedAt: '2030-06-03T12:00:00.000Z' }, t = iso => timeLeft(u, new Date(iso));
  assert.deepEqual([t('2030-06-03T12:00:00Z'), t('2030-06-03T12:07:30Z'), t('2030-06-03T12:10:00Z'), t('2030-06-03T15:00:00Z'), t('2030-06-03T11:59:00Z')], [TIMER, 150000, 0, 0, TIMER]);
  assert.deepEqual([clock(TIMER), clock(150000), clock(149001), clock(1), clock(0)], ['10:00', '2:30', '2:30', '0:01', '0:00']);
  const spring = { startedAt: new Date('2030-03-31T00:55:00Z').toISOString() }; assert.equal(clock(timeLeft(spring, new Date(2030, 2, 31, 2, 2))), '3:00'); // 00:55, then 02:02 on the clock: 7 minutes
});

test('urges: the open one, and suggestions from what you use most', () => {
  const now = new Date('2030-06-03T12:00:00Z'), u = (id, iso, over) => ({ id, startedAt: iso, ...over });
  assert.equal(openUrge([u('old', '2030-06-02T12:00:00Z'), u('a', '2030-06-03T11:00:00Z'), u('b', '2030-06-03T11:50:00Z'), u('c', '2030-06-03T11:55:00Z', { result: 'passed' })], now).id, 'b'); assert.equal(openUrge([u('old', '2030-06-02T12:00:00Z')], now), null);
  assert.deepEqual(suggest([{ place: 'Fake shed' }, { place: 'home' }, { place: 'Fake shed' }, { place: '' }], 'place', ['Home', 'Work'], 3), ['Fake shed', 'home', 'Work']);
});

test('Screen Time targets: week 1 baseline, then 30 minutes less every 2 weeks, down to under 2 hours', () => {
  assert.deepEqual(Array.from({ length: 11 }, (_, i) => weekTarget(240, i + 1)), [null, 210, 210, 180, 180, 150, 150, 120, 120, 120, 120]);
  assert.deepEqual([weekTarget(200, 4), weekTarget(200, 6), weekTarget(90, 2), weekTarget(null, 5)], [140, 120, 120, null]);
  assert.deepEqual([onTarget(180, 180), onTarget(181, 180), onTarget(119, 120), onTarget(120, 120)], [true, false, true, false]); // the last step is under 2 hours, not 2 hours
  assert.deepEqual([hm(45), hm(120), hm(222)], ['45 min', '2 hr', '3 hr 42 min']);
});

test('Screen Time plan: weeks run from the first day logged, averages skip days not logged', () => {
  const row = (n, minutes, overrides = 0) => ({ id: at(n), date: at(n), minutes, overrides }), rows = [row(0, 200), row(2, 220), row(6, 240, 1), row(7, 200), row(8, 180, 2), row(9, null, 1)];
  const p = screenPlan(rows, null, at(9)); assert.deepEqual([p.start, p.week, p.baseline, p.target, p.nextDrop], [D, 2, 220, 190, at(21)]);
  assert.deepEqual(p.weeks.map(w => [w.week, w.days, w.average, w.ok, w.overrides]), [[2, 2, 190, true, 3], [1, 3, 220, false, 1]]);
  assert.deepEqual([screenPlan(rows, null, at(6)).week, screenPlan(rows, null, at(6)).target, screenPlan(rows, null, at(20)).week, screenPlan(rows, null, at(21)).target], [1, null, 3, 160]); // the drop lands on day 22
  assert.equal(screenPlan([], null, D), null); assert.equal(screenPlan(rows, at(7), at(15)).baseline, 190); // started over
});
