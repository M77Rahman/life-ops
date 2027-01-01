// The seven pillars, promises kept, learning, deep work, library, decisions and the weekly trait.
// Every habit, rating, decision and date is made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { addDays, mondayOf, weekday } from '../../js/core/dates.js';
import { promises, promisesBetween, doneDays, turnOn, turnOff } from '../../js/logic/habits.js';
import { TRAITS, source } from '../../js/logic/texts.js';
import * as m from '../../js/logic/mind.js';

const root = new URL('../../', import.meta.url);
const MARKS = { generous: '41a1fc1512d4c86e', patient: '076fa67dd7c13717', cheerful: '56b8c4d8fcd8bd4b', helpful: '349ebb16385324cc', forgiving: '778c0fdc1d843b5e', speech: '90788461c024e64a', brave: '1ce5e7be4528ac2c', steady: '716107db6a551792', merciful: '6d7860ba71b62a10', calm: '1fa22df724159442', clear: '4d6bd789c31e7317', humble: 'f930c3716d0348c6', content: '3c0eba47dc0bd768', thankful: '5b09f15e2a768399' };
const rate = (month, pillar, rating = 5) => ({ id: m.ratingId(month, pillar), month, pillar, rating, evidence: 'Fake evidence' });
const full = (month, n = 7) => m.PILLARS.slice(0, n).map(p => rate(month, p.id));
const freeze = o => { if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); } return o; };

// ---- seven pillars ----
test('the seven pillars are the ones asked for, with 3, 6 and 9 explained', () => {
  assert.deepEqual(m.PILLARS.map(p => p.name), ['Knowledge', 'Focus', 'Discipline', 'Resilience', 'Thinking', 'Emotions', 'Self-awareness']);
  assert.deepEqual(m.ANCHORS, [[3, 'Rarely'], [6, 'Most weeks'], [9, 'Even on bad days']]);
});
test('a rating needs a whole number from 1 to 10 and something that shows it', () => {
  for (const rating of [1, 6, 10]) assert.equal(m.ratingProblem({ rating, evidence: 'Fake' }), null);
  for (const rating of [0, 11, 5.5, null, undefined, '6', NaN]) assert.match(m.ratingProblem({ rating, evidence: 'Fake' }), /1 to 10/);
  for (const evidence of ['', '  \n ', null, undefined]) assert.match(m.ratingProblem({ rating: 6, evidence }), /what shows it/);
});
test('months: names, the last day, leap years and going back past January', () => {
  assert.equal(m.addMonths('2030-01', -1), '2029-12'); assert.equal(m.addMonths('2029-12', 1), '2030-01'); assert.equal(m.addMonths('2030-03', -15), '2028-12');
  assert.equal(m.lastOf('2030-02'), '2030-02-28'); assert.equal(m.lastOf('2028-02'), '2028-02-29'); assert.equal(m.lastOf('2030-12'), '2030-12-31');
  assert.equal(m.monthName('2030-02'), 'February 2030'); assert.equal(m.monthName('2030-02', false), 'February');
  for (const bad of ['2030-13', '2030-00', '2030-1', 'none', undefined]) assert.equal(m.isMonth(bad), false);
});
test('which month to rate: the last 3 days of it, or the 2 weeks after if it was missed', () => {
  // No ratings yet: the first 2 weeks ask for the month just gone, and after that for this one.
  for (const [today, due] of [['2030-03-01', '2030-02'], ['2030-03-14', '2030-02'], ['2030-03-15', '2030-03'], ['2030-03-31', '2030-03'], ['2030-01-05', '2029-12'], ['2028-03-14', '2028-02']]) assert.equal(m.monthDue([], today), due, `first ever, ${today}`);
  assert.equal(m.monthDue(full('2030-02', 1), '2030-03-03'), '2030-02'); assert.equal(m.monthDue(full('2030-02'), '2030-03-03'), null); // one done: still that month. All seven: nothing until the end of March
  const feb = full('2030-02');
  for (const [today, due] of [['2030-03-01', null], ['2030-03-28', null], ['2030-03-29', '2030-03'], ['2030-03-31', '2030-03'], ['2030-04-01', '2030-03'], ['2030-04-14', '2030-03'], ['2030-04-15', null], ['2030-04-27', null], ['2030-04-28', '2030-04']]) assert.equal(m.monthDue(feb, today), due, today);
  assert.equal(m.monthDue([...feb, ...full('2030-03', 3)], '2030-03-05'), '2030-03'); // started, so it asks until the seven are done
  assert.equal(m.monthDue([...feb, ...full('2030-03')], '2030-03-31'), null);
  assert.equal(m.monthDue(full('2030-03'), '2030-03-10'), null); // no nagging about months before your first
  assert.equal(m.monthDue(full('2029-12', 6), '2030-01-02'), '2029-12'); // over New Year
  assert.equal(m.monthDue(full('2028-01'), '2028-02-26'), null); assert.equal(m.monthDue(full('2028-01'), '2028-02-27'), '2028-02'); // leap year
});
test('the next pillar goes round the seven, and last month’s evidence skips months that weren’t rated', () => {
  assert.equal(m.nextPillar([], '2030-03', 'knowledge').id, 'focus'); assert.equal(m.nextPillar([rate('2030-03', 'focus')], '2030-03', 'knowledge').id, 'discipline');
  assert.equal(m.nextPillar(full('2030-03', 6), '2030-03', 'self'), null); assert.equal(m.nextPillar([rate('2030-02', 'focus')], '2030-03', 'self').id, 'knowledge');
  const all = [rate('2030-04', 'focus', 7), rate('2030-01', 'focus', 4), rate('2030-02', 'thinking')];
  assert.equal(m.before(all, 'focus', '2030-04').month, '2030-01'); assert.equal(m.before(all, 'focus', '2030-01'), null); assert.deepEqual(m.history(all, 'focus').map(r => r.rating), [4, 7]);
});

// ---- ticks never raise a rating ----
test('only the rating form can write a rating: nothing else in the app touches that store', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'js'], { cwd: root, encoding: 'utf8' }).trim().split('\n'), writes = [];
  for (const f of files) readFileSync(new URL(f, root), 'utf8').split('\n').forEach(l => { if (l.includes('pillarRatings') && !/db\.all\('pillarRatings'\)/.test(l)) writes.push(`${f}: ${l.trim().slice(0, 60)}`); });
  assert.deepEqual(writes.map(w => w.split(':')[0]).sort(), ['js/core/schema.js', 'js/core/schema.js', 'js/sections/pillars.js', 'js/sections/pillars.js'], writes.join('\n'));
  const form = readFileSync(new URL('js/sections/pillars.js', root), 'utf8');
  assert.equal(form.match(/saveRating\(/g).length, 1); // called once, by Save
  assert.match(form, /const bad = ratingProblem\(f\); if \(bad\) throw new UserError\(bad\); await saveRating\(/);
  assert.match(form, /\{ rating: old\?\.rating \?\? null, evidence: old\?\.evidence \?\? '' \}/); // a new month starts blank: nothing suggested, nothing carried over
});
test('a month of perfect ticks, learning and deep work changes no rating and fills none in', () => {
  const ratings = freeze([rate('2030-02', 'discipline', 4)]), h = { id: 'h', name: 'Fake habit', kind: 'core', periods: [{ from: '2030-02-01', to: null }] }, ticks = [], sessions = [];
  for (let d = '2030-02-01'; d <= '2030-03-31'; d = addDays(d, 1)) { ticks.push({ id: `${d}|habit|h`, date: d, item: 'habit|h', value: 1 }, { id: `${d}|kind`, date: d, item: 'kind', value: 1 }); sessions.push({ id: d, kind: 'deep', date: d, minutes: 90 }, { id: `l${d}`, kind: 'learning', date: d, minutes: 30 }); }
  assert.equal(m.promisesIn([h], doneDays(ticks), '2030-03', '2030-04-01').percent, 100);
  const due = m.mindDue({ ratings, decisions: [], sessions }, '2030-04-01'); assert.equal(due.month, '2030-03'); assert.equal(m.unrated(ratings, '2030-03').length, 7);
  assert.deepEqual(ratings, [rate('2030-02', 'discipline', 4)]);
});

// ---- promises kept, for Discipline ----
const daysFrom = (from, to, skip = []) => { const s = new Set(); for (let d = from; d <= to; d = addDays(d, 1)) if (!skip.includes(d)) s.add(d); return s; };
const core = (id, from, more) => ({ id, name: `Fake ${id}`, kind: 'core', periods: [{ from, to: null }], ...more });
test('promises kept in a month: every missed day counts against it', () => {
  const h = core('a', '2030-01-01'), done = new Map([['a', daysFrom('2030-01-01', '2030-06-30', ['2030-04-03', '2030-04-04', '2030-04-20'])]]);
  assert.deepEqual(m.promisesIn([h], done, '2030-04', '2030-05-02'), { kept: 27, due: 30, percent: 90 });
  assert.deepEqual(m.promisesIn([h], new Map(), '2030-04', '2030-05-02'), { kept: 0, due: 30, percent: 0 }); // never ticked: all missed
  assert.deepEqual(m.promisesIn([h], done, '2030-03', '2030-05-02'), { kept: 31, due: 31, percent: 100 }); // other months' misses stay out of it, clocks changing or not
});
test('promises kept: today isn’t a miss until it’s over, and the 1st has nothing to show yet', () => {
  const h = core('a', '2030-01-01'), done = new Map([['a', daysFrom('2030-04-01', '2030-04-09')]]);
  assert.deepEqual(m.promisesIn([h], done, '2030-04', '2030-04-10'), { kept: 9, due: 9, percent: 100 });
  assert.deepEqual(m.promisesIn([h], done, '2030-04', '2030-04-11'), { kept: 9, due: 10, percent: 90 }); // the day after, it is one
  assert.deepEqual(m.promisesIn([h], done, '2030-04', '2030-04-01'), { kept: 0, due: 0, percent: null });
});
test('promises kept: a stopped habit counts while it was on, and not after', () => {
  const stopped = turnOff(core('a', '2030-04-01'), daysFrom('2030-04-01', '2030-04-08'), '2030-04-11'), done = new Map([['a', daysFrom('2030-04-01', '2030-04-08')]]);
  assert.deepEqual(m.promisesIn([stopped], done, '2030-04', '2030-05-01'), { kept: 8, due: 10, percent: 80 }); // the 9th and 10th were misses: stopping doesn't wipe them
  assert.equal(m.promisesIn([stopped], done, '2030-05', '2030-06-01').percent, null);
  const back = turnOn(stopped, done.get('a'), '2030-04-21'); // started again after 10 days off
  assert.deepEqual(m.promisesIn([back], done, '2030-04', '2030-05-01'), { kept: 8, due: 20, percent: 40 });
});
test('promises kept: new habits count from the day they start, and waiting, bad and quit habits never do', () => {
  const started = { id: 'n', name: 'Fake new', kind: 'good', periods: [{ from: '2030-04-26', to: null }] }, done = new Map([['n', daysFrom('2030-04-26', '2030-04-29')]]);
  const rest = [{ id: 'w', name: 'Fake waiting', kind: 'good' }, { id: 'b', name: 'Fake bad', kind: 'bad' }, { id: 'q', name: 'Fake quit', kind: 'quit', quitDate: '2030-04-01' }];
  assert.deepEqual(m.promisesIn([started, ...rest], done, '2030-04', '2030-05-01'), { kept: 4, due: 5, percent: 80 }); assert.equal(m.promisesIn(rest, done, '2030-04', '2030-05-01').percent, null);
});
test('promises kept: an older habit with no start date counts from its first tick in any month', () => {
  const old = { id: 'o', name: 'Fake old', kind: 'core', createdAt: '2030-02-01T12:00:00.000Z' }, done = new Map([['o', new Set(['2030-02-10', '2030-04-15', '2030-04-16'])]]);
  assert.deepEqual(m.promisesIn([old], done, '2030-04', '2030-05-01'), { kept: 2, due: 30, percent: 7 }); // not just the days from the 15th
});
test('the week and the month use the same sum', () => {
  const list = [core('a', '2030-01-01'), turnOff(core('b', '2030-04-01'), new Set(['2030-04-02']), '2030-04-05')], done = new Map([['a', daysFrom('2030-04-01', '2030-04-08', ['2030-04-04'])], ['b', new Set(['2030-04-02'])]]);
  assert.deepEqual(promises(list, done, '2030-04-09'), promisesBetween(list, done, '2030-04-02', '2030-04-08')); assert.deepEqual(promises(list, done, '2030-04-09'), { kept: 7, due: 10, percent: 70 });
});

// ---- learning ----
test('learning: adds up within a day, and a day counts at 30 minutes, Monday to Sunday', () => {
  const s = (date, minutes) => ({ id: `${date}${minutes}`, kind: 'learning', date, minutes, what: 'Fake' }), mon = mondayOf('2030-04-10');
  const list = [s(mon, 30), s(addDays(mon, 1), 10), s(addDays(mon, 1), 20), s(addDays(mon, 2), 29), s(addDays(mon, -1), 60), { id: 'd', kind: 'deep', date: mon, minutes: 90 }];
  assert.deepEqual(m.learning(list, addDays(mon, 2)), { today: 29, days: 2, minutes: 89 }); assert.deepEqual(m.learning(list, addDays(mon, 7)), { today: 0, days: 0, minutes: 0 });
});

// ---- deep work ----
const at = iso => new Date(iso), deep = (now = '2030-04-10T09:00:00Z') => m.startDeep({ id: 'x', what: 'Fake', date: now.slice(0, 10), now: at(now) });
test('deep work runs on the clock: nothing has to be open, and saving it as text and back changes nothing', () => {
  const s = JSON.parse(JSON.stringify(deep()));
  assert.equal(m.deepLeft(s, at('2030-04-10T09:00:00Z')), 90 * 60000); assert.equal(m.deepLeft(s, at('2030-04-10T09:47:30Z')), 42.5 * 60000); assert.equal(m.deepLeft(s, at('2030-04-10T10:30:00Z')), 0);
  assert.equal(m.deepMinutes(s, at('2030-04-10T09:47:59Z')), 47); assert.equal(m.deepMinutes(s, at('2030-04-12T09:00:00Z')), 90); // found two days later: still one session
  assert.equal(m.runningDeep([s]).id, 'x'); assert.equal(m.runningDeep([{ ...s, minutes: 90 }]), null); assert.equal(m.runningDeep([]), null);
});
test('deep work: pausing stops the time, carrying on picks it up', () => {
  const p = m.pauseDeep(deep(), at('2030-04-10T09:30:00Z')); assert.equal(p.runFrom, null); assert.equal(m.deepLeft(p, at('2030-04-10T15:00:00Z')), 60 * 60000);
  const on = m.pauseDeep(p, at('2030-04-10T15:00:00Z')); assert.equal(m.deepLeft(on, at('2030-04-10T15:59:00Z')), 60000); assert.equal(m.deepLeft(on, at('2030-04-10T16:00:00Z')), 0);
});
test('deep work: midnight, both clock changes and a clock set back don’t bend it', () => {
  for (const from of ['2030-04-10T22:30:00Z', '2030-03-31T00:30:00Z', '2030-10-27T00:30:00Z']) assert.equal(m.deepLeft(deep(from), new Date(at(from).getTime() + 89 * 60000)), 60000, from);
  assert.equal(m.deepGone(deep(), at('2030-04-10T08:00:00Z')), 0);
});
test('deep work: only a full 90 minutes counts towards the 4 to 5 a week', () => {
  const s = (date, minutes) => ({ id: `${date}|${minutes}`, kind: 'deep', date, minutes }), mon = mondayOf('2030-04-10');
  assert.deepEqual(m.deepWeek([s(mon, 90), s(mon, 89), s(addDays(mon, 6), 120), s(addDays(mon, 7), 90), s(addDays(mon, -1), 90), s(addDays(mon, 2), null), { id: 'l', kind: 'learning', date: mon, minutes: 200 }], addDays(mon, 6)), { full: 2, minutes: 299 });
  assert.deepEqual(m.DEEP_WEEK, [4, 5]);
});

// ---- library ----
test('one book a quarter: only finished books, on the day they were finished', () => {
  assert.deepEqual(m.quarter('2030-01-01'), { from: '2030-01-01', to: '2030-03-31', name: 'January to March' }); assert.deepEqual(m.quarter('2030-12-31'), { from: '2030-10-01', to: '2030-12-31', name: 'October to December' });
  const b = (finishedOn, more) => ({ kind: 'book', status: 'finished', finishedOn, ...more }), q = m.quarter('2030-05-05');
  assert.equal(m.booksIn([b('2030-04-01'), b('2030-06-30'), b('2030-03-31'), b('2030-07-01'), b('2030-05-01', { kind: 'course' }), b(null, { status: 'reading' })], q).length, 2);
});
test('moving a book between shelves keeps its dates straight', () => {
  const want = { id: 'b', status: 'want', startedOn: null, finishedOn: null }, reading = m.shelve(want, 'reading', '2030-04-02'); assert.deepEqual([reading.startedOn, reading.finishedOn], ['2030-04-02', null]);
  const done = m.shelve(reading, 'finished', '2030-04-20'); assert.deepEqual([done.startedOn, done.finishedOn], ['2030-04-02', '2030-04-20']); assert.equal(m.shelve(done, 'finished', '2030-09-09'), done); // tapped again later: same day kept
  assert.deepEqual([m.shelve(done, 'reading', '2030-05-01').startedOn, m.shelve(done, 'reading', '2030-05-01').finishedOn], ['2030-04-02', null]); assert.equal(m.shelve(done, 'want', '2030-05-01').startedOn, null);
});

// ---- decisions ----
test('a decision asks for a follow-up 30 days later: months, a leap year, New Year and clock changes', () => {
  for (const [date, due] of [['2030-04-01', '2030-05-01'], ['2028-02-01', '2028-03-02'], ['2030-02-01', '2030-03-03'], ['2030-12-15', '2031-01-14'], ['2030-03-20', '2030-04-19'], ['2030-10-10', '2030-11-09']]) {
    const d = { id: date, date, confidence: 50 }; assert.equal(m.followUpOn(d), due);
    assert.equal(m.toFollowUp([d], addDays(due, -1)).length, 0, `${date}: a day early`); assert.equal(m.toFollowUp([d], due).length, 1, `${date}: on the day`); assert.equal(m.toFollowUp([d], addDays(due, 200)).length, 1, `${date}: and until it’s done`);
  }
});
test('a follow-up is oldest first, moves with the day, and stops once it’s answered', () => {
  const a = { id: 'a', date: '2030-04-02' }, b = { id: 'b', date: '2030-04-01' }; assert.deepEqual(m.toFollowUp([a, b], '2030-05-02').map(d => d.id), ['b', 'a']);
  assert.equal(m.toFollowUp([{ ...a, date: '2030-04-20' }], '2030-05-02').length, 0); assert.equal(m.toFollowUp([{ ...a, result: { date: '2030-05-02', outcome: 'wrong' } }], '2030-06-01').length, 0);
});
test('how sure you were against how it went', () => {
  const d = (confidence, outcome) => ({ date: '2030-01-01', confidence, result: outcome && { outcome } });
  assert.deepEqual(m.judged([d(90, 'right'), d(70, 'wrong'), d(65, 'partly'), d(100, null)]), { n: 3, sure: 75, right: 1, partly: 1, wrong: 1 }); assert.deepEqual(m.judged([]), { n: 0, sure: null, right: 0, partly: 0, wrong: 0 });
});

// ---- calls ----
test('call buttons dial the right thing, and only accept something that can be a number', () => {
  assert.equal(m.dial(m.SAMARITANS), 'tel:116123'); assert.equal(m.dial(' +1 (555) 010-0199 '), 'tel:+15550100199'); assert.equal(m.dial('01632.960.001'), 'tel:01632960001');
  for (const bad of ['', '  ', '12', 'ask at home', '555 0100 x2', '1234567890123456', null, undefined, '12+34567']) assert.equal(m.dial(bad), null, String(bad));
});

// ---- weekly trait ----
test('no trait text has changed since it was checked against its source, and each has a link', () => {
  assert.deepEqual(Object.fromEntries(TRAITS.map(t => [t.id, createHash('sha256').update(t.text).digest('hex').slice(0, 16)])), MARKS);
  const h = TRAITS.find(t => t.id === 'humble'); assert.match(h.lead, /^Anas .*group of boys and greeted them first/); assert.ok(!/\bhe\b|boys/.test(h.text)); // the quote is only what Anas said about the Prophet
  for (const t of TRAITS) { assert.match(source(t.from).url, /^https:\/\/sunnah\.com\/(bukhari|tirmidhi):\d+$/, t.id); assert.ok(t.name && t.by && t.idea, t.id); }
});
test('a new trait every Monday, all of them before any comes round again, and the one you chose wins', () => {
  const on = (day, weeks = []) => m.weekTrait(TRAITS, weeks, mondayOf(day)), mon = mondayOf('2030-04-10'), run = TRAITS.map((_, i) => on(addDays(mon, i * 7)).id);
  assert.equal(weekday(mon), 1); assert.equal(new Set(run).size, TRAITS.length); assert.equal(on(addDays(mon, TRAITS.length * 7)).id, run[0]); assert.equal(on(mon).id, on(addDays(mon, 6)).id); assert.ok(on('2020-02-02').id); // before the count starts
  const other = TRAITS.find(t => t.id !== run[0]), row = { id: m.traitId(mon), date: mon, focusId: other.id, note: 'Fake note' };
  assert.deepEqual([on(mon, [row]).id, on(mon, [row]).note], [other.id, 'Fake note']); assert.equal(on(addDays(mon, 7), [row]).id, run[1]); assert.equal(on(mon, [{ ...row, focusId: 'gone' }]).id, run[0]);
});
test('kind acts: days ticked this week', () => {
  const k = (date, value = 1, item = 'kind') => ({ date, value, item }), mon = mondayOf('2030-04-10');
  assert.equal(m.kindDays([k(mon), k(addDays(mon, 3)), k(addDays(mon, 4), 0), k(addDays(mon, -1)), k(addDays(mon, 2), 1, 'habit|x')], addDays(mon, 5)), 2);
});
