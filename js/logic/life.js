import { addDays, daysBetween, isDay, formatDay } from '../core/dates.js';
import { addMonths, monthOf, monthName, lastOf } from './mind.js';
import { occasions } from './hijri.js';

// ---- plans ----
// { id, title, status, month, start, end, who, notes, cost, paid, potId, payBy, step: { text, date }, steps: [{ id, text, on }],
//   checklist: [{ id, text, done }], bookBy, leave, leaveDays, docs: [lifeDates ids], spare, doneOn }
// month is 'YYYY-MM', or 'YYYY' for "some time that year", or null. With a first day it's that day's month.
// Money is whole pence. What a pot holds, and what's needed a month, are worked out, never stored.
export const STATUS = [['idea', 'Idea'], ['planned', 'Planned'], ['booked', 'Booked'], ['done', 'Done']];
export const LEAVE = [['none', 'Not needed'], ['ask', 'To request'], ['asked', 'Requested'], ['approved', 'Approved']];
export const statusName = p => STATUS.find(([s]) => s === p.status)?.[1] ?? 'Idea';
const dm = { day: 'numeric', month: 'short' }, dmy = { ...dm, year: 'numeric' };
export const fullDay = d => formatDay(d, dmy);
export const range = (a, b) => !b || b === a ? fullDay(a) : a.slice(0, 7) === b.slice(0, 7) ? `${Number(a.slice(8))} to ${fullDay(b)}` : a.slice(0, 4) === b.slice(0, 4) ? `${formatDay(a, dm)} to ${fullDay(b)}` : `${fullDay(a)} to ${fullDay(b)}`;
export const monthText = m => !m ? 'No date yet' : m.length === 4 ? `Some time in ${m}` : monthName(m);
export const planWhen = p => p.start ? range(p.start, p.end) : monthText(p.month);
export const planYear = p => (p.start ?? p.month)?.slice(0, 4) ?? null;
export const isOpen = p => p.status !== 'done';
// Has its time gone by? A plan that lasts several days hasn't until they're over.
export const isPast = (p, today) => p.start ? (p.end ?? p.start) < today : !!p.month && p.month < today.slice(0, p.month.length);

// A year's plans in order: each month, then "some time this year". `loose` have no date at all.
export function yearList(plans, year) {
  const mine = plans.filter(p => planYear(p) === year), by = (a, b) => (a.start ?? '9').localeCompare(b.start ?? '9') || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id), month = p => p.start ? monthOf(p.start) : p.month;
  const keys = [...new Set(mine.map(month))].sort((a, b) => b.length - a.length || a.localeCompare(b));
  return { groups: keys.map(k => ({ month: k, plans: mine.filter(p => month(p) === k).sort(by) })), total: mine.length, done: mine.filter(p => !isOpen(p)).length, loose: plans.filter(p => !planYear(p)).sort(by) };
}

// ---- what a plan needs a month ----
// The month the money has to be there: the book-by month if you said so, or else the month it starts.
export function payBy(p) {
  if (p.payBy === 'book' && p.bookBy) return { month: monthOf(p.bookBy), day: p.bookBy };
  if (p.start) return { month: monthOf(p.start), day: p.start };
  return p.month ? { month: p.month.length === 4 ? `${p.month}-12` : p.month, day: null } : null;
}
const gone = (by, today) => by.day ? by.day < today : by.month < monthOf(today);
const monthsTo = (today, month) => (Number(month.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(month.slice(5, 7)) - Number(today.slice(5, 7));
export const stillToPay = p => p.cost == null ? 0 : Math.max(0, p.cost - (p.paid ?? 0));

// Counts this month and every month before the one it's needed in, and at least one. Rounded up to the
// penny, so it's never short at the end.
export function monthlyNeed(p, inPot, today) {
  if (p.cost == null) return { state: 'no-cost' };
  const short = Math.max(0, stillToPay(p) - Math.max(0, inPot)), by = payBy(p);
  if (!short) return { state: 'covered', short: 0, monthly: 0 };
  if (!by) return { state: 'no-date', short };
  if (gone(by, today)) return { state: 'past', short, by };
  const months = Math.max(1, monthsTo(today, by.month));
  return { state: 'saving', short, by, months, monthly: Math.ceil(short / months) };
}
// A pot linked to several plans is never counted twice: it goes to the one needed first, then the next,
// and ideas get what's left.
// pots: [{ id, name, amount }]. Gives { planId: { name, held, amount, first: [titles that come first] } }.
export function potShares(plans, pots, today) {
  const out = new Map(), key = p => { const by = payBy(p); return `${p.status === 'idea' ? 1 : 0}${!by ? 2 : gone(by, today) ? 1 : 0}|${by?.day ?? `${by?.month}-99`}`; };
  for (const pot of pots) {
    let left = Math.max(0, pot.amount); const first = [];
    for (const p of plans.filter(p => p.potId === pot.id && isOpen(p)).sort((a, b) => key(a).localeCompare(key(b)) || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id))) {
      const amount = Math.min(left, stillToPay(p)); out.set(p.id, { name: pot.name, held: pot.amount, amount, first: [...first] }); left -= amount; if (amount) first.push(p.title);
    }
  }
  return out;
}
export const needOf = (p, shares, today) => monthlyNeed(p, shares.get(p.id)?.amount ?? 0, today);

// ---- passports and visas: lifeDates with kind 'passport' or 'visa', dated the day they run out ----
export const SPARE = 6; // months a passport should have left after a trip, until you change it
export function plusMonths(day, n) { const m = addMonths(monthOf(day), n), last = lastOf(m), d = `${m}-${day.slice(8)}`; return d > last ? last : d; }
export const tripEnd = p => p.end ?? p.start ?? (p.month?.length === 7 ? lastOf(p.month) : null);
// '' is fine, 'bad' runs out before the trip is over, 'short' has less left than you asked for.
export function docCheck(doc, p) {
  const end = tripEnd(p);
  return !end ? null : doc.date < end ? 'bad' : doc.kind === 'passport' && doc.date < plusMonths(end, p.spare ?? SPARE) ? 'short' : '';
}

// ---- dates ----
// lifeDates: { id, title, date, endDate, kind, expected, yearly, notes, occasion }. Birthdays come round every year.
export const KINDS = [['event', 'Event'], ['deadline', 'Deadline'], ['birthday', 'Birthday'], ['islamic', 'Islamic'], ['passport', 'Passport'], ['visa', 'Visa']];
export const isDoc = d => d.kind === 'passport' || d.kind === 'visa';
export const everyYear = d => d.kind === 'birthday' || !!d.yearly;
// 29 February is kept on the 28th in other years, so it's never late.
const inYear = (day, year) => { const d = `${year}${day.slice(4)}`; return isDay(d) ? d : `${year}-02-28`; };
// The days a date falls on between `from` and `to`, never before the first one.
export function days(d, from, to) {
  const last = d.endDate ? daysBetween(d.date, d.endDate) : 0, all = [];
  if (!everyYear(d)) all.push(d.date); else for (let y = Number(from.slice(0, 4)) - 1; y <= Number(to.slice(0, 4)); y++) all.push(inYear(d.date, String(y)));
  return all.filter(x => x >= d.date && addDays(x, last) >= from && x <= to).map(x => ({ date: x, endDate: last ? addDays(x, last) : null }));
}

// Everything with a day, from every part of the app, in one shape and in order:
// { key, id, type, title, date, endDate, expected, to, item }. `key` changes if the day does.
// Estimates of Islamic dates only look ahead: in the past only the ones you set yourself are shown.
export function everything({ dates, plans, seasons, on }, today, from, to) {
  const list = [], add = (type, id, title, x, more) => list.push({ key: `${type}|${id}|${x.date}`, id, type, title, date: x.date, endDate: x.endDate ?? null, expected: false, ...more });
  const islamic = occasions({ dates, seasons, on }, from, to), within = x => (x.endDate ?? x.date) >= from && x.date <= to;
  for (const o of islamic.list) if (o.date >= today || o.by !== 'sum') add('islamic', o.id, o.title, o, { expected: o.expected, to: 'life/islamic', item: o });
  for (const d of dates) if (!islamic.used.has(d.id)) for (const x of days(d, from, to)) add(isDoc(d) ? d.kind : 'date', d.id, isDoc(d) ? `${d.title} runs out` : d.title, x, { expected: !!d.expected, to: 'life/dates', item: d });
  // An Umrah you've planned in Deen, unless it's already here as a date or a plan.
  for (const s of seasons) if (s.kind === 'umrah' && !dates.some(d => /umrah/i.test(d.title) && d.date === s.start) && !plans.some(p => /umrah/i.test(p.title) && p.start === s.start)) { const x = { date: s.start, endDate: s.end }; if (within(x)) add('umrah', s.id, 'Umrah', x, { expected: !!s.expected, to: 'deen/umrah', item: s }); }
  for (const p of plans) {
    const to = `life/plan/${p.id}`, x = { date: p.start, endDate: p.end && p.end !== p.start ? p.end : null };
    if (p.start && within(x)) add('plan', p.id, p.title, x, { to, item: p });
    if (p.bookBy && isOpen(p) && p.status !== 'booked' && within({ date: p.bookBy })) add('book', p.id, `Book by: ${p.title}`, { date: p.bookBy }, { to, item: p });
  }
  return list.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title) || a.key.localeCompare(b.key));
}
// What counts down: things that happen. Not ideas, not things to do by a day, not passports.
export const big = list => list.filter(x => x.type === 'date' || x.type === 'islamic' || x.type === 'umrah' || (x.type === 'plan' && (x.item.status === 'planned' || x.item.status === 'booked')));
// The next time for each one only, so a birthday or Ramadan isn't listed twice.
export const once = list => { const had = new Set(); return list.filter(x => { const k = `${x.type}|${x.item?.occasion ?? x.id}`; return !had.has(k) && had.add(k); }); };
export const AHEAD = 1500;
export const nextUp = (data, today, n = 3) => once(big(everything(data, today, today, addDays(today, AHEAD)))).slice(0, n);

// The timeline: everything from `from` to `to` by month, memories included. A plan with only a month
// goes under that month with no day, and "some time in 2030" goes after that December.
export function timeline(data, memories, today, from, to) {
  const list = everything(data, today, from, to).map(x => ({ ...x, month: monthOf(x.date < from ? from : x.date) }));
  for (const m of memories) if (m.date >= from && m.date <= to) list.push({ key: `memory|${m.id}`, id: m.id, type: 'memory', title: m.text.trim().split('\n')[0] || (m.photos?.length === 1 ? 'A photo' : 'Photos'), date: m.date, endDate: null, expected: false, month: monthOf(m.date), to: 'life/memories', item: m });
  for (const p of data.plans) if (!p.start && p.month) { const month = p.month.length === 4 ? `${p.month}-99` : p.month, last = p.month.length === 4 ? `${p.month}-12-31` : lastOf(p.month), first = p.month.length === 4 ? `${p.month}-01-01` : `${p.month}-01`; if (last >= from && first <= to) list.push({ key: `plan|${p.id}`, id: p.id, type: 'plan', title: p.title, date: null, endDate: null, expected: false, month, to: `life/plan/${p.id}`, item: p }); }
  const months = [...new Set(list.map(x => x.month))].sort();
  return months.map(m => ({ month: m, name: m.endsWith('-99') ? monthText(m.slice(0, 4)) : monthName(m), rows: list.filter(x => x.month === m).sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9')) }));
}
// The first day anything of yours is on, so "Show earlier" knows when to stop.
export const firstDay = ({ dates, plans }, memories) => [...dates.filter(d => !isDoc(d)).map(d => d.date), ...memories.map(m => m.date), ...plans.map(p => p.start ?? (p.month ? `${p.month}-01-01`.slice(0, 10) : null))].filter(Boolean).sort()[0] ?? null;

// ---- warnings: 30, 7 and 1 day before, and on the day ----
// Each stays up until you tap "Got it", so a day you didn't open the app doesn't lose one.
// settings 'lifeSeen': { key: { stage, date } }.
export const WARNINGS = [30, 7, 1];
export const stage = days => days < 0 ? null : days === 0 ? 0 : WARNINGS.filter(w => days <= w).at(-1) ?? null;
export function warnings(data, seen, today) {
  return everything(data, today, today, addDays(today, WARNINGS[0])).map(x => ({ ...x, stage: stage(daysBetween(today, x.date)) }))
    .filter(x => x.stage !== null && !(x.type === 'plan' && x.item.status !== 'planned' && x.item.status !== 'booked') && !(seen[x.key] && seen[x.key].stage <= x.stage));
}
export const markSeen = (seen, x, today) => ({ ...Object.fromEntries(Object.entries(seen).filter(([, s]) => s.date >= today)), [x.key]: { stage: x.stage, date: x.date } });

// ---- what your plans are waiting for ----
// kind: 'step' (the next action), 'book' (the book-by date has gone), 'leave', 'doc'.
export function toDo(plans, dates, today) {
  const list = [];
  for (const p of plans.filter(isOpen)) {
    if (p.step) list.push({ plan: p, kind: 'step', date: p.step.date, late: !!p.step.date && p.step.date < today });
    if (p.status !== 'booked' && p.bookBy && p.bookBy < today) list.push({ plan: p, kind: 'book', date: p.bookBy, late: true });
    if (isPast(p, today)) continue;
    if (p.leave === 'ask') list.push({ plan: p, kind: 'leave', date: null, late: false });
    for (const id of p.docs ?? []) { const doc = dates.find(d => d.id === id && isDoc(d)), check = doc && docCheck(doc, p); if (check) list.push({ plan: p, kind: 'doc', doc, check, date: null, late: check === 'bad' }); }
  }
  return list.sort((a, b) => (a.date ?? '9').localeCompare(b.date ?? '9') || a.plan.title.localeCompare(b.plan.title) || a.kind.localeCompare(b.kind));
}
// Next steps due today or overdue, for Today.
export const stepsDue = (plans, today) => toDo(plans, [], today).filter(x => x.kind === 'step' && x.date && x.date <= today);

// ---- people ----
// people: { id, name, every, since }. `every` = days between nudges, or null for none. No scores.
// contactLog: { id: 'date|person|how', date, personId, how }, so a double tap counts once.
export const HOW = [['called', 'Called'], ['saw', 'Saw them']];
export const EVERY = [[null, 'No nudge'], [7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every month'], [90, 'Every 3 months']];
export const contactId = (date, person, how) => `${date}|${person}|${how}`;
export const lastContact = (log, person) => log.filter(c => c.personId === person).sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0] ?? null;
export function agoText(date, today) {
  const n = daysBetween(date, today);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : n < 14 ? `${n} days ago` : n < 63 ? `${Math.floor(n / 7)} weeks ago` : n < 730 ? `${Math.floor(n / 30.44)} months ago` : `${Math.floor(n / 365.25)} years ago`;
}
// With nothing logged yet, the wait starts from the day you turned the nudge on.
export function nudge(person, log, today) {
  const last = lastContact(log, person.id);
  return { last, due: !!person.every && daysBetween(last?.date ?? person.since ?? today, today) >= person.every };
}
export const catchUp = (people, log, today) => people.filter(p => nudge(p, log, today).due);

// ---- memories: { id, date, text, photos: [{ id, small }], planId } ----
export const MAX_PHOTOS = 12;
export const photoIds = m => (m?.photos ?? []).flatMap(p => [p.id, p.small]);
