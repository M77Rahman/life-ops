// Wake times, the night checklist, day templates and hours in bed. Everything is made up.
process.env.TZ = 'Europe/London';
import test from 'node:test';
import assert from 'node:assert/strict';
import { showTime, timesFor } from '../../js/core/prayer.js';
import { addDays } from '../../js/core/dates.js';
import { TIMES, readTimes, wake, night, fromTemplate, changedByHand, withTimes, nightOf, upDay, inBed, hours, averageNights, sleepTimes, moment } from '../../js/logic/routine.js';

const iso = t => new Date(t).toISOString(), H = 36e5;

test('winter: up 35 minutes before sunrise', () => {
  const w = wake('2030-12-21', null, TIMES); assert.deepEqual(w, { up: '07:29', fajr: null, sunrise: '08:04', must: false });
  assert.deepEqual([wake('2030-02-01', null, TIMES).up, wake('2030-11-15', null, TIMES).up], ['07:04', '06:43']);
});

test('summer: pray Fajr, sleep again, and get up at the template’s time', () => {
  assert.deepEqual(wake('2030-06-21', null, TIMES), { up: '08:30', fajr: '04:08', sunrise: '04:43', must: false });
  assert.equal(wake('2030-06-21', { getUp: '09:00' }, TIMES).up, '09:00'); assert.equal(wake('2030-06-21', { getUp: '08:00' }, TIMES).up, '08:00');
  assert.ok(wake('2030-06-21', null, TIMES).fajr > showTime(timesFor('2030-06-21').fajr)); // inside Fajr time
});

test('“must be up by” wins in every season, but never makes you later', () => {
  const early = { mustBeUpBy: '06:00', getUp: '08:30' }, late = { mustBeUpBy: '10:00', getUp: '08:30' };
  assert.deepEqual(wake('2030-12-21', early, TIMES), { up: '06:00', fajr: null, sunrise: '08:04', must: true }); assert.equal(wake('2030-12-21', late, TIMES).up, '07:29');
  assert.deepEqual(wake('2030-06-21', early, TIMES), { up: '06:00', fajr: '04:08', sunrise: '04:43', must: true }); assert.equal(wake('2030-06-21', late, TIMES).up, '08:30');
  assert.deepEqual(wake('2030-06-21', { mustBeUpBy: '03:45' }, TIMES), { up: '03:45', fajr: null, sunrise: '04:43', must: true }); // before the Fajr alarm: no going back to sleep
});

test('the 05:30 line is exact, and can be changed', () => {
  let first = null; for (let d = '2030-01-01'; !first; d = addDays(d, 1)) if (wake(d, null, TIMES).fajr) first = d;
  assert.ok(wake(addDays(first, -1), null, TIMES).up >= '05:30' && wake(first, null, TIMES).fajr < '05:30', first); assert.equal(first.slice(0, 7), '2030-03');
  const at = wake(first, null, TIMES).fajr; assert.equal(wake(first, null, { ...TIMES, earliest: at }).fajr, null); // exactly on the line stays up
  assert.equal(wake('2030-06-21', null, { ...TIMES, earliest: '04:00' }).up, '04:08'); assert.equal(wake('2030-12-21', null, { ...TIMES, beforeSunrise: 60 }).up, '07:04');
});

test('both clock changes: the clock time jumps with them', () => {
  const sat = wake('2030-03-30', null, TIMES), sun = wake('2030-03-31', null, TIMES); // clocks go forward on the 31st
  assert.ok(sat.fajr && sat.fajr < '05:30' && sat.up === '08:30'); assert.equal(sun.fajr, null); assert.ok(sun.up >= '06:00' && sun.up < '06:10', sun.up);
  const a = wake('2030-10-26', null, TIMES), b = wake('2030-10-27', null, TIMES); assert.deepEqual([a.fajr, b.fajr], [null, null]); assert.ok(a.up > '07:00' && b.up < '06:15', `${a.up} ${b.up}`);
});

test('night checklist: 22:15 and asleep by 23:00, both later when Isha is late', () => {
  const show = n => [showTime(n.from), showTime(n.asleep), n.late]; assert.deepEqual(show(night('2030-12-21', TIMES)), ['22:15', '23:00', false]);
  const n = night('2030-06-21', TIMES), isha = timesFor('2030-06-21').isha; assert.ok(n.late && +n.from === +isha && n.asleep - n.from === 45 * 60000, show(n).join());
  const pinned = night('2030-12-21', TIMES, { adjust: { isha: 0 }, method: 'MoonsightingCommittee' }); assert.equal(pinned.late, false);
  for (const d of ['2030-03-31', '2030-10-27']) assert.deepEqual(show(night(d, TIMES)), ['22:15', '23:00', false], d);
  const late = night('2030-12-31', { ...TIMES, checklist: '23:30', asleep: '00:15' }); assert.deepEqual([showTime(late.asleep), late.asleep - late.from], ['00:15', 45 * 60000]); // over midnight and new year
});

test('settings: anything missing or damaged falls back', () => {
  assert.deepEqual(readTimes(null), TIMES); assert.deepEqual(readTimes({ earliest: '25:00', beforeSunrise: -3, asleep: '23:30' }), { ...TIMES, asleep: '23:30' });
});

test('templates: a planned day is a copy, and only hand-made changes ask first', () => {
  const t = { id: 't', name: 'Fake shift', kind: 'work', mustBeUpBy: '06:00', blocks: [{ start: '09:00', end: '10:00', title: 'Fake' }] }, p = fromTemplate(t);
  assert.deepEqual([p.templateName, p.mustBeUpBy, p.getUp, p.blocks[0].title], ['Fake shift', '06:00', null, 'Fake']); assert.ok(p.blocks[0].id);
  assert.deepEqual([changedByHand(p, [t]), changedByHand(null, [t]), changedByHand({ blocks: [] }, [t])], [false, false, false]);
  assert.ok(changedByHand({ ...p, blocks: [{ ...p.blocks[0], title: 'Mine' }] }, [t])); assert.ok(changedByHand({ blocks: p.blocks }, [])); // made by hand, no template
  assert.equal(withTimes({ templateId: 't', blocks: [] }, [t]).mustBeUpBy, '06:00'); assert.equal(withTimes({ ...p, mustBeUpBy: null }, [t]).mustBeUpBy, null); assert.equal(withTimes(null, [t]), null);
});

test('a night belongs to the day you wake up, before and after midnight', () => {
  const n = t => nightOf(new Date(t)); assert.deepEqual([n('2030-06-03T22:50'), n('2030-06-04T00:20'), n('2030-06-04T03:30'), n('2030-12-31T23:00')], ['2030-06-04', '2030-06-04', '2030-06-04', '2031-01-01']);
  const s = [{ id: '2030-06-04', date: '2030-06-04', bed: iso('2030-06-03T23:00'), up: null }];
  assert.equal(upDay(s, new Date('2030-06-04T07:30')), '2030-06-04'); assert.equal(upDay([], new Date('2030-06-04T07:30')), '2030-06-04'); assert.equal(upDay(s, new Date('2030-06-05T07:30')), '2030-06-05'); // a forgotten night isn't closed a day late
});

test('hours in bed are real hours when the clocks change', () => {
  const t = (d, bed, up) => hours(inBed(sleepTimes(d, bed, up))); assert.equal(t('2030-06-04', '23:00', '07:00'), '8 hr');
  assert.equal(t('2030-03-31', '23:00', '07:00'), '7 hr'); assert.equal(t('2030-10-27', '23:00', '07:00'), '9 hr'); assert.equal(t('2030-06-04', '00:30', '07:15'), '6 hr 45 min');
  assert.equal(inBed(sleepTimes('2030-06-04', '08:00', '07:00')), null); assert.equal(inBed({ bed: iso('2030-06-03T23:00') }), null);
  const old = { bed: '2030-10-27T01:30:00.000Z', up: null }; assert.equal(sleepTimes('2030-10-27', '01:30', '07:00', old).bed, old.bed); // the second 01:30 keeps its moment
});

test('weekly average: the last 7 nights, only whole ones', () => {
  const s = (d, h) => ({ id: d, date: d, bed: iso(`${addDays(d, -1)}T23:00`), up: h && new Date(+new Date(`${addDays(d, -1)}T23:00`) + h * H).toISOString() });
  const l = [s('2030-06-10', 8), s('2030-06-09', 6), s('2030-06-08', null), s('2030-06-04', 7), s('2030-06-03', 2)];
  assert.deepEqual(averageNights(l, '2030-06-10'), { nights: 3, ms: 7 * H }); assert.deepEqual(averageNights(l, '2030-06-03'), { nights: 1, ms: 2 * H }); assert.equal(averageNights([], '2030-06-10').ms, null);
});

test('what Today offers, hour by hour', () => {
  const day = '2030-12-10', tonight = night(day, TIMES), on = (t, s = []) => moment(new Date(t), s, tonight), bed = { id: '2030-12-11', date: '2030-12-11', bed: iso('2030-12-10T23:00'), up: null }, up = { id: day, date: day, bed: null, up: iso(`${day}T07:30`) };
  assert.deepEqual([on(`${day}T07:30`), on(`${day}T07:40`, [up]), on(`${day}T15:00`), on(`${day}T22:14`, [up]), on(`${day}T22:15`, [up]), on('2030-12-11T00:30', [up])], ['up', null, null, null, 'night', 'night']);
  assert.deepEqual([on(`${day}T23:05`, [up, bed]), on('2030-12-11T01:30', [up, bed]), on('2030-12-11T04:00', [up, bed]), on('2030-12-11T07:30', [up, { ...bed, up: iso('2030-12-11T07:20') }])], ['asleep', 'asleep', 'up', null]);
});
