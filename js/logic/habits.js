import { addDays, appDay, daysBetween, localDay } from '../core/dates.js';

// A habit: { id, name, kind, periods, ...its four laws }. `kind` is 'core' (ticked every
// day), 'good' (a new one you're building), 'bad', or 'quit' (bad, with a date to stop).
// `periods` is when it was on: [{ from, to }], with `to` the first day it was off.
// Runs, clean days and what's unlocked are always worked out, never stored.
export const SLOTS = 3, HOLD = 14, NEED = 12;
export const KIND = { core: 'Core', good: 'New', bad: 'Bad', quit: 'Quit by a date' };
export const isDaily = h => h.kind === 'core' || h.kind === 'good';
export const GOOD_LAWS = [
  ['obvious', 'Make it obvious', 'When and where? What will remind you?'], ['attractive', 'Make it attractive', 'What will make you want to do it?'],
  ['easy', 'Make it easy', 'The version that takes 2 minutes'], ['satisfying', 'Make it satisfying', 'What feels good straight after?'],
];
export const BAD_LAWS = [
  ['invisible', 'Make it invisible', 'How will you keep what sets it off out of sight?'], ['unattractive', 'Make it unattractive', 'What does it really cost you?'],
  ['difficult', 'Make it difficult', 'What extra steps will you put in the way?'], ['unsatisfying', 'Make it unsatisfying', 'What happens, or who will know, if you do it?'],
];
export const lawsFor = h => isDaily(h) ? GOOD_LAWS : BAD_LAWS;

const NONE = new Set(), dayOf = iso => iso ? appDay(new Date(iso)) : localDay();
export const tickItem = id => `habit|${id}`;
// Which days each habit was ticked: id -> Set of days.
export function doneDays(ticks) {
  const m = new Map();
  for (const t of ticks) if (t.value && t.item.startsWith('habit|')) { const id = t.item.slice(6); if (!m.has(id)) m.set(id, new Set()); m.get(id).add(t.date); }
  return m;
}

// Core habits from before this section have no periods: they started with their first
// tick. Ticking a day before the start moves the start back.
export function spans(h, done = NONE) {
  let first; for (const d of done) if (!first || d < first) first = d;
  const list = h.periods ?? (h.kind === 'core' ? [{ from: first ?? dayOf(h.createdAt), to: h.archived ? dayOf(h.updatedAt) : null }] : []);
  return list.length && first && first < list[0].from ? [{ ...list[0], from: first }, ...list.slice(1)] : list;
}
export const wasOn = (h, done, day) => spans(h, done).some(s => s.from <= day && (!s.to || day < s.to));
export const going = h => !h.archived && (h.kind === 'core' || !!h.periods?.length && !h.periods.at(-1).to);
export const waiting = h => !h.archived && h.kind === 'good' && !going(h);

// Turning a habit on and off. Going back on the same day carries on as if it never stopped.
export function turnOn(h, done, today) {
  const old = spans(h, done), last = old.at(-1);
  if (last && !last.to) return { ...h, archived: false, periods: old };
  return { ...h, archived: false, periods: last?.to === today ? [...old.slice(0, -1), { ...last, to: null }] : [...old, { from: today, to: null }] };
}
export function turnOff(h, done, today) {
  const old = spans(h, done), last = old.at(-1);
  return { ...h, archived: true, periods: last && !last.to ? [...old.slice(0, -1), ...(last.from < today ? [{ ...last, to: today }] : [])] : old };
}

// "Holds for 2 weeks": 12 of the last 14 days done, never two misses in a row. Today joins
// in once it's ticked. `recent` of `days` is the last 14 days so far, and `left` is how many
// more days it needs if you don't miss another.
function holding(h, done, today) {
  const list = spans(h, done);
  const good = (from, end, has = d => done.has(d)) => {
    const first = addDays(end, 1 - HOLD); if (first < from) return false;
    let n = 0, gap = 0;
    for (let d = first; d <= end; d = addDays(d, 1)) { if (has(d)) { n++; gap = 0; } else if (++gap >= 2) return false; }
    return n >= NEED;
  };
  const held = list.some(s => { for (let d = addDays(s.from, HOLD - 1); d <= today && (!s.to || d < s.to); d = addDays(d, 1)) if ((d !== today || done.has(d)) && good(s.from, d)) return true; return false; });
  const from = list.at(-1)?.from ?? today, on = done.has(today), last = on ? today : addDays(today, -1), start = [from, addDays(last, 1 - HOLD)].sort().at(-1);
  let recent = 0, days = 0, left = on ? 0 : 1;
  for (let d = start; d <= last; d = addDays(d, 1)) { days++; if (done.has(d)) recent++; }
  for (let d = today; left < HOLD * 2 && !good(from, d, x => x >= today || done.has(x)); d = addDays(d, 1)) left++;
  return { held, recent, days, left };
}

// A run counts the days you did it, and lasts until you miss two days in a row. One miss
// only costs that day. Today, and the day you started, aren't misses until they're over.
// `missed` is how many days in a row were missed up to yesterday, if today isn't done.
export function run(h, done = NONE, today) {
  let n = 0, best = 0, gap = 0, total = 0;
  for (const s of spans(h, done)) {
    n = 0; gap = 0;
    for (let d = s.from; d <= today && (!s.to || d < s.to); d = addDays(d, 1)) {
      if (done.has(d)) { n++; total++; gap = 0; best = Math.max(best, n); }
      else if (d !== s.from && d !== today && ++gap >= 2) n = 0;
    }
  }
  return { run: n, best, total, missed: going(h) ? gap : 0, ...(h.kind === 'good' && hold(h, done, today)) };
}
// `heldOn` is the day it first held. Keeping it means a place never closes again, even if an
// old tick is corrected later.
const hold = (h, done, today) => { const x = holding(h, done, today); return { ...x, held: !!h.heldOn || x.held }; };
export const justHeld = (habits, done, today) => habits.filter(h => h.kind === 'good' && !h.heldOn && hold(h, done.get(h.id) ?? NONE, today).held);

// Three new habits to start with. Each one that holds for 2 weeks opens one more place,
// for good: a later slip doesn't take it away.
export function slots(habits, done, today) {
  const good = habits.filter(h => h.kind === 'good').map(h => ({ h, on: going(h), ...run(h, done.get(h.id), today) }));
  const on = good.filter(g => g.on), total = SLOTS + good.filter(g => g.held).length;
  const closest = on.filter(g => !g.held).sort((a, b) => a.left - b.left)[0] ?? null;
  return { on: on.length, total, free: Math.max(0, total - on.length), closest: closest && { name: closest.h.name, left: closest.left } };
}

// Habits kept out of those due on each day from `from` to `to`. A habit only counts on days it
// was on, so a day you missed counts against you and a day after you stopped it doesn't.
export function promisesBetween(habits, done, from, to) {
  let kept = 0, due = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) for (const h of habits) if (isDaily(h) && wasOn(h, done.get(h.id), d)) { due++; if (done.get(h.id)?.has(d)) kept++; }
  return { kept, due, percent: due ? Math.round(kept / due * 100) : null };
}
// The last finished days. Today isn't over, so it isn't counted.
export const promises = (habits, done, today, days = 7) => promisesBetween(habits, done, addDays(today, -days), addDays(today, -1));

// ---- clean days: bad habits and quit dates ----
export const cleanFrom = h => h.kind === 'quit' ? h.quitDate : h.cleanFrom ?? dayOf(h.createdAt);
// Stopping one keeps the days it was off: `off: [{ from, to }]`, with `from` the first day off and `to` the
// day it started again. One stopped before 0.12.0 has no day, so the day it last changed is used.
export const daysOff = h => h.off ?? (h.archived ? [{ from: dayOf(h.updatedAt), to: null }] : []);
export const stopBad = (h, today) => h.archived ? h : { ...h, archived: true, off: [...daysOff(h), { from: today, to: null }] };
export const startBad = (h, today) => ({ ...h, archived: false, off: daysOff(h).map(o => o.to ? o : { ...o, to: today }).filter(o => o.from < o.to) });
export const cleanOn = (h, day) => day >= cleanFrom(h) && !daysOff(h).some(o => o.from <= day && (!o.to || day < o.to));
// Nothing to log: every day is clean unless you log that you gave in. Only finished days
// count, so the number goes up when the day ends.
export function clean(h, urges, today) {
  const from = cleanFrom(h);
  if (from > today) return { from, before: daysBetween(today, from), current: 0, best: 0, total: 0, slipToday: false, lastSlip: null };
  const slips = new Set(urges.filter(u => u.habitId === h.id && u.result === 'gave' && u.date >= from && u.date <= today).map(u => u.date));
  let current = 0, best = 0, total = 0;
  for (let d = from; d < today; d = addDays(d, 1)) { if (slips.has(d)) current = 0; else { current++; total++; best = Math.max(best, current); } }
  const slipToday = slips.has(today);
  return { from, before: 0, current: slipToday ? 0 : current, best, total, slipToday, lastSlip: [...slips].sort().at(-1) ?? null };
}

// ---- urges: { id, date, startedAt, habitId, place, trigger, strength, result, endedAt } ----
export const TIMER = 10 * 60000;
export const RESULTS = [['passed', 'It passed'], ['swapped', 'I did the swap'], ['gave', 'I gave in']];
export const PLACES = ['Home', 'Work', 'Outside', 'Travelling'], TRIGGERS = ['Bored', 'Tired', 'Stressed', 'On my own', 'On my phone'];
// From the moment it started, not by counting: iOS pauses timers when the app is put away.
export const timeLeft = (u, now) => Math.min(TIMER, Math.max(0, new Date(u.startedAt).getTime() + TIMER - now));
export const clock = ms => { const s = Math.ceil(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
// The one you're in now. After 12 hours without a result it's just unfinished.
export const openUrge = (urges, now) => urges.filter(u => !u.result && now - new Date(u.startedAt) < 12 * 36e5).sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1) ?? null;
// What you've used most, then the starters.
export function suggest(urges, field, starters, n = 8) {
  const count = new Map();
  for (const u of urges) if (u[field]) count.set(u[field], (count.get(u[field]) ?? 0) + 1);
  const mine = [...count].sort((a, b) => b[1] - a[1]).map(([t]) => t), have = new Set(mine.map(t => t.toLowerCase()));
  return [...mine, ...starters.filter(t => !have.has(t.toLowerCase()))].slice(0, n);
}
// Giving in has to count against something: with a bad or quit habit on your list, choose one.
export const needsHabit = (habits, { result, habitId }) => result === 'gave' && !habits.some(h => h.id === habitId && !isDaily(h)) && habits.some(h => !isDaily(h) && !h.archived);
export const resisted = urges => { const l = urges.filter(u => u.result); return { all: l.length, beat: l.filter(u => u.result !== 'gave').length }; };

// ---- Screen Time: { id: date, date, minutes, overrides } ----
export const GOAL = 120, DROP = 30;
export const hm = m => { const h = Math.floor(m / 60), r = m % 60; return h ? r ? `${h} hr ${r} min` : `${h} hr` : `${r} min`; };
const average = l => l.length ? Math.round(l.reduce((n, r) => n + r.minutes, 0) / l.length) : null;
// The average of the days you typed in, never counting a missing day as nothing.
export function screenBetween(rows, from, to) {
  const l = rows.filter(r => r.date >= from && r.date <= to), typed = l.filter(r => Number.isFinite(r.minutes));
  return { days: typed.length, average: average(typed), overrides: l.reduce((n, r) => n + (r.overrides ?? 0), 0) };
}
// Week 1 is the average you start from. Then 30 minutes less every 2 weeks (weeks 2 and 3,
// 4 and 5, and so on) until the target is under 2 hours, where it stays.
export const weekTarget = (baseline, week) => week < 2 || baseline === null ? null : Math.max(GOAL, baseline - DROP * Math.floor(week / 2));
export const onTarget = (minutes, target) => target === GOAL ? minutes < GOAL : minutes <= target;
export function screenPlan(rows, startDate, today) {
  const typed = rows.filter(r => Number.isFinite(r.minutes)).sort((a, b) => a.date.localeCompare(b.date));
  const start = startDate ?? typed[0]?.date ?? null;
  if (!start || start > today) return null;
  const inWeek = w => screenBetween(rows, addDays(start, (w - 1) * 7), addDays(start, w * 7 - 1));
  const week = Math.floor(daysBetween(start, today) / 7) + 1, baseline = inWeek(1).average, weeks = [];
  for (let w = week; w >= 1; w--) { const x = inWeek(w), target = weekTarget(baseline, w); weeks.push({ week: w, from: addDays(start, (w - 1) * 7), ...x, target, ok: x.average !== null && target !== null && onTarget(x.average, target) }); }
  const target = weekTarget(baseline, week);
  return { start, week, day: daysBetween(start, today) + 1, baseline, target, nextDrop: target !== null && target > GOAL ? addDays(start, (Math.floor(week / 2) * 2 + 1) * 7) : null, weeks };
}

// Starter ideas for when you're bored. All editable in the app.
export const BORED = [
  { id: 'b1', minutes: 5, text: 'Drink a glass of water' }, { id: 'b2', minutes: 5, text: 'Step outside for some air' }, { id: 'b3', minutes: 5, text: 'Tidy one thing' },
  { id: 'b4', minutes: 30, text: 'Go for a walk' }, { id: 'b5', minutes: 30, text: 'Read a chapter' }, { id: 'b6', minutes: 30, text: 'Cook something' },
  { id: 'b7', minutes: 60, text: 'Work on a project' }, { id: 'b8', minutes: 60, text: 'Visit someone' }, { id: 'b9', minutes: 60, text: 'Learn something new' },
];
