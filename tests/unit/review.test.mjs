// The Sunday review: every scoreboard number against the section it comes from, weeks, trends,
// streaks, patterns and the same weakness three weeks running. Every record here is made up.
process.env.TZ = 'Europe/London';
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, appDay, askedWeek, daysBetween, mondayOf, weekday } from '../../js/core/dates.js';
import * as R from '../../js/logic/review.js';
import { byDay, prayed, streak } from '../../js/logic/deen.js';
import { bestOf, finished, past, thisWeek, weekTarget } from '../../js/logic/gym.js';
import { average, one, streak as inARow, stretchDays } from '../../js/logic/body.js';
import { clean, doneDays, hm, promises, resisted, run, screenPlan } from '../../js/logic/habits.js';
import { averageClock, averageNights, clockAt, hours } from '../../js/logic/routine.js';
import { deepWeek, learning } from '../../js/logic/mind.js';
import { exact, week as spendWeek } from '../../js/logic/money.js';

const BIG = 2 ** 31 - 1, L = '£', FIVE = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], M = Object.fromEntries(R.MEASURES.map(m => [m.id, m]));
const salah = (date, prayer, status = 'ontime') => ({ id: `${date}|${prayer}`, date, prayer, status }), tick = (date, item, o) => ({ id: `${date}|${item}`, date, item, value: 1, ...o });
const read = (date, pages) => ({ id: `${date}|read|none`, date, kind: 'read', pages }), night = (date, bed, up) => ({ id: date, date, bed: bed && new Date(`${bed}:00`).toISOString(), up: up && new Date(`${date}T${up}:00`).toISOString() });
const spend = (date, amount, o) => ({ id: `${date}|${amount}`, date, amount, kind: 'spend', categoryId: null, sorted: true, ...o }), urge = (date, result, o) => ({ id: `${date}|${result}|${o?.time ?? ''}`, date, startedAt: new Date(`${date}T${o?.time ?? '20:00'}:00`).toISOString(), habitId: 'bad', result, ...o });
const review = (date, area, o) => ({ id: R.reviewId(date), date, kind: 'week', area, weakness: '', ...o });
const HABITS = (from = '2029-01-01') => [{ id: 'a', name: 'Fake habit A', kind: 'core', periods: [{ from, to: null }] }, { id: 'b', name: 'Fake habit B', kind: 'good', periods: [{ from, to: null }] }, { id: 'bad', name: 'Fake bad habit', kind: 'bad', cleanFrom: from }];
const PLANS = [{ id: 'plan', sessions: ['s1', 's2', 's3', 's4'].map(id => ({ id, exercises: [{ id: 'bench', name: 'Fake bench' }, { id: 'pull-up', name: 'Fake pull-up' }] })) }];
const session = (date, sets) => ({ rows: [{ id: `g${date}`, date, sessionId: 's1', startedAt: `${date}T18:00:00Z`, endedAt: `${date}T19:00:00Z`, exercises: [{ id: 'bench', name: 'Fake bench' }], minimum: [] }], sets: sets.map(([exerciseId, weight, reps], i) => ({ id: `g${date}|${i}`, date, session: `g${date}`, exerciseId, n: i + 1, kind: 'work', weight, reps, done: true })) });
const at = (raw, id, monday, today) => R.reading(M[id], R.gather(raw), monday, today), short = r => [r.n, r.text, r.detail];

// Made-up but steady: a small generator, so a failure can be repeated.
function life(from, days, seed) {
  const r = () => (seed = seed * 16807 % BIG) / BIG, out = Object.fromEntries(R.STORES.map(s => [s, []])); out.habits = HABITS(from); out.gymPlans = PLANS;
  for (let i = 0; i < days; i++) {
    const d = addDays(from, i);
    for (const p of FIVE) if (r() < .9) out.salah.push(salah(d, p, ['jamaat', 'ontime', 'late', 'missed', 'madeup'][Math.floor(r() * 5)]));
    if (r() < .6) out.quranLog.push(read(d, 1 + Math.floor(r() * 4))); if (r() < .3) out.quranLog.push({ id: `l${d}`, date: d, kind: 'listen' });
    if (r() < .6) out.ticks.push(tick(d, 'hifz', { kind: 'new' })); if (r() < .5) out.ticks.push(tick(d, 'stretch'));
    for (const h of ['a', 'b']) if (r() < .7) out.ticks.push(tick(d, `habit|${h}`));
    if (r() < .7) out.measures.push({ id: `${d}|weight`, date: d, kind: 'weight', value: Math.round((50 + r() * 3) * 10) / 10 });
    if (r() < .7) out.screenTime.push({ id: d, date: d, minutes: Math.floor(r() * 400), overrides: Math.floor(r() * 2) });
    if (r() < .3) out.urges.push(urge(d, r() < .6 ? 'passed' : 'gave')); if (r() < .8) out.sleep.push(night(d, r() < .5 ? `${addDays(d, -1)}T22:${10 + Math.floor(r() * 49)}` : `${d}T00:${10 + Math.floor(r() * 49)}`, `0${5 + Math.floor(r() * 3)}:${10 + Math.floor(r() * 49)}`));
    if (r() < .4) out.focusSessions.push({ id: `l${d}`, date: d, kind: 'learning', minutes: 10 + Math.floor(r() * 50) }); if (r() < .4) out.focusSessions.push({ id: `d${d}`, date: d, kind: 'deep', minutes: r() < .7 ? 90 : 40 });
    if (r() < .6) out.transactions.push(spend(d, -Math.floor(r() * 5000) - 1)); if (r() < .5) { const g = session(d, [['bench', 40 + Math.floor(r() * 9) * 2.5, 5 + Math.floor(r() * 5)], ['pull-up', 0, 3 + Math.floor(r() * 9)]]); out.gymSessions.push(...g.rows); out.gymSets.push(...g.sets); }
  }
  return out;
}

test('every scoreboard number is the one its own section shows, in ordinary weeks, when the clocks change, and over new year', () => {
  let checked = 0;
  for (const [from, sunday] of [['2030-04-01', '2030-05-12'], ['2030-03-04', '2030-03-31'], ['2030-09-30', '2030-10-27'], ['2029-12-03', '2030-01-06'], ['2028-02-07', '2028-03-05'], ['2030-06-03', '2030-06-09']]) for (const seed of [7, 99, 2024]) {
    const raw = life(from, daysBetween(from, sunday) + 9, seed), d = R.gather(raw), monday = mondayOf(sunday), next = addDays(sunday, 1), in_ = l => l.filter(r => r.date >= monday && r.date <= sunday), done = doneDays(raw.ticks);
    const days = byDay({ salah: raw.salah, quran: raw.quranLog, ticks: raw.ticks }), week = Array.from({ length: 7 }, (_, i) => days.get(addDays(monday, i))).filter(Boolean), list = past(raw.gymSessions.filter(finished), raw.gymSets, 'bench').filter(p => p.date >= monday && p.date <= sunday);
    // What each section's own screen works out. Sunday's numbers are read on the Sunday, and what
    // counts finished days only (habits, clean days) on the Monday after.
    const c = k => clean(raw.habits[2], raw.urges, k).total, five = in_(raw.salah).filter(s => FIVE.includes(s.prayer)), want = {
      salah: `${five.filter(prayed).length} of ${five.length}`, quran: week.reduce((n, x) => n + x.pages, 0) || null, hifz: week.filter(x => x.hifz).length || null, gym: thisWeek(raw.gymSessions, sunday) || null, weight: average(raw.measures, 'weight', sunday).value,
      bench: bestOf(list)?.weight ?? null, clean: `${c(next) - c(monday)} of ${Math.min(7, daysBetween(raw.habits[2].cleanFrom, next))}`, urges: (u => u.all ? `${u.beat} of ${u.all}` : null)(resisted(raw.urges.filter(u => u.date > addDays(sunday, -7) && u.date <= sunday))),
      screen: (l => l.length ? Math.round(l.reduce((n, r) => n + r.minutes, 0) / l.length) : null)(in_(raw.screenTime)), promises: promises(raw.habits, done, next).percent, bed: averageClock(raw.sleep, sunday, 'bed').at, up: averageClock(raw.sleep, sunday, 'up').at, sleep: averageNights(raw.sleep, sunday).ms,
      learning: learning(raw.focusSessions, sunday).minutes || null, deep: (x => x.minutes ? x.full : null)(deepWeek(raw.focusSessions, sunday)), spending: (x => x.txs.length ? x.spent : null)(spendWeek(raw.transactions, monday)),
    };
    for (const [id, w] of Object.entries(want)) { const g = R.reading(M[id], d, monday, next); assert.equal(typeof w === 'string' || id === 'urges' ? g.text : g.n, w, `${id}, week to ${sunday}, seed ${seed}`); checked++; }
    // And as written: the review says it the way the section does.
    const t = id => R.reading(M[id], d, monday, next).text; assert.deepEqual([t('weight'), t('screen'), t('sleep'), t('bed'), t('spending'), t('promises')], [`${one(want.weight)} kg`, hm(want.screen), hours(want.sleep), clockAt(want.bed), exact(want.spending), `${want.promises}%`]);
    assert.equal(t('gym'), `${want.gym} of ${weekTarget(PLANS[0], false)}`);
  }
  assert.equal(checked, 6 * 3 * 16);
});

const MON = '2030-05-06', SUN = '2030-05-12', AFTER = '2030-05-13', on = n => addDays(MON, n);
test('with nothing logged there is no number anywhere, and never a zero', () => {
  for (const raw of [{}, { habits: HABITS(), gymPlans: PLANS }]) for (const today of [SUN, AFTER, '2030-09-01', on(0)]) {
    const board = R.scoreboard(R.gather(raw), MON, today); assert.equal(board.length, R.MEASURES.length);
    for (const r of board) if (r.m.id !== 'clean') { assert.deepEqual([r.n, r.text, r.before], [null, null, null], r.m.id); assert.ok(!r.detail.join().match(/\b0\b/), r.m.id); }
    if (!raw.habits) assert.equal(R.anything(board), false);
  }
  const empty = R.gather({}); for (const m of R.MEASURES) for (const n of R.SPANS) { const t = R.trend(m, empty, SUN, n); assert.deepEqual([t.now.text, t.before.text, t.way, t.list.length, t.list.every(w => w.text === null)], [null, null, 0, n, true], m.id); }
  assert.deepEqual(R.streaks(empty, SUN), []); assert.ok(R.patterns(empty, SUN).every(p => !p.ready && !p.weeks));
});
test('salah: kept out of what you logged, with the days you missed logging shown apart', () => {
  const raw = { salah: [salah(on(-1), 'isha', 'missed'), ...FIVE.map(p => salah(on(0), p, 'jamaat')), salah(on(1), 'fajr', 'late'), salah(on(1), 'asr', 'missed'), salah(on(1), 'isha', 'madeup'), salah(on(1), 'witr'), salah(on(6), 'fajr'), salah(on(7), 'fajr', 'missed')] };
  const s = short(at(raw, 'salah', MON, AFTER)); assert.deepEqual([Math.round(s[0]), ...s.slice(1)], [78, '7 of 9', ['5 in jamaat', '1 late', '2 missed', '26 not logged']]); // witr isn't one of the five
  assert.deepEqual(at(raw, 'salah', MON, SUN).detail.at(-1), '22 not logged'); // Sunday isn't over, so the rest of it isn't late yet
});
test('Quran and hifz: pages and days you logged, and listening alone isn’t zero pages', () => {
  const raw = { quranLog: [read(on(-1), 9), read(on(0), 2), { ...read(on(0), 1), id: 'k' }, read(on(6), 4), read(on(7), 9), { id: 'l', date: on(2), kind: 'listen' }, read(on(3), 0)] }; assert.deepEqual(short(at(raw, 'quran', MON, AFTER)), [7, '7 pages', ['on 2 days', 'listened 1 time']]);
  assert.deepEqual(short(at({ quranLog: [{ id: 'l', date: on(2), kind: 'listen' }] }, 'quran', MON, AFTER)), [null, null, ['listened 1 time']]); assert.equal(at({ quranLog: [read(on(2), 0)] }, 'quran', MON, AFTER).text, null);
  const pages = [['1-001', false], ['1-002', false], ['1-003', true]].map(([id, known], n) => ({ id, para: 1, n: n + 1, page: n + 2, known })), res = (date, pageId, mistakes) => ({ id: `${date}|${pageId}`, date, pageId, mistakes });
  const h = { hifzPages: pages, ticks: [tick(on(0), 'hifz', { kind: 'new' }), tick(on(6), 'hifz', { kind: 'revision' }), tick(on(7), 'hifz', { kind: 'new' }), tick(on(3), 'hifz', { value: 0 })], hifzReviews: [res(on(-1), '1-001', 1), res(on(0), '1-001', 2), res(on(0), '1-002', 4), res(on(6), '1-002', 7), res(on(6), '1-003', 0), res(on(7), '1-001', 9)] };
  assert.deepEqual(short(at(h, 'hifz', MON, AFTER)), [2, '2 days', ['1 new page', '2 strong', '1 okay', '1 weak']]);
  assert.deepEqual(short(at({ ...h, ticks: [] }, 'hifz', MON, AFTER)).slice(0, 2), [0, '0 days']); // pages recited but no full day: that is a real zero
});
test('gym and lifts: finished sessions, Ramadan’s target, and a best that’s only new if it beats the old one', () => {
  const g = [session(on(-6), [['bench', 60, 8], ['pull-up', 0, 8]]), session(on(0), [['bench', 60, 9], ['pull-up', 0, 7]]), session(on(6), [['bench', 57.5, 12]]), session(on(7), [['bench', 90, 1]])], raw = { gymPlans: PLANS, gymSessions: [...g.flatMap(x => x.rows), { ...g[0].rows[0], id: 'open', date: on(2), endedAt: null }], gymSets: g.flatMap(x => x.sets) };
  assert.deepEqual(short(at(raw, 'gym', MON, AFTER)), [2, '2 of 4', []]); assert.equal(at({ ...raw, seasons: [{ id: 'r', kind: 'ramadan', start: on(5), end: on(20) }] }, 'gym', MON, AFTER).text, '2 of 3'); assert.equal(at({ ...raw, seasons: [{ id: 'r', kind: 'ramadan', start: on(7), end: on(20) }] }, 'gym', MON, AFTER).text, '2 of 4');
  assert.deepEqual(short(at({ gymPlans: PLANS }, 'gym', MON, AFTER)), [null, null, ['Your target is 4']]);
  assert.deepEqual(short(at(raw, 'bench', MON, AFTER)), [60, '60 kg x 9', ['New best. It was 60 kg x 8']]); assert.deepEqual(short(at(raw, 'pull-up', MON, AFTER)), [7, 'bodyweight x 7', ['Best bodyweight x 8']]); assert.deepEqual(at(raw, 'bench', on(-7), AFTER).detail, ['First time logged']); assert.equal(at(raw, 'squat', MON, AFTER).text, null);
  const d = R.gather(raw); assert.deepEqual([R.titleOf(M.bench, d, SUN), R.titleOf(M.squat, d, SUN), R.titleOf(M.bench, R.gather({}), SUN)], ['Fake bench', 'Squat', 'Bench press']); assert.deepEqual([M.bench.show(6.26, d), M['pull-up'].show(7.5, d)], ['6.3 kg', '7.5 reps']);
});
test('averages use the days you logged: weight, Screen Time and sleep', () => {
  const kg = (n, value) => ({ id: `${on(n)}|weight`, date: on(n), kind: 'weight', value }); assert.deepEqual(short(at({ measures: [kg(-1, 9), kg(0, 5), kg(6, 6), kg(7, 9), { ...kg(3, 80), kind: 'waist' }] }, 'weight', MON, AFTER)), [5.5, '5.5 kg', ['from 2 mornings']]);
  const st = (n, minutes, overrides = 0) => ({ id: on(n), date: on(n), minutes, overrides }), raw = { screenTime: [st(-7, 300), st(0, 200), st(1, null, 2), st(6, 201), st(7, 900)] }, s = at(raw, 'screen', MON, AFTER); assert.deepEqual(short(s), [201, '3 hr 21 min', ['a day, from 2 days', 'target 4 hr 30 min', '2 overrides']]); assert.equal(screenPlan(raw.screenTime, null, SUN).target, 270);
  assert.equal(at({ screenTime: [st(1, null, 2)] }, 'screen', MON, AFTER).text, null); assert.deepEqual(short(at({ screenTime: [st(1, 0)] }, 'screen', MON, AFTER)).slice(0, 2), [0, '0 min']); // a typed zero is a real zero
  const z = { sleep: [night(on(-1), `${on(-2)}T20:00`, '05:00'), night(on(0), `${on(-1)}T23:30`, '07:00'), night(on(1), `${on(1)}T00:30`, '07:30'), night(on(2), `${on(1)}T23:00`, null), night(on(6), null, '08:00'), night(on(7), `${on(6)}T20:00`, '05:00')] };
  assert.deepEqual([at(z, 'bed', MON, AFTER).text, at(z, 'up', MON, AFTER).text, at(z, 'sleep', MON, AFTER).text], ['23:40', '07:30', '7 hr 15 min']); assert.deepEqual([at(z, 'bed', MON, AFTER).detail[0], at(z, 'sleep', MON, AFTER).detail[0]], ['on average, from 3 nights', 'a night, from 2 nights']); // half-logged nights count for what they have
});
test('clean days and urges: a slip counts the day it happens, and a habit you’ve stopped is left out from then on', () => {
  const h = HABITS(on(2)).slice(2), raw = { habits: h, urges: [urge(on(4), 'gave'), urge(on(4), 'gave', { time: '21:00' }), urge(on(5), 'passed'), urge(on(6), 'swapped'), urge(on(6), null), urge(on(7), 'gave')] };
  assert.deepEqual(short(at(raw, 'clean', MON, AFTER)), [80, '4 of 5', []]); assert.equal(at(raw, 'clean', MON, SUN).text, '3 of 4'); assert.equal(at(raw, 'urges', MON, AFTER).text, '2 of 4');
  assert.equal(at({ ...raw, urges: [urge(SUN, 'gave')] }, 'clean', MON, SUN).text, '4 of 5'); assert.equal(at({ ...raw, urges: [urge(SUN, 'gave')] }, 'clean', MON, AFTER).text, '4 of 5'); // the same on the day and after it
  assert.equal(at({ habits: [{ ...h[0], archived: true, off: [{ from: on(0), to: null }] }] }, 'clean', MON, AFTER).text, null); assert.equal(at({ habits: [{ ...h[0], kind: 'quit', quitDate: on(9) }] }, 'clean', MON, AFTER).text, null);
  assert.deepEqual(at({ habits: [h[0], { ...h[0], id: 'q', name: 'Fake quit', kind: 'quit', quitDate: on(6) }] }, 'clean', MON, AFTER).detail, ['Fake bad habit 5 of 5', 'Fake quit 1 of 1']);
});
test('promises kept: the same sum as Habits, but a week with nothing ticked is no data, not nought', () => {
  const habits = HABITS(on(-30)), raw = { habits, ticks: [tick(on(0), 'habit|a'), tick(on(0), 'habit|b'), tick(on(6), 'habit|a'), tick(on(7), 'habit|a')] }, done = doneDays(raw.ticks);
  assert.deepEqual(short(at(raw, 'promises', MON, AFTER)), [21, '21%', ['3 of 14 habits', 'nothing ticked on 5 days']]); assert.equal(promises(habits, done, AFTER).percent, 21); assert.deepEqual(short(at(raw, 'promises', MON, SUN)).slice(1), ['17%', ['2 of 12 habits', 'nothing ticked on 5 days']]); // Sunday isn't finished
  assert.equal(at({ habits, ticks: [tick(on(-3), 'habit|a')] }, 'promises', MON, AFTER).text, null); assert.equal(at(raw, 'promises', MON, MON).text, null); // Monday morning
});
test('learning, deep work and spending: Monday to Sunday, and a real zero is still shown', () => {
  const f = (n, kind, minutes) => ({ id: `${n}${kind}`, date: on(n), kind, minutes }), raw = { focusSessions: [f(-1, 'learning', 99), f(0, 'learning', 20), { ...f(0, 'learning', 15), id: 'x' }, f(6, 'learning', 29), f(7, 'learning', 99), f(0, 'deep', 90), f(6, 'deep', 89), f(3, 'deep', null), f(7, 'deep', 90)] };
  assert.deepEqual(short(at(raw, 'learning', MON, AFTER)), [64, '1 hr 4 min', ['1 day of 30 minutes or more']]); assert.deepEqual(short(at(raw, 'deep', MON, AFTER)), [1, '1 session', ['2 hr 59 min in all', 'aim for 4 to 5']]);
  assert.deepEqual(short(at({ focusSessions: [f(1, 'deep', 45)] }, 'deep', MON, AFTER)).slice(0, 2), [0, '0 sessions']); assert.equal(at({ focusSessions: [f(1, 'deep', null)] }, 'deep', MON, AFTER).text, null);
  const t = [spend(on(-7), -1000), spend(on(-14), -3000), spend(on(-1), -500), spend(on(0), -250), spend(on(6), -125), spend(on(7), -900), spend(on(2), 75), spend(on(3), 90000, { kind: 'income' }), spend(on(3), -7000, { kind: 'transfer' }), spend(on(3), -8000, { kind: 'ignored' })]; assert.deepEqual(short(at({ transactions: t }, 'spending', MON, AFTER)), [300, `${L}3.00`, [`a usual week is ${L}22.50`]]);
  assert.equal(at({ transactions: [spend(on(1), 500, { kind: 'income' })] }, 'spending', MON, AFTER).text, null); assert.equal(at({ transactions: [spend(on(1), -500), spend(on(2), 500)] }, 'spending', MON, AFTER).text, `${L}0.00`);
});

test('a week is Monday to Sunday: what’s on the days either side never gets in', () => {
  for (const monday of ['2030-05-06', '2030-03-25', '2030-10-21', '2029-12-31', '2028-02-28']) {
    const edge = [addDays(monday, -1), addDays(monday, 7)].map(d => ({ salah: FIVE.map(p => salah(d, p)), quranLog: [read(d, 3)], ticks: [tick(d, 'hifz', { kind: 'new' }), tick(d, 'habit|a')], measures: [{ id: `${d}|weight`, date: d, kind: 'weight', value: 50 }], screenTime: [{ id: d, date: d, minutes: 60 }], urges: [urge(d, 'passed')], sleep: [night(d, `${addDays(d, -1)}T23:00`, '07:00')], focusSessions: [{ id: `l${d}`, date: d, kind: 'learning', minutes: 30 }, { id: `d${d}`, date: d, kind: 'deep', minutes: 90 }], transactions: [spend(d, -100)], gymSessions: session(d, []).rows, gymSets: session(d, [['bench', 50, 5], ['squat', 50, 5], ['pull-up', 0, 5], ['ohp', 50, 5]]).sets }));
    const raw = { habits: HABITS(addDays(monday, -20)).slice(0, 1), gymPlans: PLANS }; for (const e of edge) for (const [k, l] of Object.entries(e)) raw[k] = [...(raw[k] ?? []), ...l];
    const today = addDays(monday, 14); for (const r of R.scoreboard(R.gather(raw), monday, today)) if (r.m.id !== 'clean') { assert.equal(r.text, null, `${r.m.id}, ${monday}`); assert.notEqual(r.before, null, `${r.m.id} the week before, ${monday}`); }
    for (const r of R.scoreboard(R.gather(raw), addDays(monday, 7), today)) if (r.m.id !== 'clean') assert.notEqual(r.text, null, `${r.m.id} the week after, ${monday}`);
  }
});
test('the review is asked for on Sunday, and until Wednesday if you missed it', () => {
  for (const [day, want] of [['2030-05-11', null], ['2030-05-12', MON], ['2030-05-13', MON], ['2030-05-14', MON], ['2030-05-15', MON], ['2030-05-16', null], ['2030-05-18', null], ['2030-05-19', AFTER]]) { assert.equal(R.reviewDue([], day), want, day); assert.equal(askedWeek(day), want); }
  assert.equal(R.reviewDue([review(MON, 'gym')], '2030-05-13'), null); assert.equal(R.reviewDue([{ id: `${MON}|money`, date: MON, kind: 'money' }], SUN), MON); // the spending review is its own thing
  assert.deepEqual([R.canReview(MON, '2030-05-11'), R.canReview(MON, SUN), R.canReview(MON, '2031-01-01')], [false, true, true]); assert.deepEqual([R.lastWeek('2030-05-11'), R.lastWeek(SUN), R.lastWeek(AFTER)], ['2030-04-29', MON, MON]);
  const w = R.weekAt(MON, SUN); assert.deepEqual([w.end, w.over, w.last, w.days], [SUN, false, '2030-05-11', 7]); assert.deepEqual([R.weekAt(MON, AFTER).last, R.weekAt(MON, on(2)).days, R.weekAt(MON, on(2)).last], [SUN, 3, on(1)]);
});
test('after midnight on Sunday it’s still Sunday until 03:00, also on the nights the clocks change', () => {
  const day = s => appDay(new Date(s), { fajr: new Date(`${s.slice(0, 10)}T04:30:00`) });
  for (const [sunday, monday] of [['2030-05-12', '2030-05-06'], ['2030-03-31', '2030-03-25'], ['2030-10-27', '2030-10-21'], ['2029-12-30', '2029-12-24'], ['2034-12-31', '2034-12-25']]) {
    const next = addDays(sunday, 1); assert.equal(weekday(sunday), 0); assert.equal(R.reviewDue([], day(`${next}T00:30:00`)), monday); assert.equal(day(`${next}T02:59:00`), sunday); assert.equal(R.lastWeek(day(`${next}T02:59:00`)), monday);
    assert.equal(day(`${next}T03:00:00`), next); assert.equal(R.reviewDue([], next), monday); assert.equal(R.weekAt(monday, day(`${next}T02:59:00`)).over, false); assert.equal(R.weekAt(monday, next).over, true);
    assert.equal(R.reviewDue([], day(`${sunday}T01:30:00`)), null); // early on Sunday it's still Saturday
  }
});
test('time in bed is real time when the clocks change, and a week over new year is one week', () => {
  const z = s => ({ sleep: [night(s, `${addDays(s, -1)}T23:00`, '07:00')] }); assert.deepEqual([['2030-03-25', '2030-03-31'], ['2030-10-21', '2030-10-27'], [MON, SUN]].map(([m, s]) => at(z(s), 'sleep', m, s).text), ['7 hr', '9 hr', '8 hr']); assert.equal(at(z('2030-03-31'), 'bed', '2030-03-25', '2030-03-31').text, '23:00');
  const raw = { focusSessions: ['2029-12-30', '2029-12-31', '2030-01-01', '2030-01-06', '2030-01-07'].map(date => ({ id: date, date, kind: 'learning', minutes: 30 })) }; assert.equal(at(raw, 'learning', '2029-12-31', '2030-01-07').text, '1 hr 30 min');
  assert.deepEqual([R.weekName(MON, SUN), R.weekName('2029-12-31', '2030-01-06'), R.weekName('2029-05-07', SUN)], ['6 May to 12 May', '31 Dec 2029 to 6 Jan 2030', '7 May to 13 May 2029']);
});

test('4 and 12 week trends compare the average week with the weeks before. Learning counts an empty week as zero once you’ve started', () => {
  const f = (w, minutes) => ({ id: `w${w}`, date: addDays(MON, -7 * w + 2), kind: 'learning', minutes }), raw = { focusSessions: [f(0, 60), f(1, 30), f(3, 90), f(4, 20), f(7, 40), f(8, 500), f(20, 10)] }, d = R.gather(raw);
  const four = R.trend(M.learning, d, SUN, 4); assert.deepEqual(four.list.map(w => w.n), [90, 0, 30, 60]); assert.deepEqual([four.now, four.before, four.way, four.good], [{ weeks: 4, n: 45, text: '45 min' }, { weeks: 4, n: 15, text: '15 min' }, 1, 1]);
  const twelve = R.trend(M.learning, d, SUN, 12); assert.equal(twelve.list.length, 12); assert.deepEqual([twelve.list[0].monday, twelve.list.at(-1).monday], [addDays(MON, -77), MON]); assert.deepEqual([twelve.now.weeks, Math.round(twelve.now.n), twelve.before], [12, 62, { weeks: 9, n: 10 / 9, text: '1 min' }]); // 740 minutes over 12 weeks. Before, the first entry was 9 weeks from the end
  const sat = R.trend(M.learning, d, addDays(SUN, -1), 4); assert.equal(sat.list.at(-1).monday, addDays(MON, -7)); assert.deepEqual(sat.list.map(w => w.n), [20, 90, 0, 30]); // on Saturday this week doesn't count yet
  const year = R.trend(M.learning, R.gather({ focusSessions: ['2029-12-19', '2029-12-26', '2030-01-02', '2030-01-09'].map((date, i) => ({ id: date, date, kind: 'learning', minutes: 10 * (i + 1) })) }), '2030-01-13', 4); assert.deepEqual(year.list.map(w => [w.monday, w.n]), [['2029-12-17', 10], ['2029-12-24', 20], ['2029-12-31', 30], ['2030-01-07', 40]]);
  const s = R.trend(M.screen, R.gather({ screenTime: [{ id: 'a', date: MON, minutes: 100 }, { id: 'b', date: addDays(MON, -28), minutes: 200 }] }), SUN, 4); assert.deepEqual([s.way, s.good], [-1, 1]); assert.equal(R.trend(M.weight, R.gather({ measures: [[0, 50], [-28, 51]].map(([n, value]) => ({ id: `${n}`, date: on(n), kind: 'weight', value })) }), SUN, 4).good, 0); // less Screen Time is good; weight isn't judged
  const same = R.trend(M.weight, R.gather({ measures: [[0, 50.01], [-28, 50.02]].map(([n, value]) => ({ id: `${n}`, date: on(n), kind: 'weight', value })) }), SUN, 4); assert.equal(same.way, 0); // the same once written down
});
test('each trend week is that week’s scoreboard number, or zero for an empty week of gym, learning or deep work', () => {
  const raw = life('2030-01-07', 126, 31), d = R.gather(raw); for (const m of R.MEASURES) { const t = R.trend(m, d, SUN, 12), zero = ['gym', 'learning', 'deep'].includes(m.id); assert.equal(!!m.since, zero, m.id); for (const w of t.list) assert.deepEqual(w.n, R.scoreboard(d, w.monday, SUN).find(r => r.m.id === m.id).n ?? (zero && addDays(w.monday, 6) >= m.since(d) ? 0 : null), `${m.id} ${w.monday}`); const g = t.list.filter(w => w.n !== null); if (g.length) assert.ok(Math.abs(t.now.n - g.reduce((n, w) => n + w.n, 0) / g.length) < 1e-9); }
});
test('streaks are the ones in Deen, Body and Habits', () => {
  const raw = life('2030-03-04', 70, 5), d = R.gather(raw), done = doneDays(raw.ticks); raw.salah.push(...[0, 1, 2].flatMap(n => FIVE.map(p => salah(on(n), p)))); for (const n of [0, 1, 2]) { raw.quranLog.push({ ...read(on(n), 1), id: `z${n}` }); raw.ticks.push(tick(on(n), 'hifz', { kind: 'new' })); }
  const day = on(2), g = R.streaks(R.gather(raw), day), by = Object.fromEntries(g.map(s => [s.id, [s.now, s.best]])), core = streak(byDay({ salah: raw.salah, quran: raw.quranLog, ticks: raw.ticks }), day), str = inARow(stretchDays(raw.ticks), day), c = clean(raw.habits[2], raw.urges, day);
  assert.deepEqual(by.core, [core.current, core.best]); assert.ok(core.best >= 3); assert.deepEqual(by.stretch, [str.current, str.best]); for (const h of raw.habits.slice(0, 2)) { const r = run(h, done.get(h.id), day); assert.deepEqual(by[h.id], [r.run, r.best]); } assert.deepEqual(by.bad, [c.current, c.best]);
});

test('the same weakness is counted week by week, and three running asks for a system change', () => {
  const w = n => addDays(MON, -7 * n), l = [review(w(1), 'sleep'), review(w(2), 'sleep'), review(w(3), 'gym'), review(w(4), 'sleep')];
  assert.equal(R.SYSTEM, 3); assert.equal(R.sameWeakness(l, MON, { area: 'sleep' }), 3); assert.equal(R.sameWeakness(l, MON, { area: 'gym' }), 1); assert.equal(R.sameWeakness(l, w(1)), 2); assert.equal(R.sameWeakness(l, MON), 0); assert.equal(R.sameWeakness(l, MON, { area: null }), 0);
  assert.equal(R.sameWeakness([review(w(1), 'sleep'), review(w(3), 'sleep')], MON, { area: 'sleep' }), 2); // a week with no review ends the run
  assert.equal(R.sameWeakness([review(w(1), 'sleep'), review(w(2), 'sleep'), review(w(3), 'sleep')], MON, { area: 'sleep' }), 4); assert.equal(R.sameWeakness([{ ...review(w(1), 'sleep'), id: `${w(1)}|money` }], MON, { area: 'sleep' }), 1);
  const other = (n, weakness) => review(w(n), 'other', { weakness }), o = [other(1, 'Fake  Errands!'), other(2, 'fake errands')]; assert.equal(R.sameWeakness(o, MON, { area: 'other', weakness: ' FAKE ERRANDS ' }), 3); assert.equal(R.sameWeakness(o, MON, { area: 'other', weakness: 'fake chores' }), 1); assert.equal(R.sameWeakness(o, MON, { area: 'other', weakness: ' ' }), 0);
  const year = ['2029-12-24', '2029-12-31'].map(d => review(d, 'food')); assert.equal(R.sameWeakness(year, '2030-01-07', { area: 'food' }), 3);
  for (const [id] of R.AREAS) assert.ok(R.areaName(id));
});
test('two changes at most a week, each in its own place', () => {
  const c = n => ({ id: R.changeId(MON, n), week: MON, date: MON }); assert.equal(R.freeChange([], MON), `${MON}|change|1`); assert.equal(R.freeChange([c(1)], MON), `${MON}|change|2`); assert.equal(R.freeChange([c(2)], MON), `${MON}|change|1`); assert.equal(R.freeChange([c(1), c(2)], MON), null); assert.deepEqual(R.changesFor([c(2), c(1), { ...c(1), id: 'x', week: AFTER }], MON).map(x => x.id), [c(1).id, c(2).id]);
});

test('patterns wait for 4 weeks, then count only days with something logged', () => {
  const start = addDays(MON, -21), days = Array.from({ length: 28 }, (_, i) => addDays(start, i)), today = AFTER, get = (raw, id, t = today) => R.patterns(R.gather(raw), t).find(p => p.id === id);
  // 7 hours on even days and 6 on odd ones; Fajr on time after the long nights only, except one.
  const raw = { salah: days.map((d, i) => salah(d, 'fajr', i % 2 === 0 && i !== 4 ? 'ontime' : 'late')), sleep: days.map((d, i) => night(d, `${addDays(d, -1)}T${i % 2 ? '23:59' : '22:59'}`, '06:00')) }, p = get(raw, 'fajr-sleep');
  assert.deepEqual([p.ready, p.weeks, p.rows], [true, 4, [{ label: '7 hours or more in bed', n: 13, of: 14 }, { label: 'Under 7 hours in bed', n: 0, of: 14 }]]);
  const less = { ...raw, sleep: raw.sleep.slice(7) }; assert.deepEqual([get(less, 'fajr-sleep').ready, get(less, 'fajr-sleep').weeks], [false, 3]); assert.equal(get(raw, 'fajr-sleep', on(0)).ready, false); // today isn't over, so its week doesn't count yet
  const gone = { ...raw, sleep: raw.sleep.map((s, i) => i === 6 ? { ...s, up: null } : s), salah: raw.salah.filter((_, i) => i !== 8) }; assert.deepEqual(get(gone, 'fajr-sleep').rows[0], { label: '7 hours or more in bed', n: 11, of: 12 }); // neither missing day counts as a no
  assert.deepEqual(get(raw, 'prayers').rows, [{ label: 'Fajr', n: 15, of: 28 }]);
  const habits = HABITS(start), h = { habits, ticks: days.flatMap((d, i) => i % 7 === 0 ? [] : [tick(d, 'habit|a'), ...(weekday(d) === 0 || weekday(d) === 6 ? [tick(d, 'habit|b')] : [])]), dayPlans: days.map(d => ({ id: d, date: d, kind: weekday(d) === 0 || weekday(d) === 6 ? 'off' : 'work', blocks: [] })) };
  assert.deepEqual(get(h, 'habits-kind').rows, [{ label: 'Work days', n: 0, of: 16 }, { label: 'Days off', n: 8, of: 8 }]); // Mondays had nothing ticked, so they're no data
  const full = days.flatMap(d => weekday(d) === 5 ? FIVE.map(x => salah(d, x)) : weekday(d) === 4 ? [] : [salah(d, 'fajr')]), core = get({ salah: full, quranLog: days.map(d => read(d, weekday(d) === 4 ? 0 : 1)), ticks: days.filter(d => weekday(d) !== 4).map(d => tick(d, 'hifz', { kind: 'new' })) }, 'core-day'); assert.deepEqual(core.rows.map(r => [r.label, r.n, r.of]), [['Mondays', 0, 4], ['Tuesdays', 0, 4], ['Wednesdays', 0, 4], ['Fridays', 4, 4], ['Saturdays', 0, 4], ['Sundays', 0, 4]]);
});
test('patterns in urges and weaknesses, from the last 12 weeks only', () => {
  const w = n => addDays(MON, -7 * n), u = [0, 1, 2, 3].flatMap(n => [urge(w(n), 'passed', { trigger: 'Tired', place: 'Home', time: '23:30' }), urge(addDays(w(n), 1), n ? 'passed' : 'gave', { trigger: n ? 'Tired' : 'Bored', place: '', time: '13:00' })]), old = urge(w(12), 'gave', { trigger: 'Stressed', time: '09:00' }), g = R.patterns(R.gather({ urges: [...u, old, urge(w(0), null, { time: '08:00' })], weeklyReviews: [review(w(0), 'sleep'), review(w(1), 'gym'), review(w(2), 'sleep'), review(w(3), 'other', { weakness: 'Fake errands' }), review(w(12), 'food'), { id: `${w(1)}|money`, date: w(1), kind: 'money' }] }), SUN), by = id => g.find(p => p.id === id);
  assert.deepEqual(by('urge-trigger').rows, [{ label: 'Tired', n: 7, of: 8 }, { label: 'Bored', n: 1, of: 8 }]); assert.deepEqual(by('urge-place').rows, [{ label: 'Home', n: 4, of: 8 }]); assert.deepEqual(by('urge-time').rows, [{ label: 'Afternoon, 12:00 to 17:00', n: 4, of: 8 }, { label: 'Night, 22:00 to 05:00', n: 4, of: 8 }]);
  assert.deepEqual([by('weakness').ready, by('weakness').rows], [true, [{ label: 'Sleep', n: 2, of: 4 }, { label: 'Fake errands', n: 1, of: 4 }, { label: 'Gym', n: 1, of: 4 }]]);
});
