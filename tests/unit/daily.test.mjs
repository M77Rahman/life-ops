process.env.TZ = 'Europe/London';
import test from 'node:test';
import assert from 'node:assert/strict';
import { forDay, topThree, unfinished, upcoming, someday, finished, move, drop, setDone, fits, dayName, targetId, addToTarget } from '../../js/logic/tasks.js';
import { timeline, nowNext, lasts, nextDates, countdown } from '../../js/logic/day.js';
import { reflectionsFor, hasContent, search, planLines, preview } from '../../js/logic/journal.js';
import { mondayOf, addDays } from '../../js/core/dates.js';

const D = '2030-05-15';
const T = (id, o = {}) => ({ id, title: id, priority: 2, date: D, status: 'open', moves: 0, createdAt: `2030-01-01T00:00:0${id.length}Z`, ...o });
const ids = l => l.map(t => t.id);

test('top 3: pinned, then priority, and ticking one off doesn’t reshuffle', () => {
  const list = [T('low', { priority: 3 }), T('mid'), T('high', { priority: 1 }), T('pinned', { priority: 3, pinnedOn: D }), T('other', { date: '2030-05-16' })];
  assert.deepEqual(ids(topThree(list, D)), ['pinned', 'high', 'mid']);
  const ticked = list.map(t => t.id === 'high' ? setDone(t, true, D) : t);
  assert.deepEqual(ids(topThree(ticked, D)), ['pinned', 'high', 'mid']);
  assert.deepEqual(ids(forDay(list.map(t => t.id === 'mid' ? drop(t) : t), D)), ['pinned', 'high', 'low']);
  assert.deepEqual(ids(topThree([T('a', { pinnedOn: '2030-05-14' }), T('b', { priority: 1 })], D)), ['b', 'a']); // yesterday's pin has worn off
  assert.deepEqual(topThree([], D), []);
});
test('unfinished tasks are asked about after any number of missed days', () => {
  const list = [T('a', { date: '2030-05-14' }), T('old', { date: '2030-02-01' }), T('done', { date: '2030-05-01', status: 'done', doneOn: '2030-05-01' }), T('some', { date: null }), T('now')];
  assert.deepEqual(ids(unfinished(list, D)), ['old', 'a']);
  assert.deepEqual(ids(unfinished(list, addDays(D, 30))), ['old', 'a', 'now']);
  assert.deepEqual(ids(someday(list)), ['some']); assert.deepEqual(upcoming(list, D), []);
});
test('move, drop, done and undo', () => {
  const a = move(T('a', { date: '2030-05-14' }), D);
  assert.deepEqual([a.date, a.moves, a.status], [D, 1, 'open']);
  assert.equal(move(a, D), a); // a second tap changes nothing
  assert.equal(move(T('s', { date: null }), D).moves, 0);
  const done = setDone(T('a'), true, D); assert.equal(setDone(done, true, '2030-05-16'), done);
  assert.deepEqual([setDone(done, false, D).status, setDone(done, false, D).doneOn], ['open', null]);
  assert.deepEqual(ids(finished([done, T('b'), drop(T('c'))])).sort(), ['a', 'c']);
  assert.deepEqual(['2030-05-14', D, '2030-05-16'].map(x => dayName(x, D)), ['Yesterday', 'Today', 'Tomorrow']);
  assert.match(dayName('2031-01-02', D), /2031/);
});
test('tasks that fit a spare moment', () => {
  const l = [T('five', { minutes: 5 }), T('long', { minutes: 30, priority: 1 }), T('none'), T('far', { minutes: 5, date: '2030-08-01' }), T('idea', { minutes: 15, date: null })];
  assert.deepEqual(ids(fits(l, 5, D)), ['five']); assert.deepEqual(ids(fits(l, 15, D)), ['five', 'idea']); assert.deepEqual(ids(fits(l, 30, D)), ['long', 'five', 'idea']);
});
test('weekly targets count per Monday week, never below zero, and keep old goals', () => {
  const t = { id: 'x', amount: 3 }, mon = mondayOf('2030-03-31'); // the Sunday the clocks change
  assert.equal(mon, '2030-03-25'); assert.equal(mondayOf('2030-04-01'), '2030-04-01');
  let r = null; for (let i = 0; i < 3; i++) r = addToTarget(r, t, mon, 0.1);
  assert.equal(r.value, 0.3); assert.equal(addToTarget(r, t, mon, -5).value, 0);
  assert.deepEqual([r.goal, r.date, targetId(mon, 'x')], [3, mon, '2030-03-25|target|x']);
});

const B = (title, start, end) => ({ id: title, title, start, end });
const at = s => new Date(s);
test('now and next, gaps, overlaps and blocks past midnight', () => {
  const b = [B('work', '09:00', '17:00'), B('call', '10:00', '10:30'), B('sleep', '23:00', '07:00'), B('late', '00:30', '01:00')];
  const see = t => { const r = nowNext(b, D, at(t)); return [r.now?.title, r.next?.title]; };
  assert.deepEqual(see('2030-05-15T08:00'), [undefined, 'work']);
  assert.deepEqual(see('2030-05-15T09:00'), ['work', 'call']);
  assert.deepEqual(see('2030-05-15T10:15'), ['call', 'sleep']);
  assert.deepEqual(see('2030-05-15T10:30'), ['work', 'sleep']);
  assert.deepEqual(see('2030-05-15T18:00'), [undefined, 'sleep']);
  assert.deepEqual(see('2030-05-16T00:45'), ['late', undefined]); // still the 15th until 03:00
  assert.deepEqual(see('2030-05-16T02:00'), ['sleep', undefined]);
  assert.deepEqual(nowNext([], D, at('2030-05-15T10:00')), { now: null, next: null });
  assert.deepEqual(timeline(b, D).map(x => x.title), ['work', 'call', 'sleep', 'late']);
});
test('time left is right on the nights the clocks change', () => {
  const left = (day, now) => { const r = nowNext([B('sleep', '23:00', '07:00')], day, at(now)); return lasts(r.now.to - at(now)); };
  assert.equal(left('2030-05-15', '2030-05-15T23:00'), '8 hr');
  assert.equal(left('2030-03-30', '2030-03-30T23:00'), '7 hr'); // spring forward
  assert.equal(left('2030-10-26', '2030-10-26T23:00'), '9 hr'); // autumn back
  assert.deepEqual([1, 60000, 61000, 3600000, 5400000].map(lasts), ['1 min', '1 min', '2 min', '1 hr', '1 hr 30 min']);
});
test('countdown shows the next date and the one after', () => {
  const d = (title, date, endDate) => ({ title, date, endDate });
  const l = [d('c', '2030-06-01'), d('past', '2030-05-14'), d('on', '2030-05-10', '2030-05-16'), d('b', '2030-05-16')];
  assert.deepEqual(nextDates(l, D).map(x => [x.title, countdown(x, D)]), [['on', 'On now'], ['b', 'Tomorrow']]);
  assert.equal(countdown(d('x', D), D), 'Today'); assert.equal(countdown(d('x', '2030-06-01'), D), '17 days'); assert.deepEqual(nextDates([], D), []);
  assert.equal(countdown(d('x', '2030-04-01'), '2030-03-30'), '2 days');
});

test('journal: search, questions and plan lines', () => {
  const e = [{ date: '2030-01-01', did: 'Café with a friend', reflections: [{ q: 'Old?', a: 'Patience' }] }, { date: '2030-01-03', win: 'Long walk', mood: 4 }, { date: '2030-01-02' }];
  const n = [{ date: '2030-01-05', text: 'Note about a walk' }], days = q => search(e, n, q).map(r => r.date);
  assert.deepEqual(days('cafe'), ['2030-01-01']); assert.deepEqual(days('WALK'), ['2030-01-05', '2030-01-03']);
  assert.deepEqual(days('friend patience'), ['2030-01-01']); assert.deepEqual(days('zzz'), []); assert.deepEqual(days('  '), []); assert.deepEqual(days('.*('), []);
  assert.equal(search([{ date: '2030-01-01', did: 'Fake words go here first, and then a long walk outside' }], [], 'walk')[0].text, '…here first, and then a long walk outside');
  assert.deepEqual(e.map(hasContent), [true, true, false]); assert.equal(hasContent(null), false); assert.equal(hasContent({ did: '  ' }), false); assert.equal(preview(e[1]), 'Long walk');
  assert.deepEqual(reflectionsFor(e[0], ['New?']), e[0].reflections);
  assert.deepEqual(reflectionsFor({ reflections: [{ q: 'Old?', a: ' ' }] }, ['New?']), [{ q: 'New?', a: '' }]);
  assert.deepEqual(planLines('- one\n\n2. two\n• one\n  three '), ['one', 'two', 'three']); assert.deepEqual(planLines(undefined), []);
});
