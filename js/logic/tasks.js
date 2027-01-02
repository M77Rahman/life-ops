import { addDays, daysBetween, formatDay } from '../core/dates.js';

// A task: { id, title, area, priority 1-3, date or null, minutes, status, doneOn, pinnedOn, moves }
export const PRIORITIES = [[1, 'High'], [2, 'Medium'], [3, 'Low']];
const isOpen = t => t.status === 'open';

const order = day => (a, b) => (b.pinnedOn === day) - (a.pinnedOn === day) || a.priority - b.priority
  || (a.createdAt ?? '').localeCompare(b.createdAt ?? '') || a.id.localeCompare(b.id);

// Everything for one day, finished ones included, so the top 3 doesn't reshuffle
// as you tick things off.
export const forDay = (tasks, day) => tasks.filter(t => (isOpen(t) && t.date === day) || (t.status === 'done' && t.doneOn === day)).sort(order(day));
export const topThree = (tasks, day) => forDay(tasks, day).slice(0, 3);

// Unfinished from any earlier day, however many days were missed.
export const unfinished = (tasks, day) => tasks.filter(t => isOpen(t) && t.date && t.date < day)
  .sort((a, b) => a.date.localeCompare(b.date) || order(day)(a, b));
export const upcoming = (tasks, day) => tasks.filter(t => isOpen(t) && t.date > day).sort((a, b) => a.date.localeCompare(b.date) || order(day)(a, b));
export const someday = tasks => tasks.filter(t => isOpen(t) && !t.date).sort(order(''));
export const finished = tasks => tasks.filter(t => !isOpen(t)).sort((a, b) => (b.closedAt ?? '').localeCompare(a.closedAt ?? ''));

// A finished task stays finished on its new date. A dropped one comes back.
export const move = (t, date) => t.date === date ? t : t.status === 'done' ? { ...t, date, pinnedOn: null } : { ...t, status: 'open', date, moves: (t.moves ?? 0) + (t.date ? 1 : 0), pinnedOn: null };
export const drop = (t, now = new Date()) => ({ ...t, status: 'dropped', closedAt: now.toISOString() });
export const setDone = (t, on, day, now = new Date()) => on
  ? t.status === 'done' ? t : { ...t, status: 'done', doneOn: day, closedAt: now.toISOString() }
  : { ...t, status: 'open', doneOn: null, closedAt: null };

export function dayName(date, today) {
  const n = daysBetween(today, date);
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  const far = date.slice(0, 4) !== today.slice(0, 4);
  return formatDay(date, { weekday: 'short', day: 'numeric', month: 'short', ...(far && { year: 'numeric' }) });
}

// Tasks that fit in the time you have, most important first.
export const fits = (tasks, minutes, day) => tasks.filter(t => isOpen(t) && t.minutes && (minutes >= 30 || t.minutes <= minutes) && (!t.date || t.date <= addDays(day, 7)))
  .sort((a, b) => (a.date ?? '9') .localeCompare(b.date ?? '9') || order(day)(a, b));

// One target in one week. `goal` is kept with the count, so changing a target
// later doesn't rewrite old weeks.
export const targetId = (monday, id) => `${monday}|target|${id}`;
export function addToTarget(old, target, monday, n) {
  const value = Math.max(0, Math.round(((old?.value ?? 0) + n) * 100) / 100);
  return { ...old, date: monday, item: `target|${target.id}`, value, goal: target.amount };
}
