import { addDays, daysBetween, formatDay, mondayOf } from '../core/dates.js';
import { promisesBetween } from './habits.js';

// ---- the seven pillars: { id: 'month|pillar', month, pillar, rating, evidence } ----
// Only the rating form writes these. Nothing ticked or logged anywhere else ever changes
// one, or fills one in: what the app knows is shown beside the form and that's all.
export const PILLARS = [
  { id: 'knowledge', name: 'Knowledge', ask: 'I learn useful things, and I use them.' },
  { id: 'focus', name: 'Focus', ask: 'I do hard work without drifting off.' },
  { id: 'discipline', name: 'Discipline', ask: 'I do what I said I would.' },
  { id: 'resilience', name: 'Resilience', ask: 'I get going again quickly after a setback.' },
  { id: 'thinking', name: 'Thinking', ask: 'I think things through before I decide.' },
  { id: 'emotions', name: 'Emotions', ask: 'I notice what I feel, and choose how I act.' },
  { id: 'self', name: 'Self-awareness', ask: 'I know my patterns, and I’m honest about them.' },
];
export const ANCHORS = [[3, 'Rarely'], [6, 'Most weeks'], [9, 'Even on bad days']];
export const ratingId = (month, pillar) => `${month}|${pillar}`;
export const monthOf = day => day.slice(0, 7);
export const addMonths = (month, n) => { const [y, m] = month.split('-').map(Number), at = y * 12 + m - 1 + n; return `${Math.floor(at / 12)}-${String(at % 12 + 1).padStart(2, '0')}`; };
export const isMonth = m => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export const monthName = (month, year = true) => formatDay(`${month}-01`, { month: 'long', ...(year && { year: 'numeric' }) });
export const lastOf = month => addDays(`${addMonths(month, 1)}-01`, -1);

export const ratingProblem = ({ rating, evidence }) => !(Number.isInteger(rating) && rating >= 1 && rating <= 10) ? 'Choose a number from 1 to 10.' : !evidence?.trim() ? 'Write what shows it. A number on its own doesn’t count.' : null;
const has = (ratings, month, pillar) => ratings.some(r => r.month === month && r.pillar === pillar);
export const unrated = (ratings, month) => PILLARS.filter(p => !has(ratings, month, p.id));
// The next one to rate after `pillar`, going round the seven.
export const nextPillar = (ratings, month, pillar) => { const at = PILLARS.findIndex(p => p.id === pillar); return [...PILLARS.slice(at + 1), ...PILLARS.slice(0, at)].find(p => !has(ratings, month, p.id)) ?? null; };
export const history = (ratings, pillar) => ratings.filter(r => r.pillar === pillar).sort((a, b) => a.month.localeCompare(b.month));
export const before = (ratings, pillar, month) => history(ratings, pillar).filter(r => r.month < month).at(-1) ?? null;

// Which month to rate now, or null. It asks in the last 3 days of a month, and for the first 2
// weeks of the next if you missed them. Your very first ratings can be any day: in those 2 weeks
// they're for the month just gone, as the starting point. Once you've started a month, it asks
// until the seven are done.
export const ASK_BEFORE = 3, ASK_AFTER = 14;
export function monthDue(ratings, today) {
  const now = monthOf(today), last = addMonths(now, -1), left = unrated(ratings, now).length;
  if (!ratings.length) return Number(today.slice(8)) <= ASK_AFTER ? last : now;
  if (Number(today.slice(8)) <= ASK_AFTER && unrated(ratings, last).length && ratings.some(r => r.month <= last)) return last;
  return left && (left < PILLARS.length || daysBetween(today, lastOf(now)) < ASK_BEFORE) ? now : null;
}
// Promises kept in a month, for Discipline. Worked out from the ticks each time, never saved
// with the rating. Days that aren't over yet don't count.
export const promisesIn = (habits, done, month, today) => promisesBetween(habits, done, `${month}-01`, [lastOf(month), addDays(today, -1)].sort()[0]);

// ---- learning and deep work: focusSessions { id, date, kind: 'learning' | 'deep', what, minutes } ----
export const LEARNING = 30, DEEP = 90, DEEP_WEEK = [4, 5], DEEP_MS = DEEP * 60000;
const week = (list, today) => { const from = mondayOf(today), to = addDays(from, 6); return list.filter(s => s.date >= from && s.date <= to); };
const sum = list => list.reduce((n, s) => n + s.minutes, 0);
export function learning(sessions, today) {
  const all = sessions.filter(s => s.kind === 'learning'), by = new Map();
  for (const s of week(all, today)) by.set(s.date, (by.get(s.date) ?? 0) + s.minutes);
  return { today: sum(all.filter(s => s.date === today)), days: [...by.values()].filter(n => n >= LEARNING).length, minutes: sum([...by.values()].map(minutes => ({ minutes }))) };
}
// A deep work session is saved the moment it starts, with no `minutes` until you finish it.
// Time comes from the clock, so closing the app, locking the phone or a clock change can't
// stop it. `gone` is what had run up to the last pause; `runFrom` is null while paused.
export const startDeep = ({ id, what, date, now }) => ({ id, kind: 'deep', date, what, startedAt: now.toISOString(), runFrom: now.toISOString(), gone: 0, minutes: null });
export const deepGone = (s, now) => s.gone + (s.runFrom ? Math.max(0, now - new Date(s.runFrom)) : 0);
export const deepLeft = (s, now) => Math.max(0, DEEP_MS - deepGone(s, now));
export const pauseDeep = (s, now) => s.runFrom ? { ...s, gone: deepGone(s, now), runFrom: null } : { ...s, runFrom: now.toISOString() };
export const deepMinutes = (s, now) => Math.min(DEEP, Math.floor(deepGone(s, now) / 60000));
export const runningDeep = sessions => sessions.filter(s => s.kind === 'deep' && s.minutes == null).sort((a, b) => a.startedAt.localeCompare(b.startedAt)).at(-1) ?? null;
// A full 90 minutes counts towards the 4 to 5 a week. Shorter ones still show their minutes.
export function deepWeek(sessions, today) {
  const done = week(sessions, today).filter(s => s.kind === 'deep' && s.minutes != null);
  return { full: done.filter(s => s.minutes >= DEEP).length, minutes: sum(done) };
}

// ---- library: { id, title, author, kind, status, startedOn, finishedOn, notes, applied } ----
export const KINDS = [['book', 'Book'], ['course', 'Course'], ['other', 'Other']], SHELVES = [['reading', 'Reading'], ['want', 'Want to read'], ['finished', 'Finished']];
export function quarter(today) {
  const y = today.slice(0, 4), q = Math.floor((Number(today.slice(5, 7)) - 1) / 3), m = n => `${y}-${String(n).padStart(2, '0')}`;
  return { from: `${m(q * 3 + 1)}-01`, to: lastOf(m(q * 3 + 3)), name: `${monthName(m(q * 3 + 1), false)} to ${monthName(m(q * 3 + 3), false)}` };
}
export const booksIn = (library, { from, to }) => library.filter(b => b.kind === 'book' && b.status === 'finished' && b.finishedOn >= from && b.finishedOn <= to);
// Moving something between shelves keeps the dates straight.
export const shelve = (b, status, today) => b.status === status ? b : { ...b, status, startedOn: status === 'want' ? null : b.startedOn ?? today, finishedOn: status === 'finished' ? today : null };

// ---- decisions: { id, date, title, why, expect, confidence, result: { date, outcome, happened, learnt } } ----
export const FOLLOW_UP = 30;
export const OUTCOMES = [['right', 'It went as I expected'], ['partly', 'Partly'], ['wrong', 'It didn’t']];
export const followUpOn = d => addDays(d.date, FOLLOW_UP);
export const toFollowUp = (decisions, today) => decisions.filter(d => !d.result && followUpOn(d) <= today).sort((a, b) => a.date.localeCompare(b.date));
// How sure you were against how it went, once there are enough to say anything.
export const ENOUGH = 5;
export function judged(decisions) {
  const done = decisions.filter(d => d.result), n = k => done.filter(d => d.result.outcome === k).length;
  return { n: done.length, sure: done.length ? Math.round(done.reduce((s, d) => s + d.confidence, 0) / done.length) : null, right: n('right'), partly: n('partly'), wrong: n('wrong') };
}

// ---- I'm struggling: { id, date, at, feeling, happened, control, action, did } ----
export const FEELINGS = ['Angry', 'Anxious', 'Sad', 'Ashamed', 'Overwhelmed', 'Lonely', 'Disappointed', 'Empty', 'Tired'];
export const SAMARITANS = '116 123';
// What the phone dials: the digits, and a + at the start. null if it can't be a number.
export const dial = text => { const t = (text ?? '').trim(), d = t.replace(/\D/g, ''); return /^\+?[\d\s().-]+$/.test(t) && d.length >= 3 && d.length <= 15 ? `tel:${t.startsWith('+') ? '+' : ''}${d}` : null; };

// ---- weekly trait: weeklyFocus { id: 'monday|trait', date: monday, focusId, note, notes } ----
// `note` is for the trait chosen now. `notes` keeps what you wrote for the others that week: trait id -> note.
// A new one every Monday, in the order of the list, unless you choose another for that week.
export const traitId = monday => `${monday}|trait`;
const START = '2024-01-01'; // a Monday
export function weekTrait(traits, weeks, monday) {
  const row = weeks.find(w => w.id === traitId(monday)), n = traits.length, at = daysBetween(START, monday) / 7;
  return { ...(traits.find(t => t.id === row?.focusId) ?? traits[((at % n) + n) % n]), note: row?.note ?? '', notes: row?.notes };
}
export const swapTrait = (old, monday, id) => old?.focusId === id ? old : { ...old, date: monday, focusId: id, note: old?.notes?.[id] ?? '', notes: { ...old?.notes, ...(old?.focusId && { [old.focusId]: old.note ?? '' }) } };

// ---- one kind act a day: ticks { id: 'day|kind', item: 'kind', value, text } ----
export const KIND_ACT = 'kind';
export const kindDays = (ticks, today) => week(ticks, today).filter(t => t.item === KIND_ACT && t.value).length;

// What needs you now, for Mind and Today. No titles or text: those stay behind the passcode.
export const mindDue = ({ ratings, decisions, sessions }, today) => ({ deep: runningDeep(sessions), month: monthDue(ratings, today), follow: toFollowUp(decisions, today).length });
