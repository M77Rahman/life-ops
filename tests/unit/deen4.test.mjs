// Arabic texts, dhikr, the witr tick, fasting, Ramadan and Umrah. All dates are made up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { addDays, weekday } from '../../js/core/dates.js';
import { TEXTS, source } from '../../js/logic/texts.js';
import { byDay, complete, score, tickWitr } from '../../js/logic/deen.js';
import { SETS, getSet, nextItem, doneItems, dhikrPoints, FRIDAY, isFriday, SUNNAHS, weekSunnah, learned, fastsOwed, current, phase, inUmrah, fastDay, taraweehNight, khatmGoal, RITUALS, DUAS, RETURN_PLAN, returnProgress } from '../../js/logic/dhikr.js';

const root = new URL('../../', import.meta.url), ARABIC = /[\u0600-\u06ff\u0750-\u077f\ufb50-\ufdff\ufe70-\ufeff]/;
const MARKS = {
  istighfar: '9ef913a347672f03', tasbih: '515a43a3ff4b2021', tahmid: '0cde81587afebd78', takbir: '0f55d2e0475912f3',
  kursi: '0268b2d63284dd8e', baqarah: '87e232aac36d3937', ikhlas: '985d651295fa9421', falaq: 'd8075a6cb23cbab6',
  nas: 'f274b680e22518f7', sayyid: '6ce7fa31440bfc23', bismillah: '00d141afc6ac8c8d', bihamdihi: '01807d3530700f42',
  talbiyah: '70f7fba79183c439', safa: '662f523cb6cd04f2', rabbana: '78921bcb5915ac32', safaAyah: 'f4b5b0480cc60e2d',
};

// ---- Arabic ----
test('no Arabic text has changed since it was checked against its source', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(TEXTS).map(([k, t]) => [k, createHash('sha256').update(t.ar.join('\n')).digest('hex').slice(0, 16)])), MARKS);
});
test('every Arabic text has a source link, and everything cited is a real reference', () => {
  const refs = [...Object.values(TEXTS).map(t => t.from), ...SETS.flatMap(s => s.items.flatMap(i => i.from)), ...[...SUNNAHS].map(s => s.from), ...[...RITUALS, ...DUAS].flatMap(x => x.from)];
  for (const r of refs) { const s = source(r); assert.match(s.url, /^https:\/\/(quran\.com\/\d+(\/\d+(-\d+)?)?|sunnah\.com\/[a-z]+(:\d+[a-z]?|\/\d+\/\d+))$/, r); assert.doesNotMatch(s.name, /undefined/, r); }
  for (const s of SETS) for (const i of s.items) for (const t of i.text) assert.ok(TEXTS[t], `${s.id} ${i.id} ${t}`);
  for (const d of DUAS) assert.ok(TEXTS[d.text], d.id);
  for (const s of SETS) for (const i of s.items) assert.ok(i.from.length, `${s.id} ${i.id} has no source for doing it`);
});
test('Arabic is only in texts.js, so none can slip in without a source', () => {
  const files = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'js', 'index.html', 'tests', 'docs'], { cwd: root, encoding: 'utf8' }).trim().split('\n').filter(f => /\.(js|mjs|html|md)$/.test(f));
  assert.ok(files.length > 25);
  assert.deepEqual(files.filter(f => ARABIC.test(readFileSync(new URL(f, root), 'utf8'))), ['js/logic/texts.js']);
});

// ---- the witr tick ----
test('witr tick: a missed one becomes made up, never prayed, and a tick never removes it', () => {
  const at = { date: '2030-01-07', today: '2030-01-09' }, missed = { date: at.date, prayer: 'witr', status: 'missed', reason: 'Asleep' };
  const made = tickWitr(missed, true, at); assert.deepEqual([made.status, made.madeUpOn, made.reason], ['madeup', '2030-01-09', 'Asleep']);
  assert.equal(tickWitr(made, true, { ...at, today: '2030-01-12' }).madeUpOn, '2030-01-09'); // a second tap changes nothing
  const back = tickWitr(made, false, at); assert.deepEqual([back.status, back.madeUpOn, back.reason], ['missed', null, 'Asleep']);
  assert.equal(tickWitr(missed, false, at).status, 'missed');
  assert.equal(tickWitr(null, true, at).status, 'ontime'); assert.equal(tickWitr({ ...missed, status: 'ontime' }, false, at), null); // a plain tick still clears
  assert.equal(tickWitr({ ...missed, status: 'late' }, true, at).status, 'late');
  assert.equal(score(byDay({ salah: [made] }).get(at.date)).total, 0); // made up isn't extra
});

// ---- dhikr ----
test('dhikr: every set in the spec, with its counts', () => {
  const counts = id => getSet(id).items.map(i => [i.id, i.n]);
  for (const p of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) assert.deepEqual(counts(p), [['astaghfirullah', 3], ['subhanallah', 33], ['alhamdulillah', 33], ['allahuakbar', 34], ['kursi', 1]]);
  for (const p of ['morning', 'evening']) assert.deepEqual(counts(p), [['sayyid', 1], ['quls', 3], ['bismillah', 3]]);
  assert.deepEqual(counts('any'), [['istighfar', 100], ['bihamdihi', 100]]); assert.deepEqual(counts('sleep'), [['wudu', 1], ['kursi', 1], ['baqarah', 1], ['quls', 3]]);
  assert.deepEqual(FRIDAY.map(([, n]) => n), ['Surah al-Kahf', 'Salawat', 'Ghusl', 'Sadaqah']);
});
test('dhikr: moves on at each target, and only finished sets score', () => {
  const fajr = getSet('fajr'), full = { astaghfirullah: 3, subhanallah: 40, alhamdulillah: 33, allahuakbar: 34, kursi: 1 };
  assert.equal(nextItem(fajr, null).id, 'astaghfirullah'); assert.equal(nextItem(fajr, { astaghfirullah: 3, subhanallah: 32 }).id, 'subhanallah'); assert.equal(nextItem(fajr, full), null);
  assert.equal(doneItems(fajr, { ...full, kursi: 0 }), 4);
  assert.equal(dhikrPoints({ fajr: full, dhuhr: { ...full, kursi: 0 }, any: { istighfar: 100, bihamdihi: 99 }, gone: { x: 1 } }), 2);
});
test('dhikr and the other extras add to the score and never to the streak', () => {
  const date = '2030-01-11', tick = (item, value = 1, more) => ({ date, item, value, ...more }); assert.ok(isFriday(date));
  const d = byDay({ ticks: [tick('friday|kahf'), tick('friday|salawat'), tick('friday|ghusl', 0), tick('sadaqah'), tick('taraweeh', 20), tick('focus'), tick('dhikr|sleep', 1, { counts: { wudu: 1, kursi: 1, baqarah: 1, quls: 3 } }), tick('return|r1')], fasts: [{ date, status: 'fasted', kind: 'sunnah' }] }).get(date);
  assert.deepEqual(Object.fromEntries(score(d).parts), { Dhikr: 1, Friday: 2, Sadaqah: 1, Taraweeh: 1, 'Sunnah of the week': 1, Fast: 1 }); assert.equal(complete(d), false); assert.deepEqual([...d.back], ['r1']);
});

// ---- one Sunnah a week, and knowledge ----
test('Sunnah of the week: a new one each week, then the longest ago, or the one you choose', () => {
  const list = [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }, { id: 'c', text: 'C' }], weeks = [], mon = '2030-01-07', got = [];
  for (let i = 0; i < 7; i++) { const m = addDays(mon, i * 7); if (i === 3) weeks.push({ id: m, date: m, focusId: 'b', text: 'B' }); const s = weekSunnah(list, weeks, m); got.push(s.focusId); if (i !== 3) weeks.push({ id: m, date: m, focusId: s.focusId, text: s.text }); }
  assert.deepEqual(got, ['a', 'b', 'c', 'b', 'a', 'c', 'b']);
  assert.equal(weekSunnah([], [], mon), null); assert.equal(weekSunnah([], weeks, mon).text, 'A'); // a past week keeps its own, even off the list
});
test('knowledge counts sessions of 20 minutes or more, Monday to Sunday', () => {
  const l = (date, minutes) => ({ date, minutes }); assert.equal(weekday('2030-01-07'), 1);
  assert.equal(learned([l('2030-01-06', 30), l('2030-01-07', 20), l('2030-01-07', 25), l('2030-01-09', 19), l('2030-01-13', 60), l('2030-01-14', 20)], '2030-01-07'), 3);
});

// ---- fasting ----
test('missed Ramadan fasts stay owed until a make-up fast covers that day', () => {
  const miss = date => ({ date, kind: 'ramadan', status: 'missed' }), pay = (date, f) => ({ date, kind: 'makeup', status: 'fasted', for: f }), owed = l => fastsOwed(l).map(f => f.date);
  const a = [miss('2030-01-09'), miss('2030-01-08'), { date: '2030-01-10', kind: 'sunnah', status: 'fasted' }];
  assert.deepEqual(owed(a), ['2030-01-08', '2030-01-09']); assert.deepEqual(owed([...a, pay('2030-03-01', '2030-01-08')]), ['2030-01-09']);
  assert.deepEqual(owed([...a, pay('2030-03-01', '2030-01-08'), pay('2030-03-02', null)]), []); // one with no day of its own covers the oldest left (2.17)
  assert.deepEqual(owed([{ ...miss('2030-01-08'), status: 'fasted' }, a[0]]), ['2030-01-09']); // corrected
});

// ---- Ramadan and Umrah ----
const R = { id: 'r', kind: 'ramadan', start: '2030-01-06', end: '2030-02-04', khatms: 2, mushafPages: 300 }, U = { id: 'u', kind: 'umrah', start: '2030-03-28', end: '2030-04-04' };
test('Ramadan: countdown, day count, fasts and taraweeh nights', () => {
  assert.deepEqual(phase(R, '2029-12-30'), { at: 'before', days: 7, length: 30 }); assert.deepEqual(phase(R, '2030-01-06'), { at: 'during', day: 1, length: 30 }); assert.equal(phase(R, '2030-02-04').day, 30); assert.equal(phase(R, '2030-02-05').at, 'after');
  assert.deepEqual(['2030-01-05', '2030-01-06', '2030-02-04', '2030-02-05'].map(d => [fastDay(R, d), taraweehNight(R, d)]), [[false, true], [true, true], [true, false], [false, false]]); // the night before, and not after the last fast
});
test('Umrah: countdown over a clock change, light revision days, then 40 days', () => {
  assert.equal(phase(U, '2030-03-20').days, 8); assert.deepEqual([phase(U, '2030-03-28').day, phase(U, '2030-04-04').day, phase(U, '2030-04-04').length], [1, 8, 8]);
  assert.deepEqual(phase(U, '2030-04-05'), { at: 'return', day: 1, length: 8 }); assert.deepEqual([phase(U, addDays(U.end, 40)).day, phase(U, addDays(U.end, 41)).at], [40, 'after']);
  assert.deepEqual(['2030-03-27', '2030-03-28', '2030-04-04', '2030-04-05'].map(d => inUmrah([R, U], d)), [false, true, true, false]);
});
test('the season shown: on now, else the next, else the last', () => {
  const next = { ...R, id: 'n', start: '2030-12-26', end: '2031-01-24' }, id = d => current([next, U, R], 'ramadan', d)?.id;
  assert.deepEqual(['2029-12-01', '2030-01-10', '2030-02-04', '2030-02-05', '2030-12-25', '2031-06-01'].map(id), ['r', 'r', 'r', 'n', 'n', 'n']); assert.equal(current([], 'umrah', '2030-01-01'), null);
  const u2 = { ...U, id: 'u2', start: '2030-06-01', end: '2030-06-05' }; assert.equal(current([u2, U], 'umrah', '2030-05-14').id, 'u'); assert.equal(current([u2, U], 'umrah', '2030-05-15').id, 'u2'); // still in the 40 days, then not
});
test('khatm goal: pages a day from what’s left, and reading today doesn’t shrink today’s share', () => {
  const read = m => d => m[d] ?? 0;
  assert.deepEqual(khatmGoal(R, read({}), '2029-12-30'), { total: 600, read: 0, left: 600, perDay: 20 }); assert.equal(khatmGoal(R, read({ '2030-01-01': 50 }), '2030-01-06').read, 0); // before it starts doesn't count
  assert.deepEqual([khatmGoal(R, read({ '2030-01-06': 10 }), '2030-01-06').perDay, khatmGoal(R, read({ '2030-01-06': 10 }), '2030-01-07').perDay], [20, 21]);
  assert.deepEqual(khatmGoal(R, read({ '2030-01-06': 700 }), '2030-01-20'), { total: 600, read: 700, left: 0, perDay: 0 }); assert.equal(khatmGoal(R, read({}), '2030-02-05').perDay, 0);
  assert.equal(khatmGoal({ ...R, khatms: null }, read({}), '2030-01-06'), null);
});
test('return plan: a day is full when everything on the plan is ticked, for 40 days only', () => {
  const tick = (date, id, value = 1) => ({ date, item: `return|${id}`, value }), all = date => RETURN_PLAN.map(i => tick(date, i.id));
  const days = byDay({ ticks: [...all('2030-04-04'), ...all('2030-04-05'), ...all('2030-04-06').slice(1), ...all(addDays(U.end, 40)), ...all(addDays(U.end, 41)), ...all('2030-04-08'), tick('2030-04-08', 'r1', 0)].filter((t, i, l) => l.findLastIndex(x => x.date === t.date && x.item === t.item) === i) });
  assert.equal(returnProgress(U, RETURN_PLAN, days, '2030-04-20'), 1); assert.equal(returnProgress(U, RETURN_PLAN, days, '2030-12-01'), 2); assert.equal(returnProgress(U, [], days, '2030-12-01'), 0);
});
test('Umrah rituals count tawaf and sa’i to 7', () => { assert.deepEqual(RITUALS.filter(r => r.n).map(r => [r.id, r.n]), [['tawaf', 7], ['sai', 7]]); });
