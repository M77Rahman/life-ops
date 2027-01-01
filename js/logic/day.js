import { addDays, daysBetween } from '../core/dates.js';

// Real start and end moments for a day's blocks. A block that starts before 03:00
// is late that night, and one that ends at or before its start runs past midnight.
// Using real moments keeps countdowns right when the clocks change.
export function timeline(blocks, day) {
  const at = (date, hhmm) => { const [y, m, d] = date.split('-').map(Number), [h, min] = hhmm.split(':').map(Number); return new Date(y, m - 1, d, h, min); };
  return blocks.map(b => {
    const from = b.start < '03:00' ? addDays(day, 1) : day;
    return { ...b, from: at(from, b.start), to: at(b.end <= b.start ? addDays(from, 1) : from, b.end) };
  }).sort((a, b) => a.from - b.from || a.to - b.to);
}

// If blocks overlap, the one that started last is "now".
export function nowNext(blocks, day, now = new Date()) {
  const line = timeline(blocks, day);
  const current = line.filter(b => b.from <= now && now < b.to).at(-1) ?? null;
  return { now: current, next: line.find(b => b.from > now) ?? null };
}

export function lasts(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60), r = m % 60;
  return h ? r ? `${h} hr ${r} min` : `${h} hr` : `${r} min`;
}

// The next big date and the one after. A date that lasts several days stays until it ends.
export const nextDates = (dates, day, n = 2) => dates.filter(d => (d.endDate ?? d.date) >= day)
  .sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)).slice(0, n);
export function countdown(d, day) {
  const n = daysBetween(day, d.date);
  return n < 0 ? 'On now' : n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : `${n.toLocaleString('en-GB')} days`;
}

export const PRAYERS = [['fajr', 'Fajr'], ['dhuhr', 'Dhuhr'], ['asr', 'Asr'], ['maghrib', 'Maghrib'], ['isha', 'Isha']];
export const SALAH = [['jamaat', 'Jamaat'], ['ontime', 'On time'], ['late', 'Late'], ['missed', 'Missed']];

// Starter ideas for a spare moment. All editable in the app.
export const EXTRA = [
  { id: 'e1', minutes: 5, text: 'Tidy one surface' }, { id: 'e2', minutes: 5, text: 'Stretch' }, { id: 'e3', minutes: 5, text: 'Reply to one message' },
  { id: 'e4', minutes: 15, text: 'Read a few pages' }, { id: 'e5', minutes: 15, text: 'Walk outside' }, { id: 'e6', minutes: 15, text: 'Plan tomorrow' },
  { id: 'e7', minutes: 30, text: 'Work on your top task' }, { id: 'e8', minutes: 30, text: 'Cook ahead' }, { id: 'e9', minutes: 30, text: 'Learn something' },
];
