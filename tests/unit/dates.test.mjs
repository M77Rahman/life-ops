process.env.TZ = 'Europe/London';
import test from 'node:test';
import assert from 'node:assert/strict';
import { isDay, isTime, localDay, addDays, daysBetween, weekday, mondayOf, appDay } from '../../js/core/dates.js';
import { backupDue } from '../../js/core/backup.js';
import { waitAfter, newRecoveryCode, lock } from '../../js/core/lock.js';

test('only real dates and times pass', () => {
  for (const d of ['2030-02-30', '2030-13-01', '2031-02-29', '30-1-1', '', null, 20300101]) assert.equal(isDay(d), false, String(d));
  assert.ok(isDay('2032-02-29'));
  assert.ok(isTime('23:59')); assert.ok(!isTime('24:00')); assert.ok(!isTime('7:30'));
});

test('day sums cross both UK clock changes, year ends and leap days', () => {
  assert.equal(addDays('2030-03-30', 1), '2030-03-31'); // clocks go forward on the 31st
  assert.equal(addDays('2030-03-31', 1), '2030-04-01');
  assert.equal(addDays('2030-10-26', 1), '2030-10-27'); // clocks go back on the 27th
  assert.equal(addDays('2030-10-27', 1), '2030-10-28');
  assert.equal(daysBetween('2030-03-01', '2030-04-01'), 31);
  assert.equal(daysBetween('2030-10-01', '2030-11-01'), 31);
  assert.equal(addDays('2030-12-31', 1), '2031-01-01');
  assert.equal(addDays('2032-02-28', 1), '2032-02-29');
  let d = '2029-12-31';
  for (let i = 1; i <= 800; i++) { const n = addDays(d, 1); assert.equal(daysBetween('2029-12-31', n), i); d = n; }
});

test('weeks start on Monday', () => {
  assert.equal(weekday('2030-01-06'), 0);
  assert.equal(mondayOf('2030-01-06'), '2029-12-31');
  assert.equal(mondayOf('2030-01-07'), '2030-01-07');
});

const at = s => new Date(s); // no zone: read as London time
test('a tap after midnight counts for the day before, until 03:00', () => {
  assert.equal(appDay(at('2030-01-10T23:59:59')), '2030-01-10');
  assert.equal(appDay(at('2030-01-11T00:00:00')), '2030-01-10');
  assert.equal(appDay(at('2030-01-11T00:30:00')), '2030-01-10');
  assert.equal(appDay(at('2030-01-11T02:59:59')), '2030-01-10');
  assert.equal(appDay(at('2030-01-11T03:00:00')), '2030-01-11');
  assert.equal(appDay(at('2030-01-01T01:00:00')), '2029-12-31');
});
test('Fajr starts the new day when it comes before 03:00', () => {
  const fajr = at('2030-06-21T02:40:00');
  assert.equal(appDay(at('2030-06-21T02:39:00'), { fajr }), '2030-06-20');
  assert.equal(appDay(at('2030-06-21T02:40:00'), { fajr }), '2030-06-21');
  assert.equal(appDay(at('2030-01-11T04:00:00'), { fajr: at('2030-01-11T06:10:00') }), '2030-01-11');
});
test('the day boundary holds on clock-change nights', () => {
  assert.equal(appDay(at('2030-03-31T00:59:00Z')), '2030-03-30'); // 00:59
  assert.equal(appDay(at('2030-03-31T01:00:00Z')), '2030-03-30'); // jumps to 02:00
  assert.equal(appDay(at('2030-03-31T02:00:00Z')), '2030-03-31'); // 03:00
  assert.equal(appDay(at('2030-10-27T00:30:00Z')), '2030-10-26'); // first 01:30
  assert.equal(appDay(at('2030-10-27T01:30:00Z')), '2030-10-26'); // second 01:30
  assert.equal(appDay(at('2030-10-27T03:00:00Z')), '2030-10-27');
  assert.equal(localDay(at('2030-06-30T23:30:00Z')), '2030-07-01'); // summer time, already tomorrow
});

test('backup reminder: weekly, by calendar day, and quiet when there is nothing to lose', () => {
  const now = at('2030-04-02T09:00:00');
  assert.equal(backupDue(null, false, now), false);
  assert.equal(backupDue(null, true, now), true);
  assert.equal(backupDue(at('2030-03-27T23:50:00').toISOString(), true, now), false);
  assert.equal(backupDue(at('2030-03-26T23:50:00').toISOString(), true, now), true); // across the clock change
  assert.equal(backupDue(at('2030-02-01T09:00:00').toISOString(), true, now), true);
});

test('passcode waits grow, and recovery codes are well formed', () => {
  assert.deepEqual([1, 4, 5, 6, 7, 30].map(waitAfter), [0, 0, 30000, 60000, 120000, 3600000]);
  const codes = new Set(Array.from({ length: 200 }, newRecoveryCode));
  assert.equal(codes.size, 200);
  for (const c of codes) assert.match(c, /^([2-9A-HJKMNP-TV-Z]{4}-){3}[2-9A-HJKMNP-TV-Z]{4}$/);
});
test('the lock closes after the chosen time away, not before', () => {
  Object.assign(lock, { record: { autoLockMinutes: 1 }, open: true });
  lock.onHide(0); lock.onShow(59999); assert.equal(lock.locked, false);
  lock.onHide(0); lock.onShow(60000); assert.equal(lock.locked, true);
  Object.assign(lock, { record: { autoLockMinutes: 0 }, open: true });
  lock.onHide(5); lock.onShow(5); assert.equal(lock.locked, true);
  Object.assign(lock, { record: null, open: false });
});
