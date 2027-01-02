// A "day" is always a local calendar date as text, e.g. "2030-03-31". Day sums
// are done in UTC, where every day has 24 hours, so clock changes can't shift one.
const pad = n => String(n).padStart(2, '0');
const utc = ds => { const [y, m, d] = ds.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUtc = ms => new Date(ms).toISOString().slice(0, 10);

export function isDay(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s)) && fromUtc(utc(s)) === s;
}
export const isTime = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

export const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const localTime = (d = new Date()) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const addDays = (day, n) => fromUtc(utc(day) + n * 864e5);
export const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
export const weekday = day => new Date(utc(day)).getUTCDay(); // 0 = Sunday
export const mondayOf = day => addDays(day, -((weekday(day) + 6) % 7));
// Which week a Sunday review asks about: this one on Sunday, and the one before until Wednesday
// if you missed it. Otherwise null.
export const askedWeek = today => weekday(today) === 0 ? mondayOf(today) : weekday(today) <= 3 ? addDays(mondayOf(today), -7) : null;

// The day a tap counts for. Before 03:00 (or Fajr, if that comes first) it is
// still yesterday. `cutoff` is wall-clock time; `fajr` is today's Fajr as a Date.
export function appDay(now = new Date(), { cutoff = '03:00', fajr = null } = {}) {
  const today = localDay(now);
  const beforeCutoff = localTime(now) < cutoff;
  const beforeFajr = !fajr || now < fajr;
  return beforeCutoff && beforeFajr ? addDays(today, -1) : today;
}

export function formatDay(day, opts = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Intl.DateTimeFormat('en-GB', { ...opts, timeZone: 'UTC' }).format(utc(day)).replace(',', '');
}
export function formatMoment(iso) {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
}
