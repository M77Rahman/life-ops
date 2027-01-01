import { addDays } from '../core/dates.js';
import { PRAYERS } from './day.js';
import { UserError } from '../core/util.js';
import { dhikrPoints } from './dhikr.js';

// Salah records: { id: 'date|prayer', date, prayer, status, mosque, reason, madeUpOn }
// prayer is one of the five, or 'witr'. 'madeup' means it was missed, then prayed later.
export const STATUS = [['jamaat', 'Jamaat'], ['ontime', 'On time'], ['late', 'Late'], ['missed', 'Missed'], ['madeup', 'Made up']];
export const WITR = [['ontime', 'Prayed'], ['missed', 'Missed'], ['madeup', 'Made up']];
export const prayed = s => ['jamaat', 'ontime', 'late'].includes(s?.status);
export const broke = s => s?.status === 'missed' || s?.status === 'madeup';
export const prayerName = id => id === 'witr' ? 'Witr' : PRAYERS.find(([p]) => p === id)[1];
export const setStatus = (old, { date, prayer, status, today }) => ({
  ...old, date, prayer, status, mosque: !!old?.mosque && ['jamaat', 'ontime', 'late'].includes(status),
  madeUpOn: status === 'madeup' ? old?.madeUpOn ?? today : null,
});

// The witr tick. It never removes a miss: ticking one you missed marks it made up,
// and unticking that puts it back to missed.
export const tickWitr = (old, on, { date, today }) => on
  ? prayed(old) ? old : setStatus(old, { date, prayer: 'witr', status: broke(old) ? 'madeup' : 'ontime', today })
  : broke(old) ? setStatus(old, { date, prayer: 'witr', status: 'missed', today }) : null;

// The split is from Jami` at-Tirmidhi 415 (and 414): four before Zuhr, two after it,
// two after Maghrib, two after Isha, two before Fajr.
export const SUNNAH = [['fajr-before', 'Before Fajr', 2], ['dhuhr-before', 'Before Dhuhr', 4], ['dhuhr-after', 'After Dhuhr', 2], ['maghrib-after', 'After Maghrib', 2], ['isha-after', 'After Isha', 2]];

// Everything logged, gathered by day. `extra` holds the other one-a-day ticks,
// `back` the return plan after Umrah.
export function byDay({ salah = [], quran = [], ticks = [], fasts = [] }) {
  const days = new Map();
  const at = d => { if (!days.has(d)) days.set(d, { salah: {}, pages: 0, listened: 0, hifz: null, sunnah: new Set(), dhikr: {}, extra: new Map(), back: new Set(), fast: null }); return days.get(d); };
  for (const s of salah) at(s.date).salah[s.prayer] = s;
  for (const q of quran) if (q.kind === 'read') at(q.date).pages += q.pages; else at(q.date).listened++;
  for (const t of ticks) if (t.value) {
    if (t.item === 'hifz') at(t.date).hifz = t.kind;
    else if (t.item.startsWith('sunnah|')) at(t.date).sunnah.add(t.item.slice(7));
    else if (t.item.startsWith('dhikr|')) at(t.date).dhikr[t.item.slice(6)] = t.counts ?? {};
    else if (t.item.startsWith('return|')) at(t.date).back.add(t.item.slice(7));
    else if (EXTRA.some(([i]) => i === t.item)) at(t.date).extra.set(t.item, t.value);
  }
  for (const f of fasts) at(f.date).fast = f;
  return days;
}

const EXTRA = [['friday|kahf', 'Friday'], ['friday|salawat', 'Friday'], ['friday|ghusl', 'Friday'], ['sadaqah', 'Sadaqah'], ['taraweeh', 'Taraweeh'], ['focus', 'Sunnah of the week']];

// The core day: five salah kept, a Quran page, and hifz. Late keeps it; missed
// breaks it, even if made up. Mosque, sunnah and witr never touch it.
export const complete = d => !!d && PRAYERS.every(([p]) => prayed(d.salah[p])) && d.pages > 0 && !!d.hifz;
export const missing = d => [...PRAYERS.filter(([p]) => !d?.salah[p]).map(([, n]) => n), ...(d?.pages > 0 ? [] : ['Quran page']), ...(d?.hifz ? [] : ['hifz'])];

export function streak(days, today) {
  const ok = d => complete(days.get(d)), lost = d => PRAYERS.some(([p]) => broke(days.get(d)?.salah[p]));
  const back = d => { let n = 0; while (ok(d)) { n++; d = addDays(d, -1); } return n; };
  const yesterday = addDays(today, -1), y = days.get(yesterday);
  let best = 0;
  for (const d of days.keys()) if (d <= today && ok(d) && !ok(addDays(d, -1))) { let n = 0; for (let e = d; e <= today && ok(e); e = addDays(e, 1)) n++; best = Math.max(best, n); }
  // Yesterday not finished, but nothing missed: logging the rest brings the streak back.
  const before = back(addDays(yesterday, -1)), open = !ok(yesterday) && !lost(yesterday) && !lost(today);
  return { current: lost(today) ? 0 : ok(today) ? back(today) : back(yesterday), // a miss today breaks it at once
    best, todayDone: ok(today), waiting: open && before ? { day: yesterday, streak: before, missing: missing(y) } : null };
}

// Extras, one point each. They add to a score and nothing else.
export function score(d) {
  const five = PRAYERS.map(([p]) => d?.salah[p]).filter(prayed);
  const parts = [['Jamaat', five.filter(s => s.status === 'jamaat').length], ['Mosque', five.filter(s => s.mosque).length], ['Sunnah', d?.sunnah.size ?? 0],
    ['Witr', prayed(d?.salah.witr) ? 1 : 0], ['Extra pages', Math.max(0, (d?.pages ?? 0) - 1)], ['Listening', d?.listened ? 1 : 0], ['Dhikr', dhikrPoints(d?.dhikr)],
    ...[...new Set(EXTRA.map(([, n]) => n))].map(n => [n, EXTRA.filter(([i, x]) => x === n && d?.extra.has(i)).length]), ['Fast', d?.fast?.status === 'fasted' ? 1 : 0]].filter(([, n]) => n);
  return { total: parts.reduce((n, [, x]) => n + x, 0), parts };
}

const ORDER = [...PRAYERS.map(([p]) => p), 'witr'];
const byTime = (a, b) => a.date.localeCompare(b.date) || ORDER.indexOf(a.prayer) - ORDER.indexOf(b.prayer);
export const toMakeUp = salah => salah.filter(s => s.status === 'missed').sort(byTime);
export const madeUp = salah => salah.filter(s => s.status === 'madeup').sort((a, b) => b.madeUpOn.localeCompare(a.madeUpOn) || byTime(b, a));

// Earlier days with prayers not logged, newest first. Witr counts from the first
// day you logged one.
export function notLogged(salah, today, back = 30) {
  const first = list => list.reduce((a, s) => !a || s.date < a ? s.date : a, null);
  const from = first(salah), witrFrom = first(salah.filter(s => s.prayer === 'witr')), have = new Set(salah.map(s => s.id)), out = [];
  for (let i = 1, d = addDays(today, -1); from && i <= back && d >= from; i++, d = addDays(d, -1)) {
    const names = ORDER.filter(p => !have.has(`${d}|${p}`) && (p !== 'witr' || (witrFrom && d >= witrFrom))).map(prayerName);
    if (names.length) out.push({ day: d, names });
  }
  return out;
}

// ---- Quran ----
export const readId = (day, khatm) => `${day}|read|${khatm?.id ?? 'none'}`;
export const addPages = (old, day, khatm, n, most = Infinity) => ({ ...old, date: day, kind: 'read', khatmId: khatm?.id ?? null, pages: Math.min(most, Math.max(0, (old?.pages ?? 0) + n)) });
const mine = (k, logs) => logs.filter(l => l.kind === 'read' && l.khatmId === k.id);

// Where a khatm has got to, always worked out from the daily logs.
export function khatm(k, logs, today) {
  const done = Math.min(k.totalPages, k.startPage - 1 + mine(k, logs).reduce((n, l) => n + l.pages, 0)), left = k.totalPages - done;
  let perDay = null;
  if (k.targetDate && left) {
    // Days left including today, and what's been read today still counts towards today.
    const read = mine(k, logs).filter(l => l.date === today).reduce((n, l) => n + l.pages, 0);
    let days = 0; for (let d = today; d <= k.targetDate && days < 3000; d = addDays(d, 1)) days++;
    perDay = days ? Math.ceil((left + read) / days) : null;
  }
  return { done, left, percent: Math.floor(done / k.totalPages * 100), perDay, overdue: !!k.targetDate && left > 0 && k.targetDate < today };
}

// "I've finished page 120" turned into pages read today.
export function pagesUpTo(k, logs, today, page) {
  const before = k.startPage - 1 + mine(k, logs).filter(l => l.date !== today).reduce((n, l) => n + l.pages, 0);
  if (!Number.isInteger(page) || page < 1 || page > k.totalPages) throw new UserError(`Type a page from 1 to ${k.totalPages}.`);
  if (page < before) throw new UserError(`You’d already finished page ${before} before today. If that’s wrong, correct the earlier day.`);
  return page - before;
}
