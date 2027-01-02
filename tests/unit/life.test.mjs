process.env.TZ = 'Europe/London';
// Life: countdowns, warnings, money a plan needs, Islamic dates, passports, people and the timeline.
// Every plan, person, date and amount is made up. Islamic dates are checked against two other copies of the calendar.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../../js/logic/life.js';
import * as H from '../../js/logic/hijri.js';
import { countdown } from '../../js/logic/day.js';
import { addDays, daysBetween } from '../../js/core/dates.js';
import { lifeDay } from '../../js/core/prayer.js';

const date = (id, day, o = {}) => ({ id, title: id, date: day, endDate: null, kind: 'event', expected: false, ...o });
const plan = (id, o = {}) => ({ id, title: id, status: 'planned', month: null, start: null, end: null, cost: null, paid: 0, potId: null, docs: [], createdAt: '2030-01-01', ...o });
const OFF = Object.fromEntries(H.OCCASIONS.map(o => [o.id, false])), data = o => ({ dates: [], plans: [], seasons: [], on: OFF, ...o });
const names = l => l.map(x => x.title);

// ---- countdowns and warnings ----
// Opens the app every day from 40 days before to the day itself, and taps "Got it" on each warning.
const warned = (target, { tap = () => true, open = () => true } = {}) => {
  const out = []; let seen = {};
  for (let n = 40; n >= -1; n--) { const today = addDays(target, -n); if (!open(n)) continue; for (const x of L.warnings(data({ dates: [date('x', target)] }), seen, today)) { out.push(n); if (tap(n)) seen = L.markSeen(seen, x, today); } }
  return out;
};
const EDGES = ['2030-03-31', '2030-04-01', '2030-10-27', '2030-10-28', '2028-02-29', '2028-03-01', '2030-03-01', '2031-01-01', '2030-12-31', '2029-01-01', '2030-06-15'];
test('warnings come exactly 30, 7 and 1 day before, and on the day, over clock changes, leap years and year end', () => {
  for (const d of EDGES) assert.deepEqual(warned(d), [30, 7, 1, 0], d);
  assert.deepEqual([-1, 0, 1, 2, 7, 8, 30, 31].map(L.stage), [null, 0, 1, 7, 7, 30, 30, null]);
});
test('a warning waits for you: days the app wasn’t opened don’t lose one, and it stays until "Got it"', () => {
  assert.deepEqual(warned('2030-03-31', { open: n => n !== 30 && n !== 29 }), [28, 7, 1, 0]); assert.deepEqual(warned('2031-01-01', { open: n => n < 5 }), [4, 1, 0]); assert.deepEqual(warned('2031-01-01', { open: n => n > 30 || n < 0 }), []);
  assert.deepEqual(warned('2028-03-01', { tap: n => n !== 30 && n !== 29 }), [30, 29, 28, 7, 1, 0]); assert.equal(warned('2030-06-15', { tap: () => false }).length, 31);
});
test('moving a date warns again, and old answers are cleared out', () => {
  const x = L.warnings(data({ dates: [date('x', '2030-06-20')] }), {}, '2030-06-15')[0], seen = L.markSeen({ old: { stage: 1, date: '2030-06-14' }, now: { stage: 1, date: '2030-06-15' } }, x, '2030-06-15');
  assert.deepEqual(Object.keys(seen).sort(), ['date|x|2030-06-20', 'now']); assert.equal(L.warnings(data({ dates: [date('x', '2030-06-20')] }), seen, '2030-06-16').length, 0); assert.equal(L.warnings(data({ dates: [date('x', '2030-06-21')] }), seen, '2030-06-16').length, 1);
});
test('countdowns and warnings turn over at 03:00 with the app’s day, clock-change nights included', () => {
  const at = (iso, target) => { const t = lifeDay(new Date(iso)); return [countdown({ date: target }, t), L.warnings(data({ dates: [date('x', target)] }), {}, t).map(x => x.stage)[0] ?? null]; };
  // An ordinary night, into the day before.
  assert.deepEqual(['2030-11-09T23:59:59', '2030-11-10T00:00', '2030-11-10T02:59', '2030-11-10T03:00'].map(t => at(t, '2030-11-11')), [['2 days', 7], ['2 days', 7], ['2 days', 7], ['Tomorrow', 1]]);
  // Clocks go forward at 01:00 on 31 March 2030, and back at 02:00 on 27 October.
  assert.deepEqual(['2030-03-30T23:30:00Z', '2030-03-31T00:59:00Z', '2030-03-31T01:01:00Z', '2030-03-31T01:59:00Z', '2030-03-31T02:00:00Z'].map(t => at(t, '2030-04-07')), [['8 days', 30], ['8 days', 30], ['8 days', 30], ['8 days', 30], ['7 days', 7]]);
  assert.deepEqual(['2030-10-26T23:30:00Z', '2030-10-27T00:30:00Z', '2030-10-27T01:30:00Z', '2030-10-27T02:59:00Z', '2030-10-27T03:00:00Z'].map(t => at(t, '2030-10-28')), [['2 days', 7], ['2 days', 7], ['2 days', 7], ['2 days', 7], ['Tomorrow', 1]]);
  // New Year, and 29 February.
  assert.deepEqual(['2030-12-31T23:59', '2031-01-01T02:59', '2031-01-01T03:00'].map(t => at(t, '2031-01-01')), [['Tomorrow', 1], ['Tomorrow', 1], ['Today', 0]]);
  assert.deepEqual(['2028-02-28T12:00', '2028-02-29T12:00', '2029-02-28T12:00'].map(t => at(t, `${t.slice(0, 4)}-03-01`)), [['2 days', 7], ['Tomorrow', 1], ['Tomorrow', 1]]);
});
test('counting days is right from any day to any other, for four years', () => { for (let n = 0, day = '2027-12-25'; n < 1500; n++, day = addDays(day, 1)) { assert.equal(countdown({ date: day }, '2027-12-25'), n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n.toLocaleString('en-GB')} days`); } });

test('birthdays and yearly dates come round every year, 29 February included', () => {
  const next = (d, today) => L.nextUp(data({ dates: [d] }), today).map(x => x.date), b = date('b', '1996-02-29', { kind: 'birthday' });
  assert.deepEqual(['2027-12-31', '2028-02-28', '2028-02-29', '2028-03-01', '2029-02-28', '2029-03-01'].map(t => next(b, t)[0]), ['2028-02-29', '2028-02-29', '2028-02-29', '2029-02-28', '2029-02-28', '2030-02-28']);
  assert.equal(next(b, '2028-01-01').length, 1); // listed once, not once for every year
  assert.deepEqual([next(date('n', '2001-01-01', { kind: 'birthday' }), '2030-12-31'), next(date('y', '2031-05-01', { yearly: true }), '2030-01-01'), next(date('e', '2029-05-01'), '2030-01-01')], [['2031-01-01'], ['2031-05-01'], []]);
  const over = date('o', '2029-12-30', { endDate: '2030-01-02', yearly: true }); assert.deepEqual(L.days(over, '2031-01-01', '2031-12-31').map(x => [x.date, x.endDate]), [['2030-12-30', '2031-01-02'], ['2031-12-30', '2032-01-02']]);
  assert.deepEqual(warned('2030-06-15').length, 4); const seen = {}, w = t => L.warnings(data({ dates: [b] }), seen, t).map(x => [x.date, x.stage]); assert.deepEqual([w('2029-02-21'), w('2029-02-28'), w('2029-03-01')], [[['2029-02-28', 7]], [['2029-02-28', 0]], []]);
});

test('next up: what happens next, never ideas, things to book or passports', () => {
  const d = data({ dates: [date('trip day', '2030-06-20'), date('on', '2030-06-10', { endDate: '2030-06-16' }), date('past', '2030-06-14'), date('pass', '2030-06-16', { kind: 'passport' })], plans: [plan('idea', { status: 'idea', start: '2030-06-16' }), plan('booked', { status: 'booked', start: '2030-06-18' }), plan('done', { status: 'done', start: '2030-06-17' }), plan('later', { start: '2030-07-01', bookBy: '2030-06-16' }), plan('month', { month: '2030-06' })], seasons: [{ id: 'u', kind: 'umrah', start: '2030-06-19', end: '2030-06-25', expected: false }] });
  assert.deepEqual(L.nextUp(d, '2030-06-15', 9).map(x => [x.title, countdown(x, '2030-06-15')]), [['on', 'On now'], ['booked', '3 days'], ['Umrah', '4 days'], ['trip day', '5 days'], ['later', '16 days']]); assert.equal(L.nextUp(d, '2030-06-15').length, 3); assert.deepEqual(L.nextUp(data({}), '2030-06-15'), []);
  const u = o => names(L.nextUp(data({ seasons: d.seasons, ...o }), '2030-06-15')); assert.deepEqual([u({ dates: [date('My Umrah', '2030-06-19')] }), u({ plans: [plan('Umrah trip', { start: '2030-06-19' })] })], [['My Umrah'], ['Umrah trip']]); // one Umrah, not two
});
test('plans warn about starting and about booking, until they’re booked', () => {
  const w = o => names(L.warnings(data({ plans: [plan('trip', { start: '2030-07-10', bookBy: '2030-06-20', ...o })] }), {}, '2030-06-15')); assert.deepEqual([w({}), w({ status: 'booked' }), w({ status: 'idea' }), w({ status: 'done' })], [['Book by: trip', 'trip'], ['trip'], ['Book by: trip'], []]);
  assert.deepEqual(names(L.warnings(data({ dates: [date('pass', '2030-06-20', { kind: 'passport' })] }), {}, '2030-06-15')), ['pass runs out']);
});

// ---- money a plan needs ----
const need = (o, pot = 0, today = '2030-01-15') => { const n = L.monthlyNeed(plan('p', o), pot, today); return [n.state, n.short, n.months, n.monthly]; };
test('monthly amount: this month up to the month before it starts, rounded up to the penny', () => {
  assert.deepEqual(need({ cost: 60000, month: '2030-07' }), ['saving', 60000, 6, 10000]); assert.deepEqual(need({ cost: 60000, start: '2030-07-31', month: '2030-07' }), ['saving', 60000, 6, 10000]); assert.deepEqual(need({ cost: 60000, paid: 10000, month: '2030-07' }, 20000), ['saving', 30000, 6, 5000]);
  assert.deepEqual(need({ cost: 10000, month: '2030-04' }), ['saving', 10000, 3, 3334]); assert.deepEqual(need({ cost: 1, month: '2030-12' }), ['saving', 1, 11, 1]);
  assert.deepEqual([need({ cost: 500, month: '2030-02' }), need({ cost: 500, month: '2030-01' }), need({ cost: 500, start: '2030-01-15', month: '2030-01' }), need({ cost: 500, month: '2031-01' }), need({ cost: 500, month: '2030' })].map(x => x[2]), [1, 1, 1, 12, 11]);
  assert.deepEqual([need({ cost: 500, month: '2031-01' }, 0, '2030-12-31'), need({ cost: 500, month: '2028-03' }, 0, '2028-02-29')].map(x => x[2]), [1, 1]); // year end and a leap day
  for (let c = 1; c < 400; c += 7) for (const m of ['2030-02', '2030-06', '2031-03']) { const [, short, months, each] = need({ cost: c, month: m }); assert.ok(each * months >= short && (each - 1) * months < short); } // never short, never a penny too much
});
test('monthly amount: a past date, a full pot, and nothing to go on', () => {
  assert.deepEqual([need({ cost: 500, start: '2030-01-14', month: '2030-01' }), need({ cost: 500, month: '2029-12' }), need({ cost: 500, month: '2029' })], [['past', 500, undefined, undefined], ['past', 500, undefined, undefined], ['past', 500, undefined, undefined]]);
  const full = ['covered', 0, undefined, 0]; assert.deepEqual([need({ cost: 500, month: '2030-07' }, 500), need({ cost: 500, month: '2030-07' }, 99999), need({ cost: 500, paid: 500 }), need({ cost: 0 }), need({ cost: 500, month: '2029-12' }, 500)], [full, full, full, full, full]); // full wins over a past date
  assert.deepEqual([need({}), need({ cost: 500 }), need({ cost: 500, month: '2030-07' }, -200)], [['no-cost', undefined, undefined, undefined], ['no-date', 500, undefined, undefined], ['saving', 500, 6, 84]]);
  assert.deepEqual(need({ cost: 600, start: '2030-07-10', bookBy: '2030-03-05', payBy: 'book' }), ['saving', 600, 2, 300]); assert.deepEqual(need({ cost: 600, start: '2030-07-10', bookBy: '2030-03-05' }), ['saving', 600, 6, 100]); assert.equal(need({ cost: 600, start: '2030-07-10', bookBy: '2030-01-14', payBy: 'book' })[0], 'past');
});
test('a pot shared by several plans is only counted once, the soonest first', () => {
  const pots = [{ id: 'a', name: 'Fake pot', amount: 1000 }, { id: 'b', name: 'Other', amount: 50 }], share = plans => Object.fromEntries([...L.potShares(plans, pots, '2030-01-15')].map(([k, v]) => [k, [v.amount, v.first]]));
  const two = [plan('late', { cost: 900, month: '2030-12', potId: 'a' }), plan('soon', { cost: 700, start: '2030-05-02', month: '2030-05', potId: 'a' }), plan('loose', { cost: 900, potId: 'a' })];
  assert.deepEqual(share(two), { soon: [700, []], late: [300, ['soon']], loose: [0, ['soon', 'late']] }); assert.equal(two.reduce((n, p) => n + (share(two)[p.id]?.[0] ?? 0), 0), 1000);
  assert.deepEqual(share([...two, plan('over', { cost: 800, start: '2030-01-10', potId: 'a' })]).over, [0, ['soon', 'late']]); // one that's gone by doesn't take money from one that's coming
  assert.deepEqual(share([plan('soon', { cost: 700, paid: 600, month: '2030-05', potId: 'a', status: 'done' }), plan('late', { cost: 900, month: '2030-12', potId: 'a' }), plan('none', { month: '2030-02', potId: 'a' }), plan('gone', { cost: 5, potId: 'x' })]), { late: [900, []], none: [0, []] });
  assert.deepEqual(share([plan('idea', { status: 'idea', cost: 900, month: '2030-02', potId: 'a' }), plan('real', { cost: 700, month: '2030-12', potId: 'a' })]), { real: [700, []], idea: [300, ['real']] }); // an idea never takes savings from a real plan
});

// ---- Islamic dates ----
test('Islamic dates match the Umm al-Qura calendar', () => {
  // Month starts from the hijridate package's own Umm al-Qura table, first, middle and last. All 648 months were compared with it when this was written.
  assert.deepEqual([[1446, 1], [1447, 10], [1450, 3], [1452, 9], [1475, 1], [1499, 12]].map(([y, m]) => H.fromHijri(y, m, 1)), ['2024-07-07', '2026-03-20', '2028-07-23', '2030-12-26', '2052-08-26', '2076-10-29']);
  // The browser's own Umm al-Qura calendar, over the years where both are known to be right.
  const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { timeZone: 'UTC', year: 'numeric', month: 'numeric', day: 'numeric' }); assert.equal(f.resolvedOptions().calendar, 'islamic-umalqura');
  for (let y = 1446; y <= 1449; y++) for (let m = 1; m <= 12; m++) for (const d of [1, 29]) { const p = Object.fromEntries(f.formatToParts(Date.parse(H.fromHijri(y, m, d))).map(x => [x.type, x.value])); assert.deepEqual([p.year, p.month, p.day], [y, m, d].map(String)); }
});
test('every Islamic year is 354 or 355 days, with months of 29 or 30 and no gaps', () => {
  assert.deepEqual(H.YEARS, [1446, 1500]); let long = 0;
  for (let y = 1446; y < 1500; y++) { const n = daysBetween(H.fromHijri(y, 1, 1), H.fromHijri(y + 1, 1, 1)); assert.ok(n === 354 || n === 355, `${y}: ${n}`); long += n === 355; for (let m = 1; m < 12; m++) assert.ok([29, 30].includes(daysBetween(H.fromHijri(y, m, 1), H.fromHijri(y, m + 1, 1)))); }
  assert.ok(long >= 18 && long <= 22, String(long)); // about 11 in 30
  assert.deepEqual([H.fromHijri(1445, 1, 1), H.fromHijri(1501, 1, 1)], [null, null]);
});
const occ = (o, from = '2031-06-01', to = '2032-07-01') => H.occasions({ dates: [], ...o }, from, to).list;
test('each one is an estimate until you say otherwise, and can be switched on or off', () => {
  const l = occ({}); assert.ok(l.length >= 4 && l.every(o => o.expected && o.by === 'sum' && o.date === o.estimate)); assert.deepEqual([...new Set(l.map(o => o.occasion))].sort(), ['adha', 'arafah', 'fitr', 'ramadan']);
  const at = id => l.find(o => o.occasion === id).date; assert.equal(daysBetween(at('arafah'), at('adha')), 1); assert.ok([29, 30].includes(daysBetween(at('ramadan'), at('fitr'))));
  assert.deepEqual(occ({ on: { ...OFF, ashura: true } }).map(o => [o.occasion, o.hijri.slice(0, 11)]), [['ashura', '10 Muharram']]); assert.deepEqual(occ({ on: OFF }), []);
});
test('a date you set takes the estimate’s place, and only for that year', () => {
  const e = occ({}).find(o => o.occasion === 'fitr'), mine = (title, n, o = {}) => date('mine', addDays(e.date, n), { title, kind: 'islamic', expected: true, ...o }), fitr = d => occ({ dates: [d] }).filter(o => o.occasion === 'fitr').map(o => [o.date, o.by, o.expected]);
  for (const [title, o] of [['Eid al-Fitr', {}], ['Eid al-Fitr', { kind: 'event' }], ['eid ul fitr', {}], ['Set on the Islamic dates page', { occasion: 'fitr' }]]) assert.deepEqual(fitr(mine(title, 1, o)), [[addDays(e.date, 1), 'you', true]], title);
  assert.deepEqual(fitr(mine('Eid al-Fitr', 1, { expected: false })), [[addDays(e.date, 1), 'you', false]]); assert.deepEqual(fitr(mine('Eid al-Fitr', 40)), [[e.date, 'sum', true]]); assert.deepEqual(fitr(mine('Fitr party', 1, { kind: 'event' })), [[e.date, 'sum', true]]);
  const all = L.everything(data({ on: {}, dates: [mine('Eid al-Fitr', 1)] }), '2031-06-01', '2031-06-01', '2032-07-01'); assert.equal(all.filter(x => x.title === 'Eid al-Fitr').length, 1); // never listed twice
  assert.equal(L.everything(data({ dates: [mine('Eid al-Fitr', 1)] }), '2031-06-01', '2031-06-01', '2032-07-01').length, 0); // switched off hides yours too
});
// Titles that are the occasion's own name, and ones that only mention it.
const NAMED = {
  ramadan: ['Ramadan begins', 'Ramadan', 'Ramadan starts', 'Start of Ramadan', 'First day of Ramadan', '1 Ramadan', 'ramadhan', ' RAMADAN  begins ', 'Ramadan 2031', 'Ramadan 1453'], fitr: ['Eid al-Fitr', 'Eid ul-Fitr', 'Eid-al-Fitr', 'eid ul fitr', 'Eid al‑Fitr', '1 Shawwal', 'Eid al-Fitr (1453 AH)'],
  hijjah: ['Dhul Hijjah begins', 'Dhul-Hijjah', 'Start of Dhul Hijjah', '1 Dhul Hijjah'], arafah: ['Day of Arafah', 'Arafah', 'Day of Arafat', 'Arafah day', '9 Dhul Hijjah'], adha: ['Eid al-Adha', 'Eid ul-Adha', 'Eid ul Azha', '10 Dhul Hijjah'],
  newyear: ['Islamic new year', 'Hijri New Year', '1 Muharram', 'Muharram begins'], ashura: ['Ashura', 'Day of Ashura', '10 Muharram', 'Āshūrā’'],
};
const MENTIONS = ['Trip in X', 'Trip during X', 'X trip', 'X party', 'X with Fake Friend', 'Before X', 'The week after X', 'X shopping', 'Work off for X', 'Last ten nights of X', 'First X in the fake house', 'X ends', 'End of X', 'X and a fake wedding', 'My X'];
test('only a title that names the occasion itself takes the estimate’s place, for every occasion', () => {
  const on = Object.fromEntries(H.OCCASIONS.map(o => [o.id, true])), all = dates => L.everything(data({ on, dates }), '2031-06-01', '2031-06-01', '2032-07-01'), base = all([]); assert.deepEqual(Object.keys(NAMED).sort(), H.OCCASIONS.map(o => o.id).sort());
  for (const o of H.OCCASIONS) { const e = base.find(x => x.item.occasion === o.id), of = l => l.filter(x => x.item.occasion === o.id).map(x => [x.title, x.date, x.item.by]);
    for (const kind of ['islamic', 'event']) {
      for (const title of NAMED[o.id]) assert.deepEqual(of(all([date('mine', addDays(e.date, 1), { title, kind })])), [[o.title, addDays(e.date, 1), 'you']], `${kind}: ${title}`);
      for (const name of [o.title, NAMED[o.id][1], o.hijri]) for (const title of [...MENTIONS.map(m => m.replace('X', name)), 'Something else']) for (const n of [-14, 0, 5]) {
        const l = all([date('mine', addDays(e.date, n), { title, kind })]), own = l.filter(x => x.type === 'date'); assert.deepEqual(own.map(x => [x.title, x.date]), [[title, addDays(e.date, n)]], `${kind}: ${title}`); // kept as its own date
        assert.deepEqual(l.filter(x => x.type === 'islamic'), base, `${kind}: ${title}`); // and every estimate is untouched
      }
    }
    assert.deepEqual(of(all([date('mine', addDays(e.date, 1), { title: o.title, kind: 'birthday' })])), of(base)); // a person's name, not the occasion
  }
  const trip = date('t', addDays(base.find(x => x.item.occasion === 'ramadan').date, 6), { title: 'Trip in Ramadan', kind: 'islamic' }), named = date('r', addDays(trip.date, -5), { title: 'Ramadan begins', kind: 'islamic' });
  assert.deepEqual(all([trip, named]).filter(x => /Ramadan/.test(x.title)).map(x => [x.title, x.date, x.type]), [['Ramadan begins', named.date, 'islamic'], ['Trip in Ramadan', trip.date, 'date']]); // both at once
});
test('Ramadan set in Deen is used, and Eid follows its last fast', () => {
  const r = occ({}).find(o => o.occasion === 'ramadan'), s = { id: 's', kind: 'ramadan', start: addDays(r.date, 1), end: addDays(r.date, 29), expected: false }, got = o => occ({ seasons: [s], ...o }).filter(x => x.occasion === 'ramadan' || x.occasion === 'fitr').map(x => [x.occasion, daysBetween(r.date, x.date), x.by, x.expected]);
  assert.deepEqual(got({}), [['ramadan', 1, 'deen', false], ['fitr', 30, 'deen', false]]); assert.deepEqual(got({ dates: [date('f', addDays(r.date, 31), { title: 'Eid al-Fitr' })] })[1], ['fitr', 31, 'you', false]); // an Eid you set yourself still wins
});
test('warnings for Islamic dates say estimate, and the past has none that were only worked out', () => {
  const e = occ({}).find(o => o.occasion === 'adha').date, w = L.warnings(data({ on: {} }), {}, addDays(e, -7)).filter(x => x.type === 'islamic'); assert.ok(w.length && w.every(x => x.expected)); assert.equal(L.everything(data({ on: {} }), addDays(e, 5), addDays(e, -30), addDays(e, 4)).length, 0);
});

// ---- plans: dates, leave, passports, steps ----
test('a plan’s dates read well, and it’s past only when it’s over', () => {
  assert.deepEqual([{ start: '2030-06-05', end: '2030-06-09' }, { start: '2030-06-28', end: '2030-07-02' }, { start: '2030-12-30', end: '2031-01-02' }, { start: '2030-06-05' }, { month: '2030-06' }, { month: '2030' }, {}].map(L.planWhen), ['5 to 9 Jun 2030', '28 Jun to 2 Jul 2030', '30 Dec 2030 to 2 Jan 2031', '5 Jun 2030', 'June 2030', 'Some time in 2030', 'No date yet']);
  const past = (o, t) => L.isPast(plan('p', o), t); assert.deepEqual([past({ start: '2030-12-30', end: '2031-01-02' }, '2031-01-02'), past({ start: '2030-12-30', end: '2031-01-02' }, '2031-01-03'), past({ month: '2030-06' }, '2030-06-30'), past({ month: '2030-06' }, '2030-07-01'), past({ month: '2030' }, '2030-12-31'), past({ month: '2030' }, '2031-01-01'), past({}, '2031-01-01')], [false, true, false, true, false, true, false]);
});
test('the year list: months in order, then some time that year, then no date', () => {
  const l = L.yearList([plan('any', { month: '2030' }), plan('dec', { month: '2030-12' }), plan('feb2', { start: '2030-02-20', month: '2030-02' }), plan('feb1', { start: '2030-02-03', month: '2030-02', status: 'done' }), plan('feb?', { month: '2030-02' }), plan('none'), plan('next', { month: '2031' })], '2030');
  assert.deepEqual(l.groups.map(g => [g.month, names(g.plans)]), [['2030-02', ['feb1', 'feb2', 'feb?']], ['2030-12', ['dec']], ['2030', ['any']]]); assert.deepEqual([l.total, l.done, names(l.loose)], [5, 1, ['none']]); assert.deepEqual(L.yearList([], '2030'), { groups: [], total: 0, done: 0, loose: [] });
});
test('a passport is checked against the end of the trip, short months and leap years included', () => {
  assert.deepEqual([['2030-08-31', 6], ['2027-08-31', 6], ['2030-11-30', 3], ['2030-01-31', 1], ['2030-12-15', 1], ['2030-05-05', 0]].map(a => L.plusMonths(...a)), ['2031-02-28', '2028-02-29', '2031-02-28', '2030-02-28', '2031-01-15', '2030-05-05']);
  const c = (day, o = {}, kind = 'passport') => L.docCheck({ date: day, kind }, plan('p', { start: '2030-08-20', end: '2030-08-31', ...o })); assert.deepEqual([c('2030-08-30'), c('2030-08-31'), c('2031-02-27'), c('2031-02-28'), c('2030-11-29', { spare: 3 }), c('2030-11-30', { spare: 3 }), c('2030-08-31', { spare: 0 })], ['bad', 'short', 'short', '', 'short', '', '']);
  assert.deepEqual([c('2030-08-31', {}, 'visa'), c('2030-08-30', {}, 'visa'), c('2030-08-30', { start: null, end: null, month: '2030-08' }), c('2030-08-30', { start: null, end: null, month: '2030' })], ['', 'bad', 'bad', null]);
});
test('what plans are waiting for, late ones first, and nothing once they’re done', () => {
  const docs = [date('pass', '2030-09-01', { kind: 'passport' })], p = plan('trip', { start: '2030-08-20', step: { text: 'Ring them', date: '2030-06-10' }, bookBy: '2030-06-12', leave: 'ask', leaveDays: 3, docs: ['pass', 'deleted'] }), of = o => L.toDo([{ ...p, ...o }], docs, '2030-06-15').map(x => [x.kind, x.late]);
  assert.deepEqual(of({}), [['step', true], ['book', true], ['doc', false], ['leave', false]]); assert.deepEqual(of({ status: 'booked' }), [['step', true], ['doc', false], ['leave', false]]); assert.deepEqual(of({ status: 'done' }), []); assert.deepEqual(of({ leave: 'asked', docs: [], bookBy: '2030-06-15', step: null }), []); assert.deepEqual(of({ start: '2030-06-01', step: null, bookBy: null }), []);
  const due = d => L.stepsDue([{ ...p, step: { text: 'x', date: d } }], '2030-06-15').length; assert.deepEqual([due('2030-06-14'), due('2030-06-15'), due('2030-06-16'), due(null)], [1, 1, 0, 0]);
});

// ---- people ----
test('a nudge comes only when it’s been that long, from the last time or from when you turned it on', () => {
  const p = { id: 'p', every: 14, since: '2030-03-20' }, c = (day, how = 'called') => ({ id: `${day}|p|${how}`, date: day, personId: 'p', how }), due = (p, log, t) => L.nudge(p, log, t).due;
  assert.deepEqual([due(p, [], '2030-04-02'), due(p, [], '2030-04-03'), due(p, [c('2030-03-25')], '2030-04-07'), due(p, [c('2030-03-25')], '2030-04-08'), due({ ...p, every: null }, [], '2031-01-01'), due(p, [{ ...c('2030-04-01'), personId: 'other' }], '2030-04-03')], [false, true, false, true, false, true]); // over the clock change
  assert.equal(L.lastContact([c('2030-03-25'), c('2030-04-01', 'saw'), c('2030-02-01')], 'p').how, 'saw'); assert.equal(L.contactId('2030-04-01', 'p', 'saw'), '2030-04-01|p|saw');
  assert.deepEqual([0, 1, 2, 13, 14, 62, 63, 729, 731].map(n => L.agoText(addDays('2031-01-05', -n), '2031-01-05')), ['today', 'yesterday', '2 days ago', '13 days ago', '2 weeks ago', '8 weeks ago', '2 months ago', '23 months ago', '2 years ago']);
});

// ---- the timeline ----
test('the timeline runs in order, with memories, month-only plans and year-only plans in their place', () => {
  const d = data({ dates: [date('long', '2030-06-28', { endDate: '2030-07-03' }), date('b', '2001-01-02', { kind: 'birthday' })], plans: [plan('jul', { month: '2030-07' }), plan('some', { month: '2030' }), plan('jul 9', { start: '2030-07-09', month: '2030-07', bookBy: '2030-07-02' })] }), mem = [{ id: 'm', date: '2030-07-01', text: 'First line\nsecond', photos: [] }, { id: 'n', date: '2030-05-01', text: ' ', photos: [1] }];
  const t = (from, to) => L.timeline(d, mem, '2030-07-02', from, to).map(m => [m.name, names(m.rows)]);
  assert.deepEqual(t('2030-07-02', '2031-01-31'), [['July 2030', ['long', 'Book by: jul 9', 'jul 9', 'jul']], ['Some time in 2030', ['some']], ['January 2031', ['b']]]); // something already going on sits in this month
  assert.deepEqual(t('2030-05-01', '2030-07-31').slice(0, 3), [['May 2030', ['A photo']], ['June 2030', ['long']], ['July 2030', ['First line', 'Book by: jul 9', 'jul 9', 'jul']]]); assert.deepEqual(L.timeline(data({}), [], '2030-07-02', '2030-07-02', '2031-07-31'), []);
  assert.deepEqual([L.firstDay(d, mem), L.firstDay(data({ plans: [plan('x', { month: '2029' })] }), []), L.firstDay(data({}), [])], ['2001-01-02', '2029-01-01', null]);
});
