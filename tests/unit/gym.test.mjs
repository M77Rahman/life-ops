// The gym queue, the 12 weeks, Ramadan, deloads and when to add weight. Dates and weights are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../../js/core/dates.js';
import { parseSetup } from '../../js/core/setup.js';
import { PLAN } from '../../js/logic/gym-plan.js';
import { blockAt, phaseOf, weekTarget, nextSession, thisWeek, build, slots, setName, targetText, countSets, suggest, past, prefill, judge, stalled, ease, best, restLeft, restText, restAfter, currentBlock, lastText, lift } from '../../js/logic/gym.js';

const MON = '2030-04-01', on = n => addDays(MON, n), block = { id: 'b', planId: 'p', startDate: MON };
const fast = (start, end, id = 'r') => ({ id, kind: 'ramadan', start, end });
const week = (day, seasons = [], b = block) => { const x = blockAt(b, seasons, day); return x.state === 'on' ? x.week : x.state; };

test('the plan: four sessions in order, and it passes the setup file’s own checks', () => {
  const { entries, warnings } = parseSetup(JSON.stringify({ kind: 'life-ops-setup', format: 1, gymPlans: [PLAN] })); assert.deepEqual(warnings, []); assert.equal(entries.length, 1);
  assert.deepEqual(PLAN.sessions.map(s => s.name), ['Push', 'Pull', 'Legs', 'Upper B']); assert.deepEqual(PLAN.sessions.map(s => countSets(s.exercises.flatMap(e => e.sets))), [20, 20, 25, 33]);
  for (const s of PLAN.sessions) { assert.equal(s.minimumMinutes, 40); if (s.id !== 'legs') for (const m of build(PLAN, s.id).minimum) assert.deepEqual(m.sets, s.exercises.find(e => e.id === m.id).sets); }
  const all = s => s.exercises.map(e => `${e.name}: ${targetText(e)}, ${e.restSeconds[0]}${e.restSeconds[1] === e.restSeconds[0] ? '' : `-${e.restSeconds[1]}`}`);
  assert.deepEqual(PLAN.sessions.map(all), [
    ['Bench press: ramp up, then top set x 6-8, 1 left, then 2 back-off x 8-10 at 90%, 180', 'Incline chest machine: 3 x 8-10, last to failure, 120', 'Seated dumbbell shoulder press: 3 x 8-10, 120', 'Cable fly, high to low: 3 x 10-12, last to failure, 90', 'Lateral raise (dumbbell or cable): 3 x 10-12, last to failure, 90', 'Triceps pushdown: 3 x 8-10, last to failure, 90', 'Overhead rope extension: 2 x 10-12, last to failure, 90'],
    ['Weighted pull-up: 1 warm-up, then 3 x 8-10, 180', 'Lat pulldown: 3 x 8-10, last to failure, 120', 'Chest-supported or barbell row: 3 x 8-10, 120', 'Face pull: 3 x 12-15, last to failure, 90', 'Weighted back extension: 3 x 10-12, 90', 'Dumbbell curl: 3 x 8-10, last to failure, 90', 'Hammer curl: 2 x 10, last to failure, 60'],
    ['Squat: ramp up, then 4 x 8, 1 left, 180', 'Romanian deadlift: 3 x 8-10, 120-180', 'Leg press: 3 x 10-12, last to failure, 120', 'Hamstring curl: 3 x 10, last to failure, 90', 'Leg extension: 2 x 12, last to failure, 90', 'Calf raise: 4 x 10-12, last to failure, 90', 'Hanging leg raise: 3 x 12-15, 90', 'Ab machine crunch: 3 x 10-12, last to failure, 90'],
    ['Incline dumbbell press: 3 x 8-10, 120-180', 'Wide-grip seated cable row: 3 x 10, last to failure, 120', 'Standing barbell overhead press: 3 x 8-10, 1 left, 120-180', 'Neutral-grip lat pulldown: 3 x 10-12, last to failure, 120', 'Lateral raise: 4 x 12-15, last to failure, 90', 'Rear delt fly: 3 x 12-15, last to failure, 90', 'EZ-bar skull crusher: 3 x 10, last to failure, 90', 'EZ-bar curl: 3 x 10, last to failure, 90', 'Wrist curl: 3 x 10-12, last to failure, 60', 'Reverse wrist curl: 3 x 10-12, last to failure, 60', 'Plate curl finisher: 2 to failure, 60'],
  ]);
  assert.deepEqual(PLAN.sessions.map(s => s.minimum.map(m => m.exerciseId)), [['bench', 'incline-machine', 'lateral-raise', 'pushdown'], ['pull-up', 'row', 'face-pull', 'db-curl'], ['squat', 'rdl', 'ham-curl', 'calf-raise'], ['incline-db', 'cable-row', 'ohp', 'lateral-raise-b']]);
  const legs = PLAN.sessions[2].minimum.map(m => `${m.exerciseId} ${countSets(m.sets)} x ${m.sets.at(-1).reps[1]}`); assert.deepEqual(legs, ['squat 3 x 8', 'rdl 2 x 10', 'ham-curl 2 x 10', 'calf-raise 3 x 12']);
  assert.equal(PLAN.sessions[2].exercises.find(e => e.id === 'squat').stepKg, 2.5); assert.ok(!/\d{4}/.test(JSON.stringify(PLAN))); // no years or dates in it
});

test('the queue: in order, a missed one waits, and one done early isn’t asked for twice', () => {
  const next = (...ids) => nextSession(PLAN, ids.map(sessionId => ({ sessionId }))).id;
  assert.deepEqual([next(), next('push'), next('push', 'pull'), next('push', 'pull', 'legs'), next('push', 'pull', 'legs', 'upper-b')], ['push', 'pull', 'legs', 'upper-b', 'push']);
  assert.deepEqual([next('legs'), next('legs', 'push'), next('legs', 'push', 'pull'), next('legs', 'push', 'pull', 'upper-b')], ['push', 'pull', 'upper-b', 'push']);
  assert.equal(next('push', 'push'), 'pull');
});

test('the week runs Monday to Sunday and only counts finished sessions', () => {
  const s = (date, endedAt = 'x') => ({ date, endedAt }); assert.equal(thisWeek([s(on(-1)), s(on(0)), s(on(6)), s(on(3), null), s(on(7))], on(6)), 2);
  assert.deepEqual([weekTarget(PLAN, false), weekTarget(PLAN, true)], [4, 3]);
});

test('12 weeks from the start date, over both clock changes', () => {
  assert.deepEqual([week(on(-1)), week(on(0)), week(on(6)), week(on(7)), week(on(83)), week(on(84))], ['before', 1, 1, 2, 12, 'after']); assert.equal(blockAt(block, [], on(-3)).days, 3); assert.equal(week(MON, [], null), 'none');
  for (const start of ['2030-03-25', '2030-10-21']) for (let n = 0; n < 84; n++) assert.equal(week(addDays(start, n), [], { ...block, startDate: start }), Math.floor(n / 7) + 1);
});

test('Ramadan pauses the counter in week 6 and it resumes at week 7', () => {
  const r = [fast(on(35), on(64))], x = blockAt(block, r, on(40)); assert.equal(week(on(34), r), 5); assert.deepEqual([x.state, x.week, x.resume, x.back], ['ramadan', 5, 7, on(65)]);
  assert.equal(week(on(64), r), 'ramadan'); assert.equal(week(on(65), r), 7); // the very next day
  assert.deepEqual([week(on(69), r), week(on(76), r), week(on(77), r), week(on(111), r), week(on(112), r)], [7, 7, 8, 12, 'after']); // week 7 lasts until a full Monday to Sunday is done
  assert.equal(week(on(64), [fast(on(35), on(63))]), 7); // a 29-day month
});

test('Ramadan at other points of the block', () => {
  const cut = (n, b) => { const r = [fast(on(n), on(n + 29))]; return [blockAt(b ?? block, r, on(n)).state, week(on(n + 30), r, b)]; };
  assert.deepEqual([cut(38), cut(41), cut(42), cut(20)], [['ramadan', 7], ['ramadan', 7], ['ramadan', 7], ['ramadan', 7]]);
  assert.deepEqual(cut(59), ['ramadan', 9]); // after week 7: finish the week it cut short
  assert.deepEqual(cut(20, { ...block, resumeWeek: 3 }), ['ramadan', 3]); assert.equal(week(on(90), [fast(on(90), on(119))]), 'after');
  const early = [fast(on(-10), on(19))]; assert.equal(week(on(-1), early), 'before'); assert.equal(blockAt(block, early, on(3)).state, 'ramadan'); assert.equal(week(on(20), early), 1); assert.equal(week(on(28), early), 2); // it waits for week 1
  assert.equal(week(on(10), [{ id: 'u', kind: 'umrah', start: on(0), end: on(20) }]), 2); assert.equal(week(on(10), [fast(on(-60), on(-31))]), 2);
});

const ids = (id, opts, key = 'exercises') => build(PLAN, id, opts)[key].map(e => e.id), sets = (id, ex, opts, key = 'exercises') => targetText(build(PLAN, id, opts)[key].find(e => e.id === ex));
const kind = w => ({ week: w, phase: phaseOf(PLAN, { state: 'on', week: w }, false) });
test('each part of the block: which exercises, and how many sets', () => {
  assert.deepEqual([1, 2, 3, 5, 6, 7, 9, 10, 11, 12].map(w => kind(w).phase), ['reset', 'reset', 'build', 'build', 'deload', 'build', 'build', 'build', 'build', 'test']);
  assert.equal(phaseOf(PLAN, { state: 'on', week: 6 }, true), 'ramadan'); assert.equal(phaseOf(PLAN, { state: 'after', week: null }, false), 'free');
  assert.equal(ids('upper-b', kind(1))[0], 'incline-db'); assert.equal(ids('upper-b', kind(4))[0], 'close-grip-bench'); assert.equal(ids('upper-b', kind(8))[0], 'spoto-press'); assert.equal(ids('upper-b', kind(10))[0], 'incline-db');
  assert.ok(ids('legs', kind(7)).includes('trap-bar-deadlift') && !ids('legs', kind(7)).includes('rdl')); assert.ok(ids('pull', kind(9)).includes('pendlay-row'));
  assert.equal(sets('push', 'bench', kind(4)), 'ramp up, then top set x 6-8, 1 left, then 2 back-off x 8-10 at 90%'); assert.match(sets('push', 'bench', kind(10)), /top set x 5-6/); assert.match(sets('legs', 'squat', kind(11)), /top set x 6, 1 left, then 3 back-off x 8$/);
  assert.match(build(PLAN, 'legs', kind(3)).exercises[0].notes, /below the knee.*2-second pause/);
});

test('deload in week 6: same exercises as the weeks before, half the sets, nothing to failure', () => {
  assert.equal(ids('upper-b', kind(6))[0], 'close-grip-bench'); // from weeks 3 to 5
  for (const s of PLAN.sessions) { const full = build(PLAN, s.id, kind(5)).exercises, easy = build(PLAN, s.id, kind(6)).exercises; assert.deepEqual(easy.map(e => e.id), full.map(e => e.id));
    for (const [i, e] of easy.entries()) { assert.ok(!e.sets.some(x => x.lastToFailure) && !slots(e).some(x => x.failure)); assert.deepEqual(e.sets.filter(x => x.kind !== 'ramp' && x.kind !== 'warmup').map(x => x.count), full[i].sets.filter(x => x.kind !== 'ramp' && x.kind !== 'warmup').map(x => Math.ceil(x.count / 2))); } }
  assert.equal(sets('legs', 'squat', kind(6)), 'ramp up, then 2 x 8, 1 left'); assert.equal(sets('push', 'pushdown', kind(6)), '2 x 8-10'); assert.equal(sets('legs', 'squat', kind(6), 'minimum'), 'ramp up, then 2 x 8, 1 left');
});

test('deload in week 12: one clean set of 8 on three lifts, half of everything else', () => {
  assert.equal(sets('push', 'bench', kind(12)), 'ramp up, then one clean set of 8'); assert.equal(sets('pull', 'pull-up', kind(12)), '1 warm-up, then one clean set of 8'); assert.equal(sets('legs', 'squat', kind(12)), 'ramp up, then one clean set of 8');
  assert.equal(sets('legs', 'rdl', kind(12)), '2 x 8-10'); assert.equal(ids('legs', kind(12))[1], 'rdl'); assert.equal(sets('push', 'incline-machine', kind(12)), '2 x 8-10');
});

test('the 40-minute version follows the block too', () => {
  assert.deepEqual(ids('upper-b', kind(4), 'minimum'), ['close-grip-bench', 'cable-row', 'ohp', 'lateral-raise-b']); assert.equal(sets('upper-b', 'close-grip-bench', kind(4), 'minimum'), '3 x 8');
  assert.equal(sets('legs', 'trap-bar-deadlift', kind(8), 'minimum'), '2 x 6-8'); assert.equal(sets('legs', 'squat', kind(10), 'minimum'), 'ramp up, then top set x 6, 1 left, then 2 back-off x 8'); // 3 sets, as in the short version
  assert.deepEqual(ids('push', { week: 6, phase: 'ramadan' }, 'minimum'), ['bench', 'incline-machine', 'lateral-raise', 'pushdown']); assert.equal(sets('push', 'pushdown', { week: 6, phase: 'ramadan' }, 'minimum'), '3 x 8-10, last to failure'); // Ramadan isn't halved again
});

// ---- adding weight ----
const ex = (id, o = {}) => ({ id, name: id, step: 'fixed', stepKg: 2.5, sets: [{ kind: 'work', count: 3, reps: [8, 10] }], ...o });
let k = 0;
const did = (e, weight, reps, left = 2, o = {}) => { const all = slots(e), from = all.filter(s => s.kind === 'ramp' || s.kind === 'warmup').length; return {
  id: `s${++k}`, date: on(k), phase: 'build', blockId: 'b', target: e, ...o,
  sets: reps.map((r, i) => ({ n: from + i, kind: all[from + i]?.kind ?? 'work', weight: Array.isArray(weight) ? weight[i] : weight, reps: r, left: Array.isArray(left) ? left[i] : all[from + i]?.failure ? 0 : left, failure: !!all[from + i]?.failure, done: true })),
}; };
const tip = (e, list, o) => { const s = suggest(e, list, { phase: 'build', blockId: 'b', ...o }); return [s.kind, s.weight]; };

test('more weight only when every set hits the top of the range with reps left', () => {
  const e = ex('row'); assert.deepEqual(tip(e, [did(e, 60, [10, 10, 10])]), ['up', 62.5]); assert.deepEqual(tip(e, [did(e, 60, [10, 10, 10], 1)]), ['up', 62.5]); assert.deepEqual(tip(e, [did(e, 60, [12, 11, 10], [3, 2, 1])]), ['up', 62.5]);
  const stay = (list, why) => { const s = suggest(e, list, { phase: 'build', blockId: 'b' }); assert.deepEqual([s.kind, s.weight], ['same', 60]); assert.match(s.why, why); };
  stay([did(e, 60, [10, 10, 9])], /top of its range/); stay([did(e, 60, [10, 10])], /2 of 3 sets/); stay([did(e, 60, [10, 10, 10], [2, 1, 0])], /nothing left/); stay([did(e, 60, [10, 10, 10], [2, 2, null])], /Log reps left/);
  stay([did(e, [60, 60, 55], [10, 10, 10])], /top of its range/); // the last set was lighter
  stay([did(e, 60, [10, 10, 10, 7])], /top of its range/); // an extra set counts too
});

test('steps: squat 2.5 kg, leg press and back extension 5 kg, and your own next weight on small lifts', () => {
  const real = (s, id) => PLAN.sessions.find(x => x.id === s).exercises.find(e => e.id === id), full = (e, w) => did(e, w, slots(e).filter(s => s.kind !== 'ramp').map(s => s.reps[1]), 1);
  assert.deepEqual(tip(real('legs', 'squat'), [full(real('legs', 'squat'), 80)]), ['up', 82.5]); assert.deepEqual(tip(real('legs', 'leg-press'), [full(real('legs', 'leg-press'), 100)]), ['up', 105]); assert.deepEqual(tip(real('pull', 'back-extension'), [full(real('pull', 'back-extension'), 10)]), ['up', 15]);
  const fly = suggest(real('push', 'cable-fly'), [full(real('push', 'cable-fly'), 12)], { phase: 'build' }); assert.deepEqual([fly.kind, fly.weight], ['next', null]); assert.match(fly.why, /12 at 12 kg.*next weight up.*10 reps/);
  assert.deepEqual(tip(real('legs', 'leg-raise'), [full(real('legs', 'leg-raise'), 0)]), ['same', 0]); const up = real('pull', 'pull-up'); assert.deepEqual(tip(up, [did(up, 0, [10, 10, 10])]), ['up', 2.5]); // belt weight after 10 on every set
});

test('sets to failure: reps left is ignored on the last one only', () => {
  const e = ex('press', { sets: [{ kind: 'work', count: 3, reps: [8, 10], lastToFailure: true }] }); assert.deepEqual(slots(e).map(s => s.failure), [false, false, true]);
  assert.deepEqual(tip(e, [did(e, 40, [10, 10, 10])]), ['up', 42.5]); assert.deepEqual(tip(e, [did(e, 40, [10, 10, 10], [0, 1, 0])]), ['same', 40]); assert.deepEqual(tip(e, [did(e, 40, [10, 10, 9])]), ['same', 40]);
});

test('bench: the top set sets the weight, and back-offs follow at 90%', () => {
  const b = PLAN.sessions[0].exercises[0]; assert.deepEqual(tip(b, [did(b, [80, 72.5, 72.5], [8, 10, 10], 1)]), ['up', 82.5]); assert.deepEqual(tip(b, [did(b, [80, 72.5, 72.5], [8, 10, 9], 1)]), ['same', 80]); assert.deepEqual(tip(b, [did(b, [80, 72.5, 72.5], [7, 10, 10], 1)]), ['same', 80]);
  assert.deepEqual(tip(b, [did(b, [80, 50, 50], [8, 10, 10], 1)]), ['same', 80]); // back-offs far too light don't count
  const s = suggest(b, [did(b, [80, 72.5, 72.5], [8, 10, 10], 1)], { phase: 'build' }), all = slots(b), p = (i, logged = []) => prefill(b, all[i], all, logged, s);
  assert.deepEqual([p(0), p(1), p(2)], [{ weight: 42.5, reps: 5 }, { weight: 57.5, reps: 3 }, { weight: 70, reps: 1 }]); assert.equal(p(3).weight, 82.5); assert.equal(p(4).weight, 75);
  assert.equal(p(4, [{ n: 3, kind: 'top', weight: 77.5, done: true }]).weight, 70); assert.deepEqual(all.map(x => setName(x, all)), ['Ramp 1', 'Ramp 2', 'Ramp 3', 'Top', 'Back-off 1', 'Back-off 2']); // what you really lifted
});

test('weeks 10 and 11: a heavier top set, with back-offs that keep their own weight', () => {
  const before = PLAN.sessions[2].exercises[0], now = build(PLAN, 'legs', kind(10)).exercises[0], first = suggest(now, [did(before, 80, [8, 8, 8, 8], 1)], { phase: 'build' }); assert.deepEqual([first.kind, first.weight, first.back], ['up', 82.5, 82.5]);
  const then = suggest(now, [did(now, [90, 80, 80, 80], [6, 8, 8, 7], 1)], { phase: 'build' }); assert.deepEqual([then.kind, then.weight, then.back], ['up', 92.5, 80]); // the top set is ready, the back-offs aren't
});

test('weeks 1 and 2: 85 to 90% of the old weight, and finding squat and overhead press', () => {
  const sq = PLAN.sessions[2].exercises[0], row = ex('row'), o = { phase: 'reset' }; for (const w of [40, 57.5, 60, 72.5, 100, 142.5]) { const e = ease(w, row); assert.ok(e >= w * .85 - .26 && e <= w * .9 + .26, `${w} ${e}`); }
  assert.deepEqual(tip(row, [], { ...o, old: 100 }), ['reset', 90]); assert.deepEqual(tip(sq, [], o), ['find', null]); assert.deepEqual(tip(row, [], o), ['first', null]); assert.deepEqual(tip(PLAN.sessions[3].exercises[2], [], { phase: 'build' }), ['find', null]);
  const old = did(row, 80, [10, 10, 10], 2, { blockId: 'last' }); assert.deepEqual(tip(row, [old], o), ['reset', 72.5 === ease(80, row) ? 72.5 : 70]); assert.deepEqual(tip(row, [did(row, 70, [10, 10, 10]), old], o), ['up', 72.5]); // week 2 moves on from week 1
  assert.deepEqual([{ reps: 8, left: 4 }, { reps: 8, left: 2 }, { reps: 8, left: 1 }, { reps: 6, left: 2 }, { reps: 10, left: 2 }].map(x => judge(x)), ['light', 'found', 'heavy', 'heavy', 'found']);
});

test('deload, test week and Ramadan hold the weight, even after a perfect session', () => {
  const e = ex('row'), ready = did(e, 60, [10, 10, 10]); for (const phase of ['deload', 'test', 'ramadan']) assert.deepEqual(tip(e, [ready], { phase }), ['hold', 60]);
  const light = did(e, 60, [8, 8], 4, { phase: 'deload' }); assert.deepEqual(tip(e, [light, ready]), ['up', 62.5]); // after the deload, the session before it decides
  const held = did(e, 60, [10, 10, 10], 1, { phase: 'ramadan' }); assert.deepEqual(tip(e, [held, held, held, held, did(e, 60, [9, 9, 9])]), ['up', 62.5]); assert.deepEqual(tip(e, Array(5).fill(did(e, 60, [9, 9, 9], 1, { phase: 'ramadan' }))), ['same', 60]); // holding isn't being stuck
});

test('stuck for 3 sessions: check sleep and food, then drop 10%', () => {
  const e = ex('row'), s = (...reps) => did(e, 60, reps), three = [s(9, 9, 8), s(9, 9, 8), s(9, 8, 8), s(9, 9, 8)], t = suggest(e, three, { phase: 'build' }); assert.deepEqual([t.kind, t.weight, t.lighter], ['drop', 60, 55]); assert.match(t.why, /sleep and food/);
  assert.ok(!stalled(three.slice(0, 3))); assert.ok(!stalled([s(9, 9, 9), ...three])); assert.ok(!stalled([did(e, 55, [8, 8, 8]), ...three])); // a rep more is progress, and the drop itself isn't another stall
  assert.ok(!stalled([did(e, 60, [9, 9], 2), did(e, 60, [9, 8, 8]), did(e, 60, [9, 8, 7]), did(e, 60, [8, 8, 8])])); // a short session is compared set for set
});

test('history: newest first, only logged sets, each against what that day asked for', () => {
  const e = ex('row'), short = { ...e, sets: [{ kind: 'work', count: 2, reps: [8, 10] }] }, S = (id, date, o) => ({ id, date, endedAt: 'x', phase: 'build', exercises: [e], minimum: [short], ...o }), set = (session, n, o) => ({ id: `${session}${n}`, session, exerciseId: 'row', n, kind: 'work', weight: 60, reps: 10, left: 2, done: true, ...o });
  const list = past([S('a', on(1)), S('b', on(3), { short: true }), S('c', on(5))], [set('a', 1), set('a', 0, { reps: 9 }), set('b', 0), set('b', 1), set('c', 0, { done: false }), set('b', 100, { kind: 'find' })], 'row');
  assert.deepEqual(list.map(p => [p.id, p.sets.length, countSets(p.target.sets)]), [['b', 2, 2], ['a', 2, 3]]); assert.deepEqual(best(list[1]), { weight: 60, reps: 10 }); assert.equal(suggest(e, list, { phase: 'build' }).kind, 'up'); assert.equal(past([S('a', on(1))], [set('a', 0)], 'row', 'a').length, 0);
});

test('the rest timer counts from the moment, not by ticking', () => {
  const r = { startedAt: '2030-06-03T10:00:00Z', seconds: 180 }, t = s => new Date(`2030-06-03T10:0${s}Z`); assert.deepEqual([restLeft(r, t('0:00')), restLeft(r, t('2:59')), restLeft(r, t('9:00'))], [180000, 1000, 0]); assert.deepEqual([60, 90, 120, 180].map(restText), ['1 min', '1 min 30', '2 min', '3 min']);
});

test('rest: none after warm-ups, and a superset rests after the pair', () => {
  const up = build(PLAN, 'upper-b', {}).exercises, push = build(PLAN, 'push', {}).exercises, e = (l, id) => l.find(x => x.id === id), s = (exerciseId, n, kind = 'work') => ({ exerciseId, n, kind, done: true });
  assert.equal(restAfter(push, e(push, 'bench'), 0, [s('bench', 0, 'ramp')]), null); assert.deepEqual(restAfter(push, e(push, 'bench'), 3, [s('bench', 3, 'top')]), { seconds: 180, upTo: 180 });
  assert.deepEqual(restAfter(up, e(up, 'skull-crusher'), 0, [s('skull-crusher', 0)]), { next: e(up, 'ez-curl').name }); assert.equal(restAfter(up, e(up, 'ez-curl'), 0, [s('skull-crusher', 0), s('ez-curl', 0)]).seconds, 90); assert.equal(restAfter(up, e(up, 'skull-crusher'), 0, [s('skull-crusher', 0), s('ez-curl', 0)]).seconds, 90); // done the other way round
});

test('which block to show: the one you’re in, then the next, then the last', () => {
  const b = (id, n) => ({ id, startDate: on(n) }), id = (l, n) => currentBlock(l, [], on(n))?.id ?? null, two = [b('two', 100), b('one', 0)];
  assert.deepEqual([id([], 0), id(two, -5), id(two, 0), id(two, 83), id(two, 84), id(two, 100), id([b('one', 0)], 200)], [null, 'one', 'one', 'one', 'two', 'two', 'one']);
});

test('last session in words', () => {
  const b = PLAN.sessions[0].exercises[0]; assert.equal(lastText(did(b, [80, 70, 70], [8, 10, 9], [1, 2, 2])), '80 kg x 8, then 70 kg x 10, 9 (2 left)'); assert.equal(lift(0, 9), 'bodyweight x 9'); assert.equal(lastText(did(ex('a'), 20, [12], null)), '20 kg x 12');
});
