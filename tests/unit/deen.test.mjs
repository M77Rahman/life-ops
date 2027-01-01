process.env.TZ = 'Europe/London';
import test from 'node:test';
import assert from 'node:assert/strict';
import { timesFor, showTime, lifeDay, nextPrayer, readSettings, onLondonTime, londonDay, TIMES, METHODS, HIGH_LATITUDE, SHAFAQ } from '../../js/core/prayer.js';
import { byDay, streak, complete, score, setStatus, toMakeUp, madeUp, notLogged, khatm, pagesUpTo, addPages, SUNNAH } from '../../js/logic/deen.js';
import { addDays } from '../../js/core/dates.js';

// London, Moonsighting Committee, Hanafi: published by moonsighting.com for 2016, as
// kept in adhan-js (Shared/Times/London-MoonsightingCommittee.json).
const PUBLISHED = `
  2016-01-01 06:25 08:06 12:09 14:15 16:05 17:38
  2016-02-01 06:02 07:40 12:19 15:00 16:52 18:18
  2016-03-01 05:10 06:45 12:18 15:49 17:44 19:03
  2016-04-01 04:59 06:35 13:09 17:32 19:37 20:49
  2016-05-01 03:47 05:32 13:03 18:05 20:27 21:32
  2016-06-01 02:55 04:49 13:03 18:31 21:12 22:23
  2016-07-01 02:51 04:48 13:09 18:40 21:24 22:38
  2016-08-01 03:37 05:25 13:12 18:23 20:51 21:56
  2016-09-01 04:35 06:14 13:05 17:39 19:49 20:58
  2016-10-01 05:28 07:02 12:55 16:42 18:40 19:57
  2016-11-01 05:18 06:55 11:49 14:43 16:36 18:00
  2016-12-01 06:04 07:44 11:55 14:08 15:58 17:29
`.trim().split('\n').map(l => l.trim().split(' '));
const mins = t => t.split(':').reduce((h, m) => h * 60 + Number(m), 0);
const at = s => new Date(s);
const shown = (day, s) => TIMES.map(([k]) => showTime(timesFor(day, s)[k]));

test('times match moonsighting.com for London to within a minute, all year', () => {
  assert.equal(PUBLISHED.length, 12);
  for (const [day, ...want] of PUBLISHED) shown(day).forEach((t, i) => assert.ok(Math.abs(mins(t) - mins(want[i])) <= 1, `${day} ${TIMES[i][1]}: ${t}, published ${want[i]}`));
});
test('clock changes: shown times jump an hour, the real gap stays about a day', () => {
  for (const [before, after, jump] of [['2030-03-30', '2030-03-31', 60], ['2030-10-26', '2030-10-27', -60]]) TIMES.forEach(([k], i) => {
    const a = timesFor(before)[k], b = timesFor(after)[k];
    assert.ok(Math.abs((b - a) / 6e4 - 1440) <= 4, `${k} gap`);
    assert.ok(Math.abs(mins(shown(after)[i]) - mins(shown(before)[i]) - jump) <= 4, `${k} shown`);
  });
});
test('every method and rule gives six real times in order, every day of a year', () => {
  for (const [method] of METHODS) for (const [highLatitude] of HIGH_LATITUDE) for (let d = '2028-01-01'; d <= '2028-12-31'; d = addDays(d, 1)) {
    const t = Object.values(timesFor(d, { method, highLatitude })).map(Number);
    assert.ok(t.every((x, i) => Number.isFinite(x) && (!i || x > t[i - 1])), `${method} ${highLatitude} ${d}`);
  }
});
test('settings: Asr stays second mithl, each adjustment moves only its own prayer', () => {
  const base = shown('2030-05-15');
  TIMES.forEach(([k], i) => assert.deepEqual(shown('2030-05-15', { adjust: { [k]: 7 } }).map((t, j) => mins(t) - mins(base[j])), base.map((_, j) => j === i ? 7 : 0)));
  const same = HIGH_LATITUDE.map(([h]) => shown('2030-06-21', { highLatitude: h }).join());
  assert.equal(new Set(same).size, 1); // what the app says: no effect with Moonsighting
  assert.ok(new Set(HIGH_LATITUDE.map(([h]) => shown('2030-06-21', { method: 'MuslimWorldLeague', highLatitude: h }).join())).size > 1);
  assert.ok(new Set(SHAFAQ.map(([x]) => shown('2030-06-21', { shafaq: x })[5])).size > 1);
  assert.notDeepEqual(shown('2030-01-15', { method: 'Other', fajrAngle: 12, ishaAngle: 12 }), shown('2030-01-15', { method: 'Other', fajrAngle: 18, ishaAngle: 18 }));
  for (const bad of [null, 5, 'x', { method: 'constructor', adjust: null }, { adjust: { fajr: 'x', isha: 9999 }, fajrAngle: NaN }]) assert.deepEqual(readSettings(bad), readSettings());
});
test('the day starts at 03:00, or at Fajr in the weeks it comes earlier', () => {
  const fajr = timesFor('2016-07-01').fajr; assert.equal(showTime(fajr), '02:51');
  assert.equal(lifeDay(new Date(fajr - 1000)), '2016-06-30'); assert.equal(lifeDay(fajr), '2016-07-01');
  for (const [now, day] of [['2030-01-10T00:00', '2030-01-09'], ['2030-01-10T02:59', '2030-01-09'], ['2030-01-10T03:00', '2030-01-10'], ['2030-01-09T23:59', '2030-01-09']]) assert.equal(lifeDay(at(now)), day, now);
  // clock-change nights, in real time
  for (const [now, day] of [['2030-03-31T00:59:00Z', '2030-03-30'], ['2030-03-31T01:00:00Z', '2030-03-30'], ['2030-03-31T01:59:00Z', '2030-03-30'], ['2030-03-31T02:00:00Z', '2030-03-31'],
    ['2030-10-27T00:30:00Z', '2030-10-26'], ['2030-10-27T01:30:00Z', '2030-10-26'], ['2030-10-27T02:59:00Z', '2030-10-26'], ['2030-10-27T03:00:00Z', '2030-10-27']]) assert.equal(lifeDay(at(now)), day, now);
  // the day only ever moves forward, one at a time, through a whole year
  let last = lifeDay(at('2030-01-01T12:00:00Z'));
  for (let t = +at('2030-01-01T12:00:00Z'); t < +at('2031-01-01T12:00:00Z'); t += 15 * 6e4) { const d = lifeDay(new Date(t)); assert.ok(d === last || d === addDays(last, 1), `${last} to ${d}`); last = d; }
});
test('next prayer, from any time of day', () => {
  const next = s => { const n = nextPrayer(at(s)); return [n.id, londonDay(n.at)]; };
  assert.deepEqual(next('2030-01-10T12:00'), ['dhuhr', '2030-01-10']); assert.deepEqual(next('2030-01-10T07:00'), ['dhuhr', '2030-01-10']);
  assert.deepEqual(next('2030-01-10T23:00'), ['fajr', '2030-01-11']); assert.deepEqual(next('2030-01-11T00:30'), ['fajr', '2030-01-11']); assert.deepEqual(next('2030-12-31T23:30'), ['fajr', '2031-01-01']);
  const t = timesFor('2030-01-10').asr; assert.equal(nextPrayer(t).id, 'maghrib');
});
test('a phone in another time zone still shows London times', () => {
  const here = shown('2030-05-15'), now = at('2030-05-15T12:00:00Z'); assert.equal(onLondonTime(now), true);
  for (const tz of ['Asia/Riyadh', 'America/Los_Angeles', 'Pacific/Auckland']) { process.env.TZ = tz; assert.deepEqual(shown('2030-05-15'), here, tz); assert.equal(onLondonTime(now), false); }
  process.env.TZ = 'Asia/Riyadh'; assert.equal(lifeDay(at('2016-07-01T02:55')), '2016-06-30'); // London's Fajr isn't used there
  process.env.TZ = 'Europe/London';
});

// ---- streaks. day('2030-01-01', 'jjjjj') logs five prayers, a page and hifz ----
const P = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'], CODE = { j: 'jamaat', o: 'ontime', l: 'late', m: 'missed', u: 'madeup' };
const sal = (date, prayer, status, more) => ({ id: `${date}|${prayer}`, date, prayer, status, ...more });
function log(days) {
  const out = { salah: [], quran: [], ticks: [] };
  for (const [date, codes = 'ooooo', { pages = 1, hifz = 'new' } = {}] of days) {
    [...codes].forEach((c, i) => c !== '-' && out.salah.push(sal(date, P[i], CODE[c])));
    if (pages) out.quran.push({ id: `${date}|read|none`, date, kind: 'read', pages, khatmId: null });
    if (hifz) out.ticks.push({ id: `${date}|hifz`, date, item: 'hifz', value: 1, kind: hifz });
  }
  return out;
}
const run = (from, n) => Array.from({ length: n }, (_, i) => [addDays(from, i)]);
const st = (days, today) => { const s = streak(byDay(log(days)), today); return [s.current, s.best]; };

test('core streak: five salah, a page and hifz. Late counts, missed breaks it', () => {
  assert.deepEqual(st([], '2030-01-05'), [0, 0]);
  assert.deepEqual(st(run('2030-01-01', 4), '2030-01-05'), [4, 4]); // today not done yet: still standing
  assert.deepEqual(st(run('2030-01-01', 5), '2030-01-05'), [5, 5]);
  assert.deepEqual(st([['2030-01-04', 'jolol'], ['2030-01-05', 'lllll']], '2030-01-05'), [2, 2]);
  assert.deepEqual(st([...run('2030-01-01', 3), ['2030-01-04', 'oomoo'], ['2030-01-05']], '2030-01-05'), [1, 3]);
  assert.deepEqual(st([['2030-01-04', 'ooooo', { pages: 0 }], ['2030-01-05']], '2030-01-05'), [1, 1]);
  assert.deepEqual(st([['2030-01-04', 'ooooo', { hifz: null }], ['2030-01-05']], '2030-01-05'), [1, 1]);
  assert.deepEqual(st([['2030-01-04', 'ooooo', { hifz: 'revision' }], ['2030-01-05']], '2030-01-05'), [2, 2]); // a revision day counts as hifz done
  assert.deepEqual(st([...run('2030-01-01', 4), ['2030-01-05', 'm----']], '2030-01-05'), [0, 4]); // a miss today breaks it at once
  assert.deepEqual(st([...run('2030-01-01', 4), ['2030-01-05', 'm----']], '2030-01-06'), [0, 4]);
});
test('a made-up prayer clears the list but doesn’t rebuild the streak', () => {
  const days = [...run('2030-01-01', 3), ['2030-01-04', 'ooooo'], ['2030-01-05']], l = log(days), i = l.salah.findIndex(s => s.id === '2030-01-04|asr');
  const see = () => { const s = streak(byDay(l), '2030-01-06'); return [s.current, s.best, s.waiting, toMakeUp(l.salah).length, madeUp(l.salah).length]; };
  assert.deepEqual(see(), [5, 5, null, 0, 0]);
  l.salah[i] = { ...setStatus(l.salah[i], { date: '2030-01-04', prayer: 'asr', status: 'missed', today: '2030-01-04' }), reason: 'Fake reason' }; assert.deepEqual(see(), [1, 3, null, 1, 0]);
  l.salah[i] = setStatus(l.salah[i], { date: '2030-01-04', prayer: 'asr', status: 'madeup', today: '2030-01-06' }); assert.deepEqual(see(), [1, 3, null, 0, 1]);
  assert.deepEqual([l.salah[i].madeUpOn, l.salah[i].reason], ['2030-01-06', 'Fake reason']);
  assert.equal(setStatus(l.salah[i], { date: '2030-01-04', prayer: 'asr', status: 'madeup', today: '2030-01-09' }).madeUpOn, '2030-01-06'); // a second tap keeps the day
  l.salah[i] = setStatus(l.salah[i], { date: '2030-01-04', prayer: 'asr', status: 'missed', today: '2030-01-06' }); assert.deepEqual(see(), [1, 3, null, 1, 0]); // undo
  l.salah[i] = setStatus(l.salah[i], { date: '2030-01-04', prayer: 'asr', status: 'late', today: '2030-01-06' }); assert.deepEqual(see(), [5, 5, null, 0, 0]); // logged wrongly: fixed
});
test('missed days: not logged isn’t the same as missed', () => {
  const s = (days, today) => streak(byDay(log(days)), today), good = run('2030-01-01', 3);
  assert.deepEqual(s(good, '2030-01-05').waiting, { day: '2030-01-04', streak: 3, missing: ['Fajr', 'Dhuhr', 'Asr', 'Maghrib', 'Isha', 'Quran page', 'hifz'] });
  assert.deepEqual(s([...good, ['2030-01-04', 'oooo-']], '2030-01-05').waiting, { day: '2030-01-04', streak: 3, missing: ['Isha'] });
  assert.equal(s([...good, ['2030-01-04', 'ooom-']], '2030-01-05').waiting, null); // missed: nothing to save
  assert.deepEqual([s(good, '2030-01-05').current, s([...good, ['2030-01-04']], '2030-01-05').current], [0, 4]); // filling it in brings it back
  assert.deepEqual([s(good, '2030-01-06').current, s(good, '2030-01-06').waiting, s(good, '2030-02-20').best], [0, null, 3]); // two days or more away
  assert.equal(s(run('2030-01-01', 30), '2030-01-10').best, 10); // days that haven't come don't count
});
test('streaks run straight through both clock changes, a leap day and new year', () => {
  for (const [from, n] of [['2030-03-28', 7], ['2030-10-24', 7], ['2028-02-27', 5], ['2029-12-29', 6]]) assert.deepEqual(st(run(from, n), addDays(from, n - 1)), [n, n], from);
  // logging at 00:30 and at 02:30 on each clock-change night still belongs to the evening before
  for (const [times, day] of [[['2030-03-31T00:30:00Z', '2030-03-31T01:30:00Z'], '2030-03-30'], [['2030-10-26T23:30:00Z', '2030-10-27T02:30:00Z'], '2030-10-26']]) for (const t of times) {
    const isha = lifeDay(at(t)), l = log([...run(addDays(day, -2), 2), [day, 'oooo-']]); assert.equal(isha, day);
    l.salah.push(sal(isha, 'isha', 'ontime')); assert.equal(streak(byDay(l), isha).current, 3);
  }
});
test('mosque, sunnah and witr add to the score and never touch the streak', () => {
  const l = log(run('2030-01-01', 2)), base = streak(byDay(l), '2030-01-02'), d = () => byDay(l).get('2030-01-02');
  assert.deepEqual(score(d()), { total: 0, parts: [] }); assert.equal(score(undefined).total, 0);
  l.salah.push(sal('2030-01-02', 'witr', 'missed')); assert.deepEqual(streak(byDay(l), '2030-01-02'), base); assert.equal(complete(d()), true); assert.equal(score(d()).total, 0);
  l.salah.at(-1).status = 'ontime'; l.salah.find(s => s.id === '2030-01-02|isha').mosque = true; l.salah.find(s => s.id === '2030-01-02|fajr').status = 'jamaat';
  l.ticks.push({ date: '2030-01-02', item: 'sunnah|fajr-before', value: 2 }, { date: '2030-01-02', item: 'sunnah|dhuhr-before', value: 0 }); l.quran[1].pages = 3; l.quran.push({ date: '2030-01-02', kind: 'listen', what: 'Fake' });
  assert.deepEqual(score(d()), { total: 7, parts: [['Jamaat', 1], ['Mosque', 1], ['Sunnah', 1], ['Witr', 1], ['Extra pages', 2], ['Listening', 1]] });
  assert.deepEqual(streak(byDay(l), '2030-01-02'), base);
  assert.equal(SUNNAH.reduce((n, s) => n + s[2], 0), 12);
  const m = log([['2030-01-02', 'momoo']]); m.salah.forEach(s => { s.mosque = true; }); assert.equal(complete(byDay(m).get('2030-01-02')), false); assert.equal(score(byDay(m).get('2030-01-02')).parts[0][1], 3);
});
test('make-up list: in order, witr included. Days not logged are listed apart', () => {
  const s = [sal('2030-01-02', 'witr', 'missed'), sal('2030-01-02', 'asr', 'missed'), sal('2030-01-01', 'isha', 'missed'), sal('2030-01-02', 'fajr', 'madeup', { madeUpOn: '2030-01-03' }), sal('2030-01-02', 'dhuhr', 'late')];
  assert.deepEqual(toMakeUp(s).map(x => x.id), ['2030-01-01|isha', '2030-01-02|asr', '2030-01-02|witr']);
  assert.deepEqual(notLogged(s, '2030-01-04').map(g => [g.day, g.names.length]), [['2030-01-03', 6], ['2030-01-02', 2], ['2030-01-01', 4]]); // witr isn't asked for before its first log
  assert.deepEqual(notLogged([], '2030-01-04'), []); assert.equal(notLogged(s, '2030-06-01').length, 30);
});
test('khatm: progress from daily pages, pace, and "I’m on page"', () => {
  const k = { id: 'k', startPage: 1, totalPages: 100, startDate: '2030-01-01', targetDate: '2030-01-10' }, r = (date, pages, khatmId = 'k') => ({ date, pages, khatmId, kind: 'read' });
  const logs = [r('2030-01-01', 10), r('2030-01-02', 5), r('2030-01-02', 50, 'old'), { date: '2030-01-02', kind: 'listen' }];
  assert.deepEqual(khatm(k, logs, '2030-01-02'), { done: 15, left: 85, percent: 15, perDay: 10, overdue: false }); // 90 left at the start of the day, 9 days
  assert.deepEqual(khatm({ ...k, startPage: 41 }, logs, '2030-01-02').done, 55); assert.equal(khatm(k, logs, '2030-01-11').overdue, true);
  assert.deepEqual([khatm(k, [r('2030-01-01', 500)], '2030-01-02').done, khatm(k, [r('2030-01-01', 500)], '2030-01-02').left], [100, 0]);
  assert.equal(pagesUpTo(k, logs, '2030-01-02', 30), 20); assert.equal(pagesUpTo(k, logs, '2030-01-03', 15), 0);
  for (const bad of [9, 0, 101, 1.5, NaN]) assert.throws(() => pagesUpTo(k, logs, '2030-01-02', bad), /page/);
  assert.equal(addPages(null, '2030-01-01', k, -1).pages, 0); assert.equal(addPages({ pages: 4 }, '2030-01-01', k, 3, 5).pages, 5); assert.equal(addPages(null, '2030-01-01', null, 1).khatmId, null);
});
