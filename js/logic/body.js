import { addDays, daysBetween, mondayOf } from '../core/dates.js';
import { inRamadan } from './gym.js';

// ---- measures: { id: 'date|kind', date, kind, value } ----
// kind: 'weight' (kg), 'waist' (cm), 'steps', '5k' (seconds), or 'photos' with { photos: { front, side, back } }.
export const LIMITS = { weight: [30, 300, 'kg'], waist: [40, 200, 'cm'], steps: [0, 100000, 'steps'] };
export const measureId = (date, kind) => `${date}|${kind}`;
const of = (rows, kind) => rows.filter(r => r.kind === kind).sort((a, b) => a.date.localeCompare(b.date));
export const latest = (rows, kind) => of(rows, kind).at(-1) ?? null;
// Over the 7 days ending on `day`, from the days you logged.
export function average(rows, kind, day, days = 7) {
  const l = rows.filter(r => r.kind === kind && r.date > addDays(day, -days) && r.date <= day);
  return { n: l.length, value: l.length ? l.reduce((t, r) => t + r.value, 0) / l.length : null };
}
export const one = n => (Math.round(n * 10) / 10).toFixed(1);
// Each morning's weight and the 7-day average on that day.
export const trend = rows => of(rows, 'weight').map(r => ({ date: r.date, value: r.value, average: average(rows, 'weight', r.date).value }));

// ---- calories ----
export const ACTIVITY = 1.55, CUT = 500, PROTEIN = 2.1, REVIEW_DAYS = 14, SLOW = .3, FAST = .8, ENOUGH = 4;
export function age(born, day) {
  const n = Number(day.slice(0, 4)) - Number(born.slice(0, 4));
  return day.slice(5) < born.slice(5) ? n - 1 : n;
}
export const maintenance = ({ kg, cm, age }) => (10 * kg + 6.25 * cm - 5 * age + 5) * ACTIVITY;
export const tens = n => Math.round(n / 10) * 10;
export const protein = kg => Math.round(kg * PROTEIN / 5) * 5;

// calorieReviews: { id: date, date, kind: 'start' | 'review' | 'stop', target, change, rate, kg }.
// The target is set once, when you start, and then only moves when you act on a review.
// Ramadan eats at maintenance and the cut waits.
export function energy({ rows, reviews, seasons, born, cm, day }) {
  const avg = average(rows, 'weight', day), kg = avg.value ?? latest(rows, 'weight')?.value ?? null;
  const missing = [!born && 'date of birth', !cm && 'height', kg === null && 'weight'].filter(Boolean);
  const last = [...reviews].filter(r => r.date <= day).sort((a, b) => a.date.localeCompare(b.date) || (a.at ?? '').localeCompare(b.at ?? '')).at(-1) ?? null, cutting = !!last && last.kind !== 'stop', ramadan = inRamadan(seasons, day);
  const keep = missing.length ? null : maintenance({ kg, cm, age: age(born, day) });
  return {
    missing, kg, averaged: avg.n > 0, maintenance: keep && tens(keep), cut: keep && tens(keep - CUT), protein: kg && protein(kg), cutting, ramadan, last,
    target: ramadan || !cutting ? keep && tens(keep) : last.target, review: cutting ? review(rows, last, seasons, day) : null,
  };
}

// Every 2 weeks: kilos lost a week, from one 7-day average to another. After Ramadan the
// 2 weeks start again. A late review divides by the weeks that really passed.
export function review(rows, last, seasons, day) {
  if (inRamadan(seasons, day)) return { state: 'paused' };
  const fast = seasons.filter(s => s.kind === 'ramadan' && s.end >= last.date && s.end < day).sort((a, b) => a.end.localeCompare(b.end)).at(-1);
  const from = fast ? addDays(fast.end, 1) : last.date, due = addDays(from, REVIEW_DAYS);
  if (day < due) return { state: 'waiting', from, due };
  // Not weighed before you started: use the first week instead.
  let then = average(rows, 'weight', from), gap = daysBetween(from, day);
  if (then.n < ENOUGH) { then = average(rows, 'weight', addDays(from, 6)); gap -= 6; }
  const now = average(rows, 'weight', day);
  if (then.n < ENOUGH || now.n < ENOUGH) return { state: 'short', from, due, have: now.n, before: then.n };
  const rate = Math.round((then.value - now.value) / (gap / 7) * 100) / 100;
  return { state: 'due', from, due, rate, then: then.value, now: now.value, advice: rate < SLOW ? 'less' : rate > FAST ? 'more' : 'keep' };
}
export const OPTIONS = { less: [-150, -200], more: [200], keep: [] };

// ---- waist ----
export const WAIST_DAYS = 28;
export function waist(rows, day) {
  const l = of(rows, 'waist'), last = l.at(-1) ?? null, due = last ? addDays(last.date, WAIST_DAYS) : day;
  return { last, before: l.at(-2) ?? null, due, isDue: due <= day };
}

// ---- cardio, steps, 5 km, sleep ----
// cardio: { id, date, kind, minutes, notes }
export const CARDIO = [['run', 'Run'], ['bike', 'Bike'], ['incline', 'Incline walk'], ['walk', 'Easy walk'], ['other', 'Other']];
export const CARDIO_MIN = 25, STEPS = 10000, SLEEP = [7, 8];
// Two of 25 minutes a week. In Ramadan, one easy walk of any length.
export function cardioWeek(rows, day, ramadan) {
  const week = rows.filter(r => mondayOf(r.date) === mondayOf(day) && r.date <= day);
  return ramadan ? { done: week.filter(r => r.kind === 'walk').length, target: 1 } : { done: week.filter(r => r.minutes >= CARDIO_MIN).length, target: 2 };
}
export function readTime(text) {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(text.trim()); const s = m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
  return s >= 600 && s < 6000 ? s : null;
}
export const clockTime = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
export const fastest = rows => of(rows, '5k').reduce((b, r) => !b || r.value < b.value ? r : b, null);

// ---- food ----
// Ticks. Vitamin D is for October to March.
export const FOOD = [
  ...[1, 2, 3, 4].map(n => ({ id: `meal${n}`, text: `Meal ${n}: high protein, halal` })), { id: 'snacks', text: 'No unplanned snacks' },
  { id: 'water', text: '3 litres of water' }, { id: 'creatine', text: 'Creatine' }, { id: 'vitd', text: 'Vitamin D' },
];
export const foodItem = id => `food|${id}`;
const winter = day => { const m = Number(day.slice(5, 7)); return m >= 10 || m <= 3; };
export const foodFor = (list, day) => list.filter(i => i.id !== 'vitd' || winter(day));

// ---- stretch ----
// Ten minutes shared equally. The ones with two sides swap halfway.
export const STRETCHES = [['Couch stretch', 2], ['Deep squat', 1], ['Hamstring', 2], ['Figure-4', 2], ['Calf', 2], ['Chest', 1], ['Child’s pose', 1]].map(([name, sides]) => ({ name, sides }));
export const STRETCH = 10 * 60000, STRETCH_ITEM = 'stretch', OLD_STRETCH = 'night|stretch';
// The night checklist used to keep its own stretch tick. Those days count too.
export const stretchDays = ticks => new Set(ticks.filter(t => t.value && (t.item === STRETCH_ITEM || t.item === OLD_STRETCH)).map(t => t.date));
export const stretchGone = (t, now) => Math.max(0, (t.gone ?? 0) + (t.startedAt ? now - new Date(t.startedAt) : 0));
export function stretchAt(gone) {
  const each = STRETCH / STRETCHES.length, i = Math.floor(gone / each);
  if (i >= STRETCHES.length) return { done: true, left: 0, total: 0 };
  const into = gone - i * each, { name, sides } = STRETCHES[i];
  return { done: false, i, name, side: sides === 2 ? into < each / 2 ? 'First side' : 'Other side' : null, left: each - into, total: STRETCH - gone, next: STRETCHES[i + 1]?.name ?? null };
}
// Its own streak: days in a row. Today isn't a miss until it's over.
export function streak(days, today) {
  let n = 0, best = 0, before = null;
  for (const d of [...days].filter(d => d <= today).sort()) { n = before && addDays(before, 1) === d ? n + 1 : 1; best = Math.max(best, n); before = d; }
  return { current: before && before >= addDays(today, -1) ? n : 0, best, today: days.has(today) };
}
